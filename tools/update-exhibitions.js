// Refreshes exhibitions.json from the Tel Aviv Museum of Art, MUZA and Mishkan Ein Harod websites. No API keys.
// Run by .github/workflows/update-exhibitions.yml every Thursday, or locally:
//   npm i --no-save linkedom && node tools/update-exhibitions.js          (writes exhibitions.json)
//   node tools/update-exhibitions.js --dry                                (only reports what it would write)
// Other museums in exhibitions.json (Israel Museum, Petach Tikva, Haifa) are kept as they are until they close.
const fs = require("fs");
const path = require("path");
const P = require("./parse-exhibitions.js");
const { urlKey, isoToday: today, getText, getDoc } = require("./common.js");

const FILE = path.join(__dirname, "..", "exhibitions.json");
const DRY = process.argv.includes("--dry");
// Each scraper returns { items, failed }, or null if its site could not be read.
// failed lists the exhibition pages that could not be loaded or parsed this time.
const SOURCES = {
  async tam() {
    const t = await getText(P.TAM_API);
    if (!t) return null;
    const list = P.tamList(JSON.parse(t), "https://www.tamuseum.org.il/");
    const out = [], failed = [];
    for (const x of list) {
      const doc = await getDoc(x.url);
      if (!doc) { failed.push(x.url); continue; }
      try {
        const e = P.tam(doc, x.url);
        out.push({ ...e, start: x.start || e.start, end: x.end || e.end });
      } catch (err) { console.warn(`  parse failed ${x.url}: ${err.message}`); failed.push(x.url); }
    }
    return { items: out, failed };
  },
  async muza() {
    const base = "https://www.eretzmuseum.org.il/exhibitions/";
    const list = await getDoc(base);
    if (!list) return null;
    const out = [], failed = [];
    for (const u of P.muzaLinks(list, base)) {
      const doc = await getDoc(u);
      if (!doc) { failed.push(u); continue; }
      try { out.push(P.muza(doc, u)); } catch (err) { console.warn(`  parse failed ${u}: ${err.message}`); failed.push(u); }
    }
    return { items: out, failed };
  },
  async einharod() {
    const base = "https://museumeinharod.org.il/%d7%aa%d7%a2%d7%a8%d7%95%d7%9b%d7%95%d7%aa-%d7%9e%d7%aa%d7%97%d7%9c%d7%a4%d7%95%d7%aa/";
    const list = await getDoc(base);
    if (!list) return null;
    const out = [], failed = [];
    for (const it of P.einharodList(list, base)) {
      const doc = await getDoc(it.url);
      // the list page already has the title and dates, so a failed page falls back to them (merge keeps last week's text)
      let e = it;
      if (doc) try { e = P.einharod(doc, it); } catch (err) { console.warn(`  parse failed ${it.url}: ${err.message}`); }
      out.push(e);
    }
    return { items: out, failed };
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
  let readable = 0;
  for (const [museum, scrape] of Object.entries(SOURCES)) {
    let res = null;
    try { res = await scrape(); } catch (e) { console.warn(`${museum}: ${e.message}`); }
    const fresh = res && res.items.filter(e => e.title && e.end); // no closing date means the parser missed the page layout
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
    // an exhibition page that failed this time: keep last week's entry rather than drop it
    let kept = 0;
    for (const u of res.failed) {
      const k = urlKey(u), old = oldByUrl.get(k);
      if (!old || seen.has(k) || !running(old)) continue;
      seen.add(k);
      items.push(old);
      kept++;
    }
    readable++;
    report.push(`${museum}: ${seen.size} running (${added} new${kept ? `, ${kept} kept because their page failed` : ""})`);
  }
  // museums without a parser: keep until they close
  const others = prev.items.filter(e => !SOURCES[e.museum] && running(e));
  items.push(...others);
  report.push(`others: kept ${others.length}`);
  console.log(report.join("\n"));
  if (!readable) { console.error("No museum site could be read; exhibitions.json left unchanged."); process.exit(1); }
  const out = JSON.stringify({ updated: today, items }, null, 1) + "\n";
  if (DRY) { console.log(`Dry run: would write ${items.length} exhibitions`); return; }
  fs.writeFileSync(FILE, out);
  console.log(`Wrote ${items.length} exhibitions, updated ${today}`);
})();
