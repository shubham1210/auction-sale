#!/usr/bin/env node
// A slow stand-in for the shop, for development only: the deal watcher never loads this file.
// It serves tests/fixtures/home-saved.html at / so the watcher's home-page reads can be tried against a
// shop that takes 40 s to answer, stops halfway through the page, or sends its own timeout page, without
// waiting for a busy afternoon. How to use it: specs/002-home-read-timeout/quickstart.md, steps 2 and 3.
//
//   node tests/slow-shop.js [--wait S[,S…]] [--pause S] [--status N] [--new-every N]
//                           [--sold-after S] [--stale S] [--nav-wait S] [--port P]
//
// Then open http://localhost:8787/ in Chrome, paste flash-sale-capture.js into the console (F12) and
// press Enter. That tab keeps its own storage, so the real watcher's lists aren't touched.
// Plain Node, no packages.
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const USAGE = 'usage: node tests/slow-shop.js [--wait S[,S…]] [--pause S] [--status N] [--new-every N] '
  + '[--sold-after S] [--stale S] [--nav-wait S] [--port P]';

function fail(msg) { console.error(`${msg}\n${USAGE}`); process.exit(1); }

function parseArgs(argv) {
  const o = { waits: [0], pause: 0, status: 200, newEvery: 0, soldAfter: null, stale: 0, navWait: 0, port: 8787 };
  const num = (v, name) => {
    const n = Number(v);
    if (v === undefined || v === '' || !Number.isFinite(n) || n < 0) fail(`${name} needs a number of 0 or more`);
    return n;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], v = argv[i + 1];
    switch (a) {
      case '--wait': o.waits = String(v ?? '').split(',').map((x) => num(x, a)); i++; break;
      case '--pause': o.pause = num(v, a); i++; break;
      case '--status': o.status = Math.round(num(v, a)); i++; break;
      case '--new-every': o.newEvery = Math.round(num(v, a)); i++; break;
      case '--sold-after': o.soldAfter = num(v, a); i++; break;
      case '--stale': o.stale = num(v, a); i++; break;
      case '--nav-wait': o.navWait = num(v, a); i++; break;
      case '--port': o.port = Math.round(num(v, a)); i++; break;
      default: fail(`unknown option ${a}`);
    }
  }
  return o;
}

const opt = parseArgs(process.argv.slice(2));
const PAGE = fs.readFileSync(path.join(__dirname, 'fixtures', 'home-saved.html'), 'utf8');
const SPLIT_AFTER = 'elementor-widget-martfury-product-tabs-carousel';   // the section after Deals of the Day
const HOTWAV = '5174425';                 // the Hotwav Tab R9 Pro deal: all 9 mentions are inside Deals of the Day

let reads = 0, firstReadAt = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toLocaleTimeString('en-GB');
const log = (msg) => console.log(`${now()} ${msg}`);
const bytes = (s) => Buffer.byteLength(s);

// Seconds from now to the computer's next local midnight: what the shop's Deals countdown says when it
// builds the page.
function secondsToMidnight() {
  const t = new Date(), m = new Date(t);
  m.setHours(24, 0, 0, 0);
  return Math.round((m - t) / 1000);
}

