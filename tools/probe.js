const { getDoc } = require("./common.js");
const pages = [
  ["habima", "https://www.habima.co.il/shows/%d7%a4%d7%a8%d7%99%d7%a1%d7%99%d7%9c%d7%94-%d7%9e%d7%9c%d7%9b%d7%aa-%d7%94%d7%9e%d7%93%d7%91%d7%a8/", "time[datetime]"],
  ["cameri", "https://www.cameri.co.il/הצגות_הקאמרי/האשליה/", "ul.events-of-this-show"],
  ["gesher", "https://www.gesher-theatre.co.il/he/repertoire/a/view/?ContentID=2896", "span.fullDate"],
];
(async () => {
  for (const [t, u, sel] of pages) {
    const d = await getDoc(u);
    if (!d) { console.log(t, "FAILED"); continue; }
    const els = [...d.querySelectorAll(sel)];
    console.log(`==== ${t}: ${els.length} x ${sel}`);
    let box = els[0]; for (let i = 0; i < 3 && box && box.parentElement; i++) box = box.parentElement;
    console.log((box ? box.outerHTML : "").replace(/\s+/g, " ").slice(0, 3500));
  }
})();
