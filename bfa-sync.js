/*
 * Clearance finder: BuyFromAuction sync engine
 *
 * This one file works in two places:
 *  1. On the Clearance finder page (GitHub Pages). It defines window.BFASync,
 *     which the page's Sync button uses to read the shop directly.
 *  2. On buyfromauction.in, loaded by the "BFA Sync" bookmark. Browsers often
 *     block one website from reading another website's data, so the bookmark
 *     runs this script on the shop's own tab, reads the products there, and
 *     sends them back to the Clearance finder tab that opened it.
 *
 * It only reads public product data (the same WooCommerce Store API and
 * WordPress REST endpoints your console scraper uses). It never logs in,
 * adds to cart or changes anything on the shop.
 */
(function () {
  "use strict";

  const SELF_SRC = (typeof document !== "undefined" && document.currentScript && document.currentScript.src) || "";
  const DEFAULTS = Object.freeze({
    origin: "https://buyfromauction.in",
    minPrice: 50,
    maxPrice: 159300,
    perPage: 100,
    concurrency: 3,
    retries: 2,
    timeoutMs: 20000
  });
  const STORE = "/wp-json/wc/store/v1/products";
  const WP = "/wp-json/wp/v2/product";

  function cancelledError() {
    const e = new Error("Sync cancelled");
    e.name = "AbortError";
    e.cancelled = true;
    return e;
  }

  async function getJSON(url, o) {
    // o.fetch: another way to make the request, with the same signature as fetch. The Clearance finder
    // page passes one that asks a Deal watcher tab on the shop to make it, which the browser allows.
    const doFetch = typeof o.fetch === "function" ? o.fetch : fetch;
    let last;
    for (let attempt = 0; attempt <= o.retries; attempt++) {
      if (o.signal && o.signal.aborted) throw cancelledError();
      const ctl = new AbortController();
      const relay = () => ctl.abort();
      if (o.signal) o.signal.addEventListener("abort", relay, { once: true });
      let timedOut = false;
      const timer = setTimeout(() => { timedOut = true; ctl.abort(); }, o.timeoutMs);
      try {
        const res = await doFetch(url, {
          credentials: "omit",
          cache: "no-store",
          headers: { Accept: "application/json" },
          signal: ctl.signal
        });
        if (!res.ok) {
          const e = new Error(`The shop answered HTTP ${res.status} for ${new URL(url).pathname}`);
          e.status = res.status;
          e.retryable = res.status === 408 || res.status === 429 || res.status >= 500;
          throw e;
        }
        return { data: await res.json(), headers: res.headers };
      } catch (e) {
        if (o.signal && o.signal.aborted) throw cancelledError();
        last = timedOut ? Object.assign(new Error("The shop took too long to answer"), { retryable: true }) : e;
        // A TypeError from fetch means the request never got a readable answer:
        // usually the browser's cross-site (CORS) block, or no internet.
        if (e instanceof TypeError) last.network = true;
        if (e.status && !e.retryable) break;
        if (attempt === o.retries) break;
        await new Promise((r) => setTimeout(r, 700 * 2 ** attempt + Math.random() * 250));
      } finally {
        clearTimeout(timer);
        if (o.signal) o.signal.removeEventListener("abort", relay);
      }
    }
    throw last;
  }

  async function pool(items, n, worker) {
    const out = new Array(items.length);
    let next = 0;
    let failed = null;
    async function lane() {
      while (!failed && next < items.length) {
        const i = next++;
        try { out[i] = await worker(items[i], i); } catch (e) { failed = failed || e; }
      }
    }
    await Promise.all(Array.from({ length: Math.min(n, items.length) }, lane));
    if (failed) throw failed;
    return out;
  }

  const decoder = typeof DOMParser !== "undefined" ? new DOMParser() : null;
  function decode(s) {
    const text = String(s == null ? "" : s);
    if (!/[&<]/.test(text)) return text.replace(/\s+/g, " ").trim();
    if (decoder) return (decoder.parseFromString(text, "text/html").body.textContent || "").replace(/\s+/g, " ").trim();
    return text.replace(/<[^>]*>/g, "").replace(/&#0?38;|&amp;/g, "&").replace(/&#8211;/g, "–").replace(/&#8217;/g, "’").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
  }

  /* ---------- Condition grades (feature 005, specs/005-store-layout-cart/contracts/bfa-sync.md) ---------- */
  // The shop's Condition attribute (pa_condition), read as the watcher's conditionOf() does: what follows the
  // last "Condition:" ("Brand:…Condition:Prime > Good Condition" gives "Prime > Good Condition"). "" when none.
  const ENT = { gt: ">", lt: "<", amp: "&", quot: '"', apos: "'", nbsp: " " };
  function gradeOf(p) {
    const attrs = p && Array.isArray(p.attributes) ? p.attributes : [];
    const a = attrs.find((x) => x && (x.taxonomy === "pa_condition" || /^condition$/i.test(x.name || "")));
    if (!a) return "";
    const raw = (Array.isArray(a.terms) ? a.terms : []).map((t) => (t && t.name) || "").join(", ")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
      .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
      .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
    return raw.split(/condition\s*:/i).pop().replace(/\s+/g, " ").trim();
  }
  // The level the Condition filter lists: the last part after ">", without the word "Condition".
  function levelOf(g) {
    const last = String(g == null ? "" : g).split(">").pop().replace(/\s*\bcondition\s*$/i, "").replace(/\s+/g, " ").trim();
    return last ? last.charAt(0).toUpperCase() + last.slice(1) : "";
  }

  /**
   * Reads in-stock products in the price range, from the most expensive down: sorted by price, cheapest first, and
   * read from the last page back to the first, one page at a time. A listing that sells while the read runs then only
   * moves a listing already read onto the next page (read twice, kept once): none still in stock is skipped
   * (specs/006-sync-only-on-click, research R13).
   * since (optional ISO date): only products published after that moment.
   * fetch (optional): used instead of the browser's fetch for every request.
   * Returns { rows, total, syncedAt, warnings }.
   */
  async function run(options) {
    const o = Object.assign({}, DEFAULTS, options || {});
    const base = String(o.origin).replace(/\/+$/, "");
    const progress = typeof o.onProgress === "function" ? o.onProgress : () => {};
    const url = (path, params) => {
      const u = new URL(path, base);
      Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== "") u.searchParams.set(k, String(v)); });
      return u.href;
    };
    const syncedAt = new Date().toISOString();
    const warnings = [];

    progress({ phase: "Connecting to the shop", done: 0, total: 1 });
    const cur = await getJSON(url(STORE, { per_page: 1, _fields: "prices", stock_status: "instock" }), o);
    const minor = Number(cur.data && cur.data[0] && cur.data[0].prices && cur.data[0].prices.currency_minor_unit);
    const mu = Number.isInteger(minor) && minor >= 0 && minor <= 8 ? minor : 2;
    const toMinor = (v) => String(Math.round(Number(v) * 10 ** mu));
    const fromMinor = (v) => { const n = Number(v); return Number.isFinite(n) ? n / 10 ** mu : NaN; };

    const params = {
      stock_status: "instock",
      min_price: toMinor(o.minPrice),
      max_price: toMinor(o.maxPrice),
      per_page: o.perPage,
      orderby: "price",
      order: "asc",
      before: syncedAt,
      date_column: "date",
      _fields: "id,name,permalink,prices,images,attributes"
    };
    if (o.since) params.after = new Date(o.since).toISOString();

    const label = o.since ? "Reading new products" : "Reading from the most expensive";
    // The lowest price on a page: how far down the read has come (shown as "now at ₹…").
    const priceOf = (list) => {
      let m;
      for (const p of list) {
        const pr = (p && p.prices) || {};
        const v = Math.round(fromMinor(pr.sale_price || pr.price));
        if (Number.isFinite(v) && (m === undefined || v < m)) m = v;
      }
      return m;
    };
    const getPage = async (extra) => {
      let r;
      try { r = await getJSON(url(STORE, Object.assign({}, params, extra)), o); }
      catch (e) { if (e.status === 400) return []; throw e; }
      if (!Array.isArray(r.data)) throw new Error("The shop sent an unexpected product list");
      return r.data;
    };
    // How many there are, so the read can start at the last page.
    const cnt = await getJSON(url(STORE, Object.assign({}, params, { per_page: 1, _fields: "id", page: 1 })), o);
    const th = cnt.headers.get("x-wp-total");
    const total = th == null || th === "" ? NaN : Number(th);
    const pages = [];
    if (Number.isFinite(total) && total >= 0) {
      if (total === 0) return { rows: [], total: 0, syncedAt, warnings, mode: o.since ? "new" : "full" };
      const n = Math.ceil(total / o.perPage);
      let done = 0;
      for (let page = n; page >= 1; page--) {
        const list = await getPage({ page });
        pages.push(list);
        done++;
        progress({ phase: label, done, total: n, price: priceOf(list) });
      }
    } else {
      // No count exposed: read forwards from the most expensive until a short page.
      for (let page = 1; page <= 1000; page++) {
        const list = await getPage({ order: "desc", page });
        pages.push(list);
        progress({ phase: label, done: page, total: list.length === o.perPage ? page + 1 : page, price: priceOf(list) });
        if (list.length < o.perPage) break;
      }
    }

    // A listing read twice (it moved onto the next page when a cheaper one sold) is kept once.
    const byId = new Map();
    pages.flat().forEach((p) => { const id = Number(p && p.id); if (Number.isSafeInteger(id) && id > 0) byId.set(id, p); });

    // knownDates (optional Map id -> date): the caller already has these publish dates, so only the
    // others are asked for. The live Browse store passes the dates of the listings it already has.
    const known = o.knownDates instanceof Map ? o.knownDates : null;
    const ids = [...byId.keys()].filter((id) => !(known && known.get(id)));
    const batches = [];
    for (let i = 0; i < ids.length; i += 100) batches.push(ids.slice(i, i + 100));
    const published = new Map();
    let tDone = 0;
    let tFailed = 0;
    progress({ phase: "Reading publish dates", done: 0, total: Math.max(1, batches.length) });
    await pool(batches, 2, async (batch) => {
      try {
        const r = await getJSON(url(WP, { include: batch.join(","), per_page: batch.length, orderby: "include", _fields: "id,date_gmt" }), o);
        (Array.isArray(r.data) ? r.data : []).forEach((x) => {
          if (x && x.date_gmt) published.set(Number(x.id), /z$/i.test(x.date_gmt) ? x.date_gmt : x.date_gmt + "Z");
        });
      } catch (e) {
        if (e.cancelled) throw e;
        tFailed++;
      }
      tDone++;
      progress({ phase: "Reading publish dates", done: tDone, total: batches.length });
    });
    if (tFailed) warnings.push(`Publish dates could not be read for ${tFailed} batch(es) of up to 100 products.`);

    const rows = [];
    for (const [id, p] of byId) {
      const pr = p.prices || {};
      const sale = fromMinor(pr.sale_price || pr.price);
      const reg = fromMinor(pr.regular_price || pr.price);
      const title = decode(p.name);
      const link = String(p.permalink || "");
      if (!title || !link || !(sale > 0) || !(reg > 0)) continue;
      const img = p.images && p.images[0] && (p.images[0].src || p.images[0].thumbnail) || "";
      rows.push({ id, t: title, s: Math.round(sale), r: Math.round(Math.max(reg, sale)), u: link, img: /^https?:\/\//.test(img) ? img : "", pub: published.get(id) || (known && known.get(id)) || "", g: gradeOf(p) });
    }
    progress({ phase: "Done", done: 1, total: 1 });
    return { rows, total: rows.length, syncedAt, warnings, mode: o.since ? "new" : "full" };
  }

  function toCSV(rows) {
    const head = ["Product ID", "Product Title", "Sale Price", "Regular Price / MRP", "Direct Product URL", "Image URL", "Published GMT", "In Stock at Last Observation"];
    const cell = (v) => {
      let t = String(v == null ? "" : v).replace(/\r?\n/g, " ");
      if (/^[=+\-@\t]/.test(t)) t = "'" + t;
      return /[",]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
    };
    return "\uFEFF" + [head].concat(rows.map((r) => [r.id, r.t, r.s, r.r, r.u, r.img, r.pub, true])).map((l) => l.map(cell).join(",")).join("\r\n");
  }

  /* ---------- Live Browse store: pure rules (specs/004-live-browse-store/contracts/bfa-sync.md) ----------
     No DOM, no network, no clock: every time is an argument. A unit is one listing:
     { id, u, t, s, r, img, pub, ck, inStock }, where ck is when the shop last confirmed it (ms).
     `units` is a Map link -> unit holding the listings in the list and the ones that left
     (inStock: false, ck = when they left), so old news can't bring a sold listing back. */
  const LIVE_MIN = 50, LIVE_MAX = 159300;
  const live = {
    // News counts only if it is newer than the listing's last confirmation.
    newer(unit, news) { return (Number(news && news.at) || 0) > (Number(unit && unit.ck) || 0); },

    // Rows from the watcher (each with its own `at`) or from a whole-list read (`at` = the read's start).
    fromRows(units, rows, at) {
      const added = [], priced = [], back = [], seen = [], graded = [], done = new Set();
      for (const r of Array.isArray(rows) ? rows : []) {
        if (!r || typeof r !== "object") continue;
        const u = String(r.u || ""), s = Math.round(Number(r.s)), rg = Math.round(Number(r.r));
        if (!u || done.has(u) || !(s >= LIVE_MIN && s <= LIVE_MAX)) continue;
        done.add(u);
        const when = Number(r.at) || Number(at) || 0;
        const row = Object.assign({}, r, { u, s, r: Math.max(rg || s, s), at: when });
        const x = units && units.get(u);
        if (!x) { added.push(row); continue; }
        // A known grade that differs (feature 005). Grades don't go stale, so this doesn't wait for newer news.
        if (x.inStock !== false && typeof r.g === "string" && r.g !== (x.g || "")) graded.push({ u, g: r.g });
        if (!live.newer(x, row)) continue;
        if (x.inStock === false) { back.push(row); continue; }
        seen.push({ u, at: when });
        if (x.s !== row.s || x.r !== row.r) priced.push({ u, id: Number(r.id) || x.id || 0, s: row.s, r: row.r, at: when });
      }
      return { added, priced, back, seen, graded };
    },

    // The watcher's `gone` list: [{ u, at }] of listings it saw sold out.
    fromGone(units, gone) {
      const out = [], done = new Set();
      for (const g of Array.isArray(gone) ? gone : []) {
        const u = String(g && g.u || ""), at = Number(g && g.at) || 0;
        const x = units && units.get(u);
        if (!x || done.has(u) || x.inStock === false || !live.newer(x, { at })) continue;
        done.add(u);
        out.push({ u, at });
      }
      return out;
    },

    // The shop's answer to "these IDs, in stock only". Asked-for IDs that are missing, or that came back
    // not in stock, are sold. An answer holding IDs that weren't asked for means the shop ignored the
    // IDs: it proves nothing (the watcher's own rule).
    byIdAnswer(askedIds, answer, at) {
      const asked = new Set((askedIds || []).map(Number));
      const inStock = new Map(), sold = [];
      if (!Array.isArray(answer) || answer.some((p) => !p || !asked.has(Number(p.id)))) return { ok: false, inStock, sold, at };
      const got = new Set();
      for (const p of answer) {
        const id = Number(p.id), pr = p.prices || {};
        const mu = Number.isInteger(Number(pr.currency_minor_unit)) ? Number(pr.currency_minor_unit) : 2;
        const s = Math.round(Number(pr.price) / 10 ** mu), r = Math.round(Number(pr.regular_price || pr.price) / 10 ** mu);
        got.add(id);
        if (p.is_in_stock && p.is_purchasable && s > 0) inStock.set(id, Object.assign({ s, r: Math.max(r || s, s) }, Array.isArray(p.attributes) ? { g: gradeOf(p) } : {}));
        else sold.push(id);
      }
      for (const id of asked) if (!got.has(id)) sold.push(id);
      return { ok: true, inStock, sold, at };
    },

    // After a complete whole-list read: what wasn't in it leaves. `read` is a Set of the read's IDs and links.
    // The read can't skip a listing still in stock when others sell (it goes from the most expensive down, last page
    // first: research R13 of specs/006-sync-only-on-click), so nothing is confirmed by ID first; `confirm` stays
    // empty. Listings checked since the read started keep their newer state.
    afterFullRead(units, read, startedAt) {
      const drop = [];
      for (const x of units ? units.values() : []) {
        if (!x || x.inStock === false || (Number(x.ck) || 0) >= startedAt) continue;
        if ((x.id && read.has(x.id)) || read.has(x.u)) continue;
        drop.push(x.u);
      }
      return { confirm: [], drop };
    },

    // Wait after a refusal: 10 s doubling, up to 30 min, and never sooner than the watcher's next try.
    backoffMs(streak, watcherUntil, now) {
      const own = Math.min(1800000, 10000 * 2 ** Math.max(0, Number(streak) || 0));
      return Math.max(own, (Number(watcherUntil) || 0) - now, 0);
    },

    // Visits to the store, for "New since your last visit". Over 10 minutes away starts a new visit,
    // whose cutoff is the end of the last one. No record: nothing is marked.
    visit(record, now) {
      const ok = record && typeof record === "object" && Number(record.seen) > 0;
      if (!ok) { const r = { start: now, seen: now, cutoff: now }; return { record: r, cutoff: now }; }
      if (now - Number(record.seen) > 600000) {
        const r = { start: now, seen: now, cutoff: Number(record.seen) };
        return { record: r, cutoff: r.cutoff };
      }
      const r = Object.assign({}, record, { seen: now });
      return { record: r, cutoff: Number(r.cutoff) || 0 };
    },
  };

  const api = { run, toCSV, live, gradeOf, levelOf, defaults: DEFAULTS, version: "1.4" };
  if (typeof window !== "undefined") window.BFASync = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  /* ---------- Bookmark mode: running on the shop's own tab ---------- */
  if (typeof location !== "undefined" && /(^|\.)buyfromauction\.in$/i.test(location.hostname)) bridge();

  function bridge() {
    // The bookmark loads this file from your Clearance finder site, so its own
    // address tells us where to send the results. The console version sets
    // window.__BFA_PAGE_ORIGIN instead.
    const given = typeof window.__BFA_PAGE_ORIGIN === "string" && /^https?:\/\/[^/]+$/.test(window.__BFA_PAGE_ORIGIN) ? window.__BFA_PAGE_ORIGIN : "";
    const pageOrigin = given || (SELF_SRC ? new URL(SELF_SRC).origin : "");
    const h = new URLSearchParams(location.hash.replace(/^#/, ""));
    const mode = h.get("bfa-mode") === "full" ? "full" : "new";
    const since = h.get("bfa-since") || "";
    const minPrice = Number(h.get("bfa-min")) || DEFAULTS.minPrice;
    const maxPrice = Number(h.get("bfa-max")) || DEFAULTS.maxPrice;
    const opener = window.opener && !window.opener.closed ? window.opener : null;

    const old = document.getElementById("bfa-sync-host");
    if (old) old.remove();
    const host = document.createElement("div");
    host.id = "bfa-sync-host";
    host.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483647";
    document.documentElement.appendChild(host);
    const root = host.attachShadow({ mode: "open" });
    root.innerHTML = `<style>
      .p{font:14px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;background:#fff;color:#141B24;border:1px solid #D6DCE3;border-radius:14px;box-shadow:0 12px 40px rgba(0,0,0,.25);padding:16px;width:min(360px,calc(100vw - 32px))}
      b.t{display:block;font-size:16px;margin-bottom:4px}.s{margin:6px 0 10px;color:#3C4654}.bar{height:6px;background:#E4E9EE;border-radius:9px;overflow:hidden}.bar i{display:block;height:100%;width:0;background:#0F5C6E;transition:width .2s}
      .row{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}button{font:inherit;font-weight:700;border-radius:999px;padding:8px 14px;border:1px solid #D6DCE3;background:#fff;cursor:pointer}button.pri{background:#0F5C6E;color:#fff;border-color:#0F5C6E}.err{color:#A3222B}.ok{color:#1E7A46}
    </style><div class="p" role="status"><b class="t">Clearance finder sync</b><div class="s">Starting…</div><div class="bar"><i></i></div><div class="row"></div></div>`;
    const $s = root.querySelector(".s");
    const $bar = root.querySelector(".bar i");
    const $row = root.querySelector(".row");
    const ctl = new AbortController();
    const button = (text, cls, fn) => { const b = document.createElement("button"); b.textContent = text; if (cls) b.className = cls; b.onclick = fn; $row.appendChild(b); return b; };
    const send = (msg) => { if (opener && pageOrigin) { try { opener.postMessage(Object.assign({ source: "bfa-sync" }, msg), pageOrigin); } catch (_) {} } };
    const cancelBtn = button("Cancel", "", () => ctl.abort());
    $s.textContent = mode === "full" ? "Reading every in-stock product…" : "Reading products published since your last sync…";

    run({ origin: location.origin, since: mode === "new" ? since : "", minPrice, maxPrice, signal: ctl.signal, onProgress: (p) => {
      $bar.style.width = `${Math.round(100 * (p.total ? p.done / p.total : 0))}%`;
      $s.textContent = `${p.phase}… ${p.total > 1 ? `${p.done} of ${p.total}` : ""}`;
      send({ type: "progress", phase: p.phase, done: p.done, total: p.total });
    } }).then((res) => {
      cancelBtn.remove();
      $bar.style.width = "100%";
      const download = () => {
        const href = URL.createObjectURL(new Blob([toCSV(res.rows)], { type: "text/csv;charset=utf-8" }));
        const a = document.createElement("a");
        a.href = href; a.download = `bfa-${mode === "full" ? "full" : "new"}-${res.syncedAt.slice(0, 10)}.csv`; a.click();
        setTimeout(() => URL.revokeObjectURL(href), 1000);
      };
      if (opener && pageOrigin) {
        send({ type: "result", mode, rows: res.rows, syncedAt: res.syncedAt, warnings: res.warnings });
        $s.innerHTML = `<span class="ok">Sent ${res.rows.length.toLocaleString("en-IN")} product${res.rows.length === 1 ? "" : "s"} to Clearance finder.</span> You can close this tab.`;
        button("Close this tab", "pri", () => window.close());
        button("Download CSV too", "", download);
      } else {
        $s.textContent = `Read ${res.rows.length.toLocaleString("en-IN")} products, but this tab wasn’t opened from Clearance finder, so download the CSV and upload it there.`;
        button("Download CSV", "pri", download);
      }
    }).catch((e) => {
      cancelBtn.remove();
      $s.innerHTML = `<span class="err">${e.cancelled ? "Sync cancelled." : "Sync failed: " + String(e.message || e).replace(/[<>&]/g, "")}</span>`;
      send({ type: "error", message: e.cancelled ? "Sync cancelled on the shop tab." : String(e.message || e) });
      button("Close", "", () => host.remove());
    });
  }
})();
