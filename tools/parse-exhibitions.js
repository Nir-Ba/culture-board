// Parsers for museum websites (Tel Aviv Museum of Art, MUZA Eretz Israel Museum, Mishkan Museum of Art Ein Harod).
// Each takes a DOM Document (browser DOMParser or linkedom) and the page URL. No Node APIs, so it can be tested in a browser.
const clean=t=>String(t||"").replace(/[\u200b-\u200f\u2068\u2069\u00a0]/g," ").replace(/\s+/g," ").trim();
// "14/12/26-15/5/27", "30.04.27-23.06.26" (MUZA writes end first), "23.10.26-27.3.27" -> {start,end} as YYYY-MM-DD
function dateRange(text){
  const ds=[...clean(text).matchAll(/(\d{1,2})[./](\d{1,2})[./](\d{2}(?:\d{2})?)(?!\d)/g)].map(m=>{
    const y=m[3].length===2?"20"+m[3]:m[3];return `${y}-${m[2].padStart(2,"0")}-${m[1].padStart(2,"0")}`}).slice(0,2).sort();
  return {start:ds[0]||"",end:ds.length>1?ds[1]:""};
}
// two sentences, at most ~260 characters
function short(t,n=260){
  t=clean(t);const s=t.match(/[^.!?]+[.!?]+["״”]?/g)||[t];let out="";
  for(const x of s){if(out&&out.length+x.length>n)break;out+=x}
  return out.trim();
}
// labels are matched on bare Hebrew letters: sites write "אוצרוּת" with a dagesh or a presentation-form vav (U+FB35)
const letters=t=>String(t||"").replace(/[^\u05d0-\u05ea]/g,"");
const abs=(u,base)=>{try{return new URL(u,base).href}catch(e){return ""}};
const meta=(doc,p)=>doc.querySelector(`meta[property="${p}"]`)?.getAttribute("content")||"";

// ---------- Tel Aviv Museum of Art ----------
// The listing is drawn by script from a JSON API: /api/v2/he/exhibitions/filter?offset=0 (children's shows left out)
const TAM_API="https://www.tamuseum.org.il/api/v2/he/exhibitions/filter?offset=0";
function tamList(json,base){
  return (json.items||[]).filter(i=>i.type==="Exhibition"&&(!i.for_children||i.for_children==="no")&&i.url).map(i=>({url:abs(i.url,base),start:i.start_date||"",end:i.end_date||""}));
}
function tam(doc,url){
  const row=name=>[...doc.querySelectorAll(".metadata_table__metadata")].find(r=>letters(r.querySelector(".metadata_table__metadata_name")?.textContent)===name)?.querySelector(".metadata_table__metadata_content");
  const cur=row("אוצרת");
  const curator=cur?clean((cur.innerHTML.split(/<br\s*\/?>/i)[0]||"").replace(/<[^>]+>/g," ")).replace(/^אוצר\S* והפקה:\s*/,""):"";
  const {start,end}=dateRange(row("תאריך")?.textContent);
  const title=clean(doc.querySelector("h1")?.textContent)||clean(meta(doc,"og:title").split(" / מוזיאון")[0]);
  // paragraphs are split on <br>; the location line, "—" separators and content warnings are dropped
  const about=[...doc.querySelectorAll(".exhibition__short_description p, .exhibition__long_description p")]
    .flatMap(p=>p.innerHTML.split(/<br\s*\/?>/i).map(x=>clean(x.replace(/<[^>]+>/g," ").replace(/&quot;/g,'"').replace(/&amp;/g,"&").replace(/&#39;/g,"'"))))
    .filter(t=>t.length>40&&!/^(התערוכה מוצגת ב|התערוכה כוללת עבודות המציגות|["“״])/.test(t));
  // the og:image link is signed and expires within days; the same file is public without the query string
  const image=meta(doc,"og:image").split("?")[0];
  return {kind:"exhibition",museum:"tam",title,sub:"",curator,about:short(about.join(" ")),start,end,rec:null,url,image,lang:"he"};
}

// ---------- MUZA, Eretz Israel Museum ----------
function muzaLinks(doc,base){return [...new Set([...doc.querySelectorAll('a[href*="/exhibitions/"]')].map(a=>abs(a.getAttribute("href"),base).split(/[?#]/)[0]).filter(u=>/\/exhibitions\/[^/]+\/?$/.test(u)))]}
function muza(doc,url){
  const h1=doc.querySelector("h1");
  const sub=clean(h1?.querySelector("span")?.textContent); // artist, or a tagline
  const title=clean([...(h1?.childNodes||[])].filter(n=>n.nodeType===3).map(n=>n.textContent).join(" "))||clean(meta(doc,"og:title").split(" - ")[0]);
  const det=label=>[...doc.querySelectorAll("ul.list-details li")].find(li=>letters(li.querySelector("span")?.textContent)===label);
  const val=li=>li?[...li.querySelectorAll(":scope > span")].slice(1).map(s=>s.innerHTML.split(/<br\s*\/?>/i).map(x=>clean(x.replace(/<[^>]+>/g," "))).filter(Boolean).join(", ")).join(" "):"";
  const {start,end}=dateRange(det("תאריכים")?.textContent);
  const about=[...doc.querySelectorAll(".wysiwyg-editor p")].map(p=>clean(p.textContent)).filter(t=>t.length>60);
  return {kind:"exhibition",museum:"muza",title,sub,curator:val(det("אוצרת")),about:short(about.join(" ")),start,end,rec:null,url,image:meta(doc,"og:image"),lang:"he"};
}

// ---------- Mishkan Museum of Art, Ein Harod ----------
// The "changing exhibitions" page lists every show (image, "Artist // Title", blurb); its title carries the season's dates.
function einharodList(doc,url){
  const season=dateRange(doc.title);
  const out=[];
  for(const h2 of doc.querySelectorAll("h2")){
    const a=h2.querySelector("a");if(!a||!/\/\//.test(a.textContent))continue;
    const col=h2.closest(".ui-column")||h2.parentElement;
    const [artists,title]=clean(a.textContent).split(/\s*\/\/\s*/);
    const blurb=[...col.querySelectorAll("h4 a")].map(x=>clean(x.textContent)).find(t=>t.length>40&&!/לקריאה נוספת/.test(t))||"";
    const img=col.querySelector("img");
    out.push({kind:"exhibition",museum:"einharod",title:clean(title).replace(/^["״“]|["״”]$/g,"")||clean(artists),sub:title?clean(artists):"",curator:"",about:short(blurb),
      start:season.start,end:season.end,rec:null,url:abs(a.getAttribute("href"),url),image:img?abs(img.getAttribute("src"),url):"",lang:"he"});
  }
  return out;
}
// a show's own page: curator and, if printed, its own dates
function einharod(doc,item){
  const p=[...doc.querySelectorAll("p")].map(x=>clean(x.textContent)).find(t=>/^אוצר(ת|ים|ות)?:/.test(t));
  const body=clean(doc.querySelector(".ui--tagline-box")?.textContent||"");
  const d=dateRange(body);
  return {...item,curator:p?p.replace(/^אוצר(ת|ים|ות)?:\s*/,""):item.curator,start:d.end?d.start:item.start,end:d.end||item.end};
}
if(typeof module!=="undefined")module.exports={TAM_API,tam,tamList,muza,muzaLinks,einharodList,einharod,dateRange,clean};
