// Refreshes shows.json from the Habima, Cameri and Gesher websites. No API keys.
// Run by .github/workflows/update-shows.yml (the "Update shows" button in the app), or locally:
//   npm i --no-save linkedom && node tools/update-shows.js
const fs = require("fs");
const path = require("path");
const { DOMParser } = require("linkedom");
const P = require("./parse-shows.js");

const FILE = path.join(__dirname, "..", "shows.json");
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
const SOURCES = [
  { theatre: "habima", list: "https://www.habima.co.il/", links: P.habimaLinks, parse: P.habima },
  { theatre: "cameri", list: "https://www.cameri.co.il/הצגות_הקאמרי/", links: P.cameriLinks, parse: P.cameri },
  { theatre: "gesher", list: "https://www.gesher-theatre.co.il/he/repertoire/a/main/", links: P.gesherLinks, parse: P.gesher },
];
const key = s => (s.theatre + "|" + s.title).toLowerCase();
const urlKey = u => { try { return decodeURI(u).toLowerCase().replace(/\/$/, ""); } catch (e) { return u.toLowerCase(); } };
const today = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Jerusalem" }));
const isoToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

async function getDoc(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "he,en;q=0.8" } });
      if (r.ok) return new DOMParser().parseFromString(await r.text(), "text/html");
      console.warn(`  ${r.status} ${url}`);
    } catch (e) { console.warn(`  ${e.message} ${url}`); }
    await new Promise(r => setTimeout(r, 1500 * (i + 1)));
  }
  return null;
}

async function scrape(src) {
  const home = await getDoc(src.list);
  if (!home) return null;
  const links = src.links(home, src.list);
  console.log(`${src.theatre}: ${links.length} show pages`);
  const out = [];
  for (const url of links) {
    const doc = await getDoc(url);
    if (!doc) continue;
    try {
      const s = src.parse(doc, url, today);
      // keep only plays with a cast and an upcoming date
      if (s.title && s.cast.length && s.next) out.push(s);
    } catch (e) { console.warn(`  parse failed ${url}: ${e.message}`); }
  }
  return out;
}

// Merge a freshly parsed show with what shows.json already had for it.
// Hand-checked fields (credits, text, press reviews) win over the parser.
function merge(fresh, old) {
  if (!old) return fresh;
  const pick = f => (old[f] && (!Array.isArray(old[f]) || old[f].length) ? old[f] : fresh[f]);
  return {
    ...fresh,
    genre: pick("genre"), by: pick("by"), director: pick("director"), cast: pick("cast"), about: pick("about"),
    rec: old.rec || fresh.rec || null, // a review already on the board stays
    image: fresh.image || old.image,
  };
}

(async () => {
  const prev = JSON.parse(fs.readFileSync(FILE, "utf8"));
  const oldBy = new Map(prev.items.map(s => [key(s), s]));
  const oldByUrl = new Map(prev.items.map(s => [urlKey(s.url), s]));
  const items = [];
  const report = [];
  for (const src of SOURCES) {
    const fresh = await scrape(src);
    if (!fresh || !fresh.length) {
      // the site could not be read: keep its shows from last time rather than wiping them
      const kept = prev.items.filter(s => s.theatre === src.theatre && (!s.next || s.next >= isoToday));
      items.push(...kept);
      report.push(`${src.theatre}: site not readable, kept ${kept.length} from last update`);
      continue;
    }
    const seen = new Set();
    let added = 0;
    for (const f of fresh) {
      const old = oldBy.get(key(f)) || oldByUrl.get(urlKey(f.url));
      if (old) f.title = old.title; // same page, keep the title it already had
      const k = key(f);
      if (seen.has(k)) continue;
      seen.add(k);
      if (!old) added++;
      const { hasDates, ...clean } = merge(f, old);
      items.push(clean);
    }
    report.push(`${src.theatre}: ${seen.size} shows (${added} new)`);
  }
  const anyRead = !report.every(r => r.includes("not readable"));
  console.log(report.join("\n"));
  if (!anyRead) { console.error("No theatre site could be read; shows.json left unchanged."); process.exit(1); }
  fs.writeFileSync(FILE, JSON.stringify({ updated: isoToday, items }, null, 1) + "\n");
  console.log(`Wrote ${items.length} shows, updated ${isoToday}`);
})();
