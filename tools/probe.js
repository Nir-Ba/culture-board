const { getDoc } = require("./common.js");
(async () => {
  const d = await getDoc("https://www.cameri.co.il/הצגות_הקאמרי/האשליה/");
  const uls = [...d.querySelectorAll("ul.events-of-this-show")];
  uls.forEach((u, i) => console.log(`==== ul ${i} class=${u.className} parent=${u.parentElement.className} lis=${u.querySelectorAll("li").length}\n` + u.outerHTML.replace(/\s+/g, " ").slice(0, 2200)));
  const h = await getDoc("https://www.habima.co.il/shows/%d7%a4%d7%a8%d7%99%d7%a1%d7%99%d7%9c%d7%94-%d7%9e%d7%9c%d7%9b%d7%aa-%d7%94%d7%9e%d7%93%d7%91%d7%a8/");
  const t = [...h.querySelectorAll("time[datetime]")].map(x => x.getAttribute("datetime") + "/" + (x.closest(".presentations") ? "P" : "other"));
  console.log("==== habima", t.join(" "));
})();
