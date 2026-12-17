// Refreshes exhibitions.json from the Tel Aviv Museum of Art, MUZA and Mishkan Ein Harod websites. No API keys.
// Run by .github/workflows/update-exhibitions.yml every Thursday, or locally:
//   npm i --no-save linkedom && node tools/update-exhibitions.js          (writes exhibitions.json)
//   node tools/update-exhibitions.js --dry                                (only reports what it would write)
// Other museums in exhibitions.json (Israel Museum, Petach Tikva, Haifa) are kept as they are until they close.
const fs = require("fs");
const path = require("path");
const { DOMParser } = require("linkedom");
const P = require("./parse-exhibitions.js");

const FILE = path.join(__dirname, "..", "exhibitions.json");
const DRY = process.argv.includes("--dry");
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";
const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Jerusalem" }));
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
const urlKey = u => { try { return decodeURI(u).toLowerCase().replace(/\/$/, ""); } catch (e) { return String(u).toLowerCase(); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function getText(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "he,en;q=0.8" } });
      if (r.ok) return await r.text();
      console.warn(`  ${r.status} ${url}`);
    } catch (e) { console.warn(`  ${e.message} ${url}`); }
    await sleep(1500 * (i + 1));
  }
  return null;
}
const getDoc = async url => { const t = await getText(url); return t && new DOMParser().parseFromString(t, "text/html"); };

// Each scraper returns the museum's exhibitions, or null if its site could not be read.
const SOURCES = {
  async tam() {
    const t = await getText(P.TAM_API);
    if (!t) return null;
    const list = P.tamList(JSON.parse(t), "https://www.tamuseum.org.il/");
    const out = [];
    for (const x of list) {
      const doc = await getDoc(x.url);
      if (!doc) continue;
      const e = P.tam(doc, x.url);
      out.push({ ...e, start: x.start || e.start, end: x.end || e.end });
    }
    return out;
  },
  async muza() {
    const base = "https://www.eretzmuseum.org.il/exhibitions/";
    const list = await getDoc(base);
    if (!list) return null;
    const out = [];
    for (const u of P.muzaLinks(list, base)) {
      const doc = await getDoc(u);
      if (doc) out.push(P.muza(doc, u));
    }
    return out;
  },
  async einharod() {
    const base = "https://museumeinharod.org.il/%d7%aa%d7%a2%d7%a8%d7%95%d7%9b%d7%95%d7%aa-%d7%9e%d7%aa%d7%97%d7%9c%d7%a4%d7%95%d7%aa/";
    const list = await getDoc(base);
    if (!list) return null;
    const out = [];
    for (const it of P.einharodList(list, base)) {
      const doc = await getDoc(it.url);
      out.push(doc ? P.einharod(doc, it) : it);
    }
    return out;
  },
};

// Hand-checked text (subtitle, curator, description, press review) already in the file wins over the parser.
function merge(fresh, old) {
  if (!old) return fresh;
  const pick = f => old[f] || fresh[f];
  return { ...fresh, title: old.title || fresh.title, sub: pick("sub"), curator: pick("curator"), about: pick("about"), rec: old.rec || fresh.rec || null, image: fresh.image || old.image };
}
const running = e => !e.end || e.end >= today;

(async () => {
  const prev = JSON.parse(fs.readFileSync(FILE, "utf8"));
  const oldByUrl = new Map(prev.items.map(e => [urlKey(e.url), e]));
  const items = [], report = [];
  for (const [museum, scrape] of Object.entries(SOURCES)) {
    let fresh = null;
    try { fresh = await scrape(); } catch (e) { console.warn(`${museum}: ${e.message}`); }
    fresh = fresh && fresh.filter(e => e.title && e.end); // no closing date means the parser missed the page layout
    if (!fresh || !fresh.length) {
      const kept = prev.items.filter(e => e.museum === museum && running(e));
      items.push(...kept);
      report.push(`${museum}: site not readable, kept ${kept.length} from last update`);
      continue;
    }
    let added = 0;
    const seen = new Set();
    for (const f of fresh.filter(running)) {
      const k = urlKey(f.url);
      if (seen.has(k)) continue;
      seen.add(k);
      const old = oldByUrl.get(k);
      if (!old) { added++; console.log(`  new: ${f.title} (until ${f.end})`); }
      items.push(merge(f, old));
    }
    report.push(`${museum}: ${seen.size} running (${added} new)`);
  }
  // museums without a parser: keep until they close
  const others = prev.items.filter(e => !SOURCES[e.museum] && running(e));
  items.push(...others);
  report.push(`others: kept ${others.length}`);
  console.log(report.join("\n"));
  if (report.slice(0, -1).every(r => r.includes("not readable"))) { console.error("No museum site could be read; exhibitions.json left unchanged."); process.exit(1); }
  const out = JSON.stringify({ updated: today, items }, null, 1) + "\n";
  if (DRY) { console.log(`Dry run: would write ${items.length} exhibitions`); return; }
  fs.writeFileSync(FILE, out);
  console.log(`Wrote ${items.length} exhibitions, updated ${today}`);
})();
