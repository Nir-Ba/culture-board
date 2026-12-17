// Helpers shared by update-shows.js and update-exhibitions.js.
const { DOMParser } = require("linkedom");

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15";

// The same page can be linked as encoded or plain Hebrew, with or without a trailing slash.
const urlKey = u => { try { return decodeURI(u).toLowerCase().replace(/\/$/, ""); } catch (e) { return String(u).toLowerCase(); } };

// Today's date in Israel as YYYY-MM-DD, whatever the machine's timezone.
const isoToday = (() => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(new Date()).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
})();

const sleep = ms => new Promise(r => setTimeout(r, ms));

// Fetch a page, 3 tries. Returns null if it could not be read.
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

module.exports = { UA, urlKey, isoToday, getText, getDoc };
