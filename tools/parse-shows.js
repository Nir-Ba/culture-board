// Parsers for the three theatre sites. Each takes a DOM Document (browser DOMParser or linkedom) and the page URL.
// Kept free of Node APIs so the same code can be tested in a browser.
const CREW=/מאת|מחזה|בימוי|תפאור|תאור|תלבוש|מוסיק|מוזיק|תנועה|במאי|צילום|דרמטורג|עורכ|עיצוב|תרגום|עיבוד|הדרכת|ניהול|וידאו|כוריאוג|ליווי|הפקה|נוסח|על פי|ע\.|סאונד|פאות|איפור|אביזר|מפיק|מנהל|קפטן|קורפטיציה|כתוביות|ייצור|אסיסטנט|תכנות|תיאום|קולו|עוזר|השלמת|נגינה|תופים|גיטר|פסנתר|מנצח|כינור/;
const clean=t=>String(t||"").replace(/[\u200b\u200e\u2068\u2069]/g,"").replace(/\s+/g," ").trim();
const DAY=864e5;
function nextISO(dates,today){
  // compare YYYY-MM-DD strings, so the machine's timezone does not matter
  const from=today.toISOString().slice(0,10),lim=new Date(today.getTime()+365*DAY).toISOString().slice(0,10);let best="";
  for(const d of dates)if(d>=from&&d<=lim&&(!best||d<best))best=d;
  return best;
}
// every upcoming performance: [{d:"YYYY-MM-DD",t:"HH:MM",note,buy}], sorted, no duplicates, at most a year ahead
function schedule(perfs,today){
  const from=today.toISOString().slice(0,10),lim=new Date(today.getTime()+365*DAY).toISOString().slice(0,10),seen=new Set(),out=[];
  for(const p of perfs){
    if(!p||!p.d||p.d<from||p.d>lim)continue;
    const k=p.d+" "+(p.t||"");if(seen.has(k))continue;seen.add(k);
    const o={d:p.d,t:/^\d\d:\d\d$/.test(p.t||"")?p.t:""};const n=clean(p.note);if(n)o.note=n;
    if(/^https:\/\//.test(p.buy||""))o.buy=p.buy;out.push(o);
  }
  return out.sort((a,b)=>(a.d+a.t).localeCompare(b.d+b.t));
}
const abs=(h,base)=>{try{return h?new URL(h.trim(),base).href:""}catch(e){return ""}};
// two sentences, at most ~260 characters
function short(t,n=260){
  t=clean(t).split(/\s(?:משך ההצגה|\*בהצגה|\*פוסטר|ההצגה מומלצת|ההצגה מכילה|מומלץ מגיל|קיימת תוספת)/)[0];
  const s=t.match(/[^.!?]+[.!?]+["״]?/g)||[t];let out="";
  for(const x of s){if(out&&out.length+x.length>n)break;out+=x}
  return out.trim();
}
function splitReview(text,source){
  text=clean(text).replace(/^["״“]+|["״”]+$/g,"");source=clean(source).replace(/\.$/,"");
  if(!text||!source||source.length>45)return null;
  if(text.length>170){const s=text.match(/[^.!?]+[.!?]+/);if(s&&s[0].length<=170)text=s[0].trim()+" …";else return null}
  return {text,by:source};
}
function habima(doc,url,today){
  const title=clean(doc.title.split(" - ")[0]);
  const sub=clean(doc.querySelector(".show-desc h2.content-title")?.textContent);
  const about=[...doc.querySelectorAll(".show-desc p.content-subtitle")].map(p=>p.textContent).join(" ");
  const perfs=[...doc.querySelectorAll("time[datetime]")].map(t=>{const v=t.getAttribute("datetime");const li=t.closest("li");return {d:v.slice(0,10),t:v.slice(11,16),buy:abs(li&&li.querySelector("a[href]")?.getAttribute("href"),url)}});
  const dates=perfs.map(p=>p.d);
  const credits=[...doc.querySelectorAll("ul.actors-names li")].map(li=>clean(li.textContent)).map(x=>{const i=x.indexOf(":");return i>0?[x.slice(0,i).trim(),x.slice(i+1).trim()]:["",x]});
  const by=(credits.find(([l])=>/מאת|מחזה|על פי|ע״פ/.test(l))||[])[1]||"";
  const director=(credits.find(([l])=>/בימוי/.test(l))||[])[1]||"";
  let cast=[...doc.querySelectorAll(".actor-info-text")].filter(e=>!CREW.test(e.querySelector(".actor-role")?.textContent||"")).map(e=>clean(e.querySelector(".actor-name")?.textContent));
  if(!cast.length)cast=credits.filter(([l])=>l&&!CREW.test(l)).map(([,n])=>n);
  const img=doc.querySelector("img.thumb-img");
  return {kind:"show",theatre:"habima",title,genre:sub.length<=90&&sub!==title?sub:"",by:clean(by),director:clean(director),cast:cast.filter(Boolean).slice(0,6),
    about:short((sub.length>90?sub+" ":"")+about),next:nextISO(dates,today),hasDates:dates.length>0,dates:schedule(perfs,today),rec:null,url,image:img?(img.getAttribute("src")||img.getAttribute("data-src")||""):"",lang:"he"};
}
function cameri(doc,url,today){
  const title=clean((doc.title||"").split(/ [–-] /)[0]);
  const top=clean(doc.querySelector(".show-title-area p.top-text")?.textContent);
  const by=(top.match(/מאת:?\s*(.+?)(?=\s+(?:תרגום|בימוי|ע"פ|על פי|מוזיקה|מוסיקה|מילים|מילות|לחנים|ניהול|עיבוד|בהשראת|מבוסס)|\s*\||$)/)||[])[1]||"";
  const director=(top.match(/בימוי(?: ודרמטורגיה)?:?\s*(.+?)(?=\s+(?:מוזיקה|מוסיקה|תרגום|בהשתתפות|ניהול|בהשראת|מילים|מילות|לחנים|כוריאוגרפיה)|\s*\||$)/)||[])[1]||"";
  const about=[...doc.querySelectorAll("#about .show-content p")].map(p=>p.textContent).join(" ");
  const cast=[...doc.querySelectorAll(".actors-list p.actor-name")].map(p=>clean(p.textContent));
  const y=today.getFullYear(),m0=today.getMonth()+1;
  const perfs=[...doc.querySelectorAll("ul.events-of-this-show li")].map(li=>{
    const sp=[...li.querySelectorAll("p span")].map(x=>clean(x.textContent));
    const m=(sp[0]||"").match(/^(\d\d)\.(\d\d)$/);if(!m)return null;const yy=+m[2]<m0-1?y+1:y;
    return {d:`${yy}-${m[2]}-${m[1]}`,t:sp.find(x=>/^\d\d:\d\d$/.test(x))||"",note:li.querySelector(".sbttls")?.textContent,buy:abs(li.querySelector("a[href]")?.getAttribute("href"),url)};
  }).filter(Boolean);
  const dates=perfs.map(p=>p.d);
  let rec=null;
  for(const li of doc.querySelectorAll(".reviews-list .review-inner")){const r=splitReview(li.querySelector(".review-quote")?.textContent,li.querySelector(".review-source")?.textContent);if(r){rec={...r,url,via:"cameri.co.il"};break}}
  const tidy=x=>clean(x).replace(/[\s,|]+$/,"");
  return {kind:"show",theatre:"cameri",title,genre:"",by:tidy(by),director:/^ו/.test(director)?"":tidy(director),cast:[...new Set(cast)].slice(0,6),about:short(about),next:nextISO(dates,today),hasDates:dates.length>0,dates:schedule(perfs,today),
    rec,url,image:doc.querySelector('meta[property="og:image"]')?.getAttribute("content")||"",lang:"he"};
}
function gesher(doc,url,today){
  const title=clean(doc.querySelector("#headline h1")?.textContent);
  const sub=clean(doc.querySelector("#subheadline h2")?.textContent);
  const perfs=[...doc.querySelectorAll("span.fullDate")].map(s=>{const m=clean(s.textContent).match(/(\d\d)\/(\d\d)\/(\d{4})/);if(!m)return null;const li=s.closest("li");
    return {d:`${m[3]}-${m[2]}-${m[1]}`,t:clean(li&&li.querySelector(".DateTime")?.textContent),note:li&&li.querySelector(".subtitleShow")?.textContent,buy:abs(li&&li.querySelector(".purchaseLink a[href]")?.getAttribute("href"),url)}}).filter(Boolean);
  const dates=perfs.map(p=>p.d);
  const body=doc.querySelector("#body");
  const paras=body?[...body.querySelectorAll("p")].map(p=>clean(p.textContent)).filter(t=>t.length>60&&!/^["״“]/.test(t)):[];
  const listAfter=word=>{const h=[...doc.querySelectorAll("h3")].find(h=>clean(h.textContent)===word);let e=h&&h.nextElementSibling;while(e&&e.tagName!=="UL")e=e.nextElementSibling;return e?[...e.querySelectorAll("li")]:[]};
  const creators=listAfter("יוצרים").map(li=>clean(li.textContent));
  const pick=re=>{const x=creators.find(c=>re.test(c.split(":")[0]));return x&&x.includes(":")?x.split(":").slice(1).join(":").trim():""};
  const cast=listAfter("שחקנים").map(li=>clean(li.querySelector("strong")?.textContent)).filter(Boolean);
  let rec=null;
  for(const q of doc.querySelectorAll(".repertoire-quotes__item")){const r=splitReview(q.querySelector(".quotes-text")?.textContent,q.querySelector(".quotes-author")?.textContent);if(r){rec={...r,url,via:"gesher-theatre.co.il"};break}}
  const img=[...doc.querySelectorAll('a[href*="cdn77"],img[src*="cdn77"]')].map(e=>e.getAttribute("href")||e.getAttribute("src")).find(u=>/\.(webp|jpe?g|png)$/i.test(u))||"";
  return {kind:"show",theatre:"gesher",title,genre:sub!==title&&!/^(מאת|בימוי)/.test(sub)?sub:"",by:pick(/מאת|על פי|מחזה/),director:pick(/^בימוי/)||pick(/בימוי/),cast:[...new Set(cast)].slice(0,6),about:short(paras.slice(0,2).join(" ")),
    next:nextISO(dates,today),hasDates:dates.length>0,dates:schedule(perfs,today),rec,url,image:img,lang:"he"};
}
// links to show pages on each theatre's listing page; children's and guest shows left out
function habimaLinks(doc,base){return [...new Set([...doc.querySelectorAll('a[href*="/shows/"]')].map(a=>new URL(a.getAttribute("href"),base).href.split("#")[0]).filter(u=>/\/shows\/[^/]+\/?$/.test(u)&&!/\/en\//.test(u)))]}
function cameriLinks(doc,base){
  const inShows=/%D7%94%D7%A6%D7%92%D7%95%D7%AA_%D7%94%D7%A7%D7%90%D7%9E%D7%A8%D7%99\/|הצגות_הקאמרי\//i; // href points into the shows section
  const showPage=/הצגות_הקאמרי\/[^/]+\/?$/; // one show, not the section itself
  const skip=/הצגות ילדים|הצגה אורחת/; // children's and guest shows
  const urls=[...doc.querySelectorAll("a")]
    .filter(a=>inShows.test(a.getAttribute("href")||"")&&!skip.test(a.textContent))
    .map(a=>new URL(a.getAttribute("href"),base).href)
    .filter(u=>showPage.test(decodeURI(u)));
  return [...new Set(urls)];
}
function gesherLinks(doc,base){
  const all=[...doc.querySelectorAll("a[href*='ContentID=']")].map(a=>({u:new URL(a.getAttribute("href").trim(),base),kid:/הצגת ילדים/.test(a.textContent)})).filter(x=>/\/repertoire\/a\/view\/$/.test(x.u.pathname));
  const id=x=>x.u.searchParams.get("ContentID"),kids=new Set(all.filter(x=>x.kid).map(id));
  return [...new Set(all.map(id).filter(i=>i&&!kids.has(i)))].map(i=>"https://www.gesher-theatre.co.il/he/repertoire/a/view/?ContentID="+i);
}
if(typeof module!=="undefined")module.exports={habima,cameri,gesher,habimaLinks,cameriLinks,gesherLinks,clean};
