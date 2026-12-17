// Refreshes shows.json from the Habima, Cameri and Gesher websites. No API keys.
// Run by .github/workflows/update-shows.yml (the "Update shows" button in the app), or locally:
//   npm i --no-save linkedom && node tools/update-shows.js
const fs = require("fs");
const path = require("path");
const P = require("./parse-shows.js");
const { urlKey, isoToday, getDoc } = require("./common.js");

const FILE = path.join(__dirname, "..", "shows.json");
const SOURCES = [
  { theatre: "habima", list: "https://www.habima.co.il/", links: P.habimaLinks, parse: P.habima },
  { theatre: "cameri", list: "https://www.cameri.co.il/הצגות_הקאמרי/", links: P.cameriLinks, parse: P.cameri },
  { theatre: "gesher", list: "https://www.gesher-theatre.co.il/he/repertoire/a/main/", links: P.gesherLinks, parse: P.gesher },
];
const key = s => (s.theatre + "|" + s.title).toLowerCase();
// noon UTC on Israel's today: the parsers read the date from it, and it gives the same day in any timezone
const today = new Date(isoToday + "T12:00:00Z");

async function scrape(src) {
  const home = await getDoc(src.list);
  if (!home) return null;
  const links = src.links(home, src.list);
  console.log(`${src.theatre}: ${links.length} show pages`);
  const out = [], failed = [];
  for (const url of links) {
    const doc = await getDoc(url);
    if (!doc) { failed.push(url); continue; }
    try {
      const s = src.parse(doc, url, today);
      // keep only plays with a cast and an upcoming date
      if (s.title && s.cast.length && s.next) out.push(s);
    } catch (e) { console.warn(`  parse failed ${url}: ${e.message}`); failed.push(url); }
  }
  return { items: out, failed };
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
  let readable = 0;
  for (const src of SOURCES) {
    const res = await scrape(src);
    const fresh = res && res.items;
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
    // a show page that failed to load or parse this time: keep last week's entry rather than drop the show
    let kept = 0;
    for (const url of res.failed) {
      const old = oldByUrl.get(urlKey(url));
      if (!old || seen.has(key(old)) || (old.next && old.next < isoToday)) continue;
      seen.add(key(old));
      items.push(old);
      kept++;
    }
    readable++;
    report.push(`${src.theatre}: ${seen.size} shows (${added} new${kept ? `, ${kept} kept because their page failed` : ""})`);
  }
  console.log(report.join("\n"));
  if (!readable) { console.error("No theatre site could be read; shows.json left unchanged."); process.exit(1); }
  fs.writeFileSync(FILE, JSON.stringify({ updated: isoToday, items }, null, 1) + "\n");
  console.log(`Wrote ${items.length} shows, updated ${isoToday}`);
})();