// The page as the shop would build it at this moment (n: the read's number; 0 for a page load).
function buildPage(n) {
  let html = PAGE.replace(/data-expire="\d+"/, `data-expire="${secondsToMidnight() + Math.round(opt.stale)}"`);
  const notes = [];
  if (n && opt.newEvery && n % opt.newEvery === 0) {
    html = html.split(HOTWAV).join(String(9000000 + n));
    notes.push(`Hotwav deal as new product ${9000000 + n}`);
  }
  if (opt.soldAfter != null && firstReadAt && Date.now() - firstReadAt >= opt.soldAfter * 1000) {
    html = html.replace(/(post-5174425\b[^"]*?)\binstock\b/g, '$1outofstock');
    notes.push('Hotwav deal out of stock');
  }
  return { html, notes };
}

const HTML_HEADERS = { 'content-type': 'text/html; charset=UTF-8', 'cache-control': 'no-cache, must-revalidate, max-age=0' };

const server = http.createServer(async (req, res) => {
  let gone = false;                                  // the browser dropped the request (e.g. its time limit)
  res.on('close', () => { if (!res.writableFinished) gone = true; });
  res.on('error', () => { gone = true; });           // never crash on a closed connection
  const url = new URL(req.url, 'http://localhost');

  if (url.pathname.startsWith('/wp-json/')) {        // the listings check: nothing new, straight away
    res.writeHead(200, { 'content-type': 'application/json' }).end('[]');
    return;
  }
  if (req.method !== 'GET' || url.pathname !== '/') {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
    return;
  }

  // A page load from the address bar: answered straight away unless --nav-wait says otherwise.
  if (req.headers['sec-fetch-mode'] === 'navigate') {
    if (opt.navWait) await sleep(opt.navWait * 1000);
    if (gone) { log('page load · dropped by the browser'); return; }
    const { html } = buildPage(0);
    res.writeHead(200, HTML_HEADERS).end(html);
    log(`page load${opt.navWait ? ` · waited ${opt.navWait} s` : ''} · 200 · ${bytes(html)} bytes`);
    return;
  }

  // A read by the watcher.
  const n = ++reads;
  if (!firstReadAt) firstReadAt = Date.now();
  const wait = opt.waits[(n - 1) % opt.waits.length];
  if (wait) await sleep(wait * 1000);
  if (gone) { log(`read ${n} · dropped by the browser during the ${wait} s wait`); return; }

  if (opt.status !== 200) {
    res.writeHead(opt.status, { 'content-type': 'text/html' })
      .end(`<html><head><title>${opt.status}: A timeout occurred</title></head><body>A timeout occurred</body></html>`);
    log(`read ${n} · waited ${wait} s · ${opt.status}`);
    return;
  }

  const { html, notes } = buildPage(n);
  const countdown = html.match(/data-expire="(\d+)"/)?.[1];
  const tail = `${bytes(html)} bytes · countdown ${countdown} s${notes.length ? ` · ${notes.join(' · ')}` : ''}`;
  res.writeHead(200, HTML_HEADERS);
  if (opt.pause > 0) {
    const cut = html.indexOf(SPLIT_AFTER);
    const at = cut < 0 ? html.length : cut + SPLIT_AFTER.length;
    res.write(html.slice(0, at));
    log(`read ${n} · waited ${wait} s · 200 · sent the first ${bytes(html.slice(0, at))} bytes, pausing ${opt.pause} s`);
    await sleep(opt.pause * 1000);
    if (gone) { log(`read ${n} · dropped by the browser during the pause`); return; }
    res.end(html.slice(at));
  } else {
    res.end(html);
  }
  log(`read ${n} · waited ${wait} s · 200 · ${tail}`);
});

server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `port ${opt.port} is in use; pick another with --port` : String(e));
  process.exit(1);
});

server.listen(opt.port, () => {
  const parts = [`reads wait ${opt.waits.join(', ')} s`];
  if (opt.pause) parts.push(`pause ${opt.pause} s after Deals of the Day`);
  if (opt.status !== 200) parts.push(`answer HTTP ${opt.status}`);
  if (opt.newEvery) parts.push(`new Hotwav deal every ${opt.newEvery} reads`);
  if (opt.soldAfter != null) parts.push(`Hotwav sold out ${opt.soldAfter} s after the first read`);
  if (opt.stale) parts.push(`countdown ${opt.stale} s too long (a saved copy)`);
  if (opt.navWait) parts.push(`page loads wait ${opt.navWait} s`);
  console.log(`Slow shop on http://localhost:${opt.port}/ · ${parts.join(' · ')}`);
});
