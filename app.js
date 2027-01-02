// Culture board: shows books.json (written weekly by a Claude job) filtered by the interests ticked here.
// Covers and missing publishers come from Open Library. No API keys.
{
const TOPICS=["Literary fiction","Thrillers & crime","Science fiction","Fantasy","Historical fiction","Romance","Biography & memoir","History","Science","Psychology","Philosophy","Politics & society","Business","Art & design","Poetry","Food & cooking","Travel","Israeli literature","Young adult"];
const LANGS=[["en","English"],["he","Hebrew"]];
const COLORS=["#1f3fbf","#e8432e","#14141f","#0d7c86","#b5266b","#c77d0a","#4a3aa8","#2e6b3f"];
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const safeUrl=u=>typeof u==="string"&&/^https:\/\//i.test(u)?u:"";
const keyOf=b=>(b.title+"|"+b.author).toLowerCase();
const hash=s=>{let h=0;for(const c of s)h=(h*31+c.charCodeAt(0))|0;return Math.abs(h)};

// ---------- local storage (this device only) ----------
const LS="culture-board-v2";const COVERS_V=2;
let prefs={topics:[],custom:[],langs:["en","he"],saved:{},seen:{},visit:{},view:"books"};
let coverCache={};
try{const v=JSON.parse(localStorage.getItem(LS)||"null");if(v){prefs=Object.assign(prefs,v.prefs);coverCache=v.coversV===COVERS_V?(v.covers||{}):{}}}catch(e){}
const save=()=>{try{localStorage.setItem(LS,JSON.stringify({prefs,covers:coverCache,coversV:COVERS_V}))}catch(e){}};
let feed={updated:"",items:[]},filter="All",lang="all";
let shows={updated:"",items:[]},view=["theatre","exhibitions"].includes(prefs.view)?prefs.view:"books",stage="All",hall="All";
if(!prefs.visit)prefs.visit={};

// ---------- interests ----------
const allTopics=()=>[...TOPICS,...prefs.custom];
function renderPrefs(){
  $("topics").innerHTML=allTopics().map(t=>{const custom=prefs.custom.includes(t);
    return `<button class="chip" data-t="${esc(t)}" aria-pressed="${prefs.topics.includes(t)}">${esc(t)}${custom?`<span class="x" data-del="${esc(t)}" aria-label="Remove">×</span>`:""}</button>`}).join("");
  $("langs").innerHTML=LANGS.map(([c,n])=>`<button class="chip" data-l="${c}" aria-pressed="${prefs.langs.includes(c)}">${n}</button>`).join("");
}
const changed=()=>{save();renderPrefs();if(since)runExplore();else renderBoard()};
$("topics").addEventListener("click",e=>{
  const del=e.target.closest("[data-del]");
  if(del){const t=del.dataset.del;prefs.custom=prefs.custom.filter(x=>x!==t);prefs.topics=prefs.topics.filter(x=>x!==t);return changed()}
  const b=e.target.closest("[data-t]");if(!b)return;const t=b.dataset.t,l=prefs.topics;
  prefs.topics=l.includes(t)?l.filter(x=>x!==t):[...l,t];changed();
});
$("langs").addEventListener("click",e=>{
  const b=e.target.closest("[data-l]");if(!b)return;const c=b.dataset.l,l=prefs.langs;
  prefs.langs=l.includes(c)?l.filter(x=>x!==c):[...l,c];changed();
});
function addCustom(){
  const v=$("custom").value.trim().slice(0,40);if(!v)return;
  if(!allTopics().some(t=>t.toLowerCase()===v.toLowerCase()))prefs.custom.push(v);
  if(!prefs.topics.includes(v))prefs.topics.push(v);
  $("custom").value="";changed();
}
$("addBtn").onclick=addCustom;
$("custom").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();addCustom()}});

// ---------- board ----------
function msg(html,err){$("msg").innerHTML=html?`<div class="msg${err?" err":""}">${html}</div>`:""}
const mine=()=>(since?explore.items:feed.items).filter(b=>prefs.topics.includes(b.interest)&&prefs.langs.includes(b.lang));

// ---------- "published from year X on": live search in Open Library (keyless) ----------
const SUBJECT={"Literary fiction":'subject:"literary fiction"',"Thrillers & crime":"subject:thriller","Science fiction":'subject:"science fiction"',"Fantasy":"subject:fantasy","Historical fiction":'subject:"historical fiction"',"Romance":"subject:romance","Biography & memoir":"subject:biography","History":"subject:history -subject:fiction","Science":'subject:"popular science"',"Psychology":"subject:psychology","Philosophy":"subject:philosophy","Politics & society":"subject:politics","Business":"subject:business","Art & design":"subject:art -subject:fiction","Poetry":"subject:poetry","Food & cooking":"subject:cooking","Travel":"subject:travel -subject:fiction","Israeli literature":"subject:israel","Young adult":'subject:"young adult fiction"'};
let since=0,explore={key:"",items:[]},exploreRun=0;
const thisYear=new Date().getFullYear();
const HEB=/[\u0590-\u05FF]/;
$("since").innerHTML=`<option value="0">New this season (weekly list with reviews)</option>`+Array.from({length:27},(_,i)=>thisYear-i).map(y=>`<option value="${y}">From ${y} on</option>`).join("");
function sinceHint(){$("sinceHint").textContent=since?"Searched live in Open Library, newest first. Reviews show Open Library reader ratings where they exist.":""}
$("since").onchange=()=>{since=+$("since").value;prefs.since=since;save();sinceHint();since?runExplore():(msg(""),renderBoard())};
async function runExplore(){
  const key=[since,prefs.topics.join("|"),prefs.langs.join("|")].join("#");
  if(explore.key===key){renderBoard();return}
  const run=++exploreRun,jobs=[];
  for(const t of prefs.topics)for(const l of prefs.langs)jobs.push([t,l]);
  if(!jobs.length){explore={key,items:[]};renderBoard();return}
  msg(`<div class="ptxt"><span id="ptxt">Looking for books from ${since} on…</span></div><div class="prog" role="progressbar" aria-label="Searching books" aria-valuemin="0" aria-valuemax="100"><i id="pbar"></i></div>`);
  const found=new Map();let done=0;
  const one=async([topic,l])=>{
    try{
      const q=`${SUBJECT[topic]||'subject:"'+topic+'"'} language:${l==="he"?"heb":"eng"} first_publish_year:[${since} TO ${thisYear}]`;
      const u=`https://openlibrary.org/search.json?sort=rating&limit=${l==="he"?40:12}&fields=key,title,subtitle,author_name,first_publish_year,publisher,cover_i,isbn,ratings_average,ratings_count&q=`+encodeURIComponent(q);
      const r=await fetch(u);if(!r.ok)return;
      // Open Library's language:heb matches works with any Hebrew edition, so many come back with English titles.
      // Keep only titles written in the chosen language's script.
      const docs=((await r.json()).docs||[]).filter(v=>v.title&&(l==="he"?HEB.test(v.title):!HEB.test(v.title)&&v.cover_i)).slice(0,6);
      for(const v of docs){
        const url="https://openlibrary.org"+v.key;
        const b={kind:"book",title:v.subtitle&&v.title.length<30?v.title+": "+v.subtitle:v.title,author:(v.author_name||["Unknown"]).slice(0,2).join(", "),
          publisher:(v.publisher||[])[0]||"",isbn:l==="he"?"":(v.isbn||[]).find(x=>x.length===13)||"",published:String(v.first_publish_year||""),lang:l,interest:topic,
          about:"",url,cover:v.cover_i?olCover(v.cover_i):"",
          rec:v.ratings_count&&v.ratings_average?{text:`${v.ratings_average.toFixed(1)} out of 5 from ${v.ratings_count} reader rating${v.ratings_count>1?"s":""}`,by:"Open Library readers",url}:null};
        const k=keyOf(b);if(!found.has(k))found.set(k,b);
      }
    }catch(e){}
    done++;const bar=$("pbar");if(bar&&run===exploreRun)bar.style.width=(100*done/jobs.length)+"%";
  };
  for(let i=0;i<jobs.length;i+=4){if(run!==exploreRun)return;await Promise.all(jobs.slice(i,i+4).map(one))}
  if(run!==exploreRun)return;
  const items=[...found.values()].sort((a,b)=>b.published.localeCompare(a.published));
  explore={key,items};msg(items.length?"":`No books found from ${since} on for these interests. Try an earlier year.`,!items.length);
  filter="All";renderBoard();
}
function renderBoard(){
  renderRope();
  if(view==="theatre")return renderTheatre();
  if(view==="exhibitions")return renderExhibitions();
  const items=mine(),savedList=Object.values(prefs.saved||{});
  $("status").textContent=since?`${items.length} books from ${since} on`:feed.updated?`${items.length} new books for you · updated ${feed.updated}`:"New books, picked for you";
  $("bar").hidden=!items.length&&!savedList.length;
  const cats=["All",...new Set(items.map(b=>b.interest))];
  if(savedList.length)cats.push("Saved");
  if(!cats.includes(filter))filter="All";
  const langBtns=[["all","All languages"],["en","English"],["he","עברית"]].map(([c,n])=>`<button class="chip" data-lang="${c}" aria-pressed="${c===lang}">${n}</button>`).join("");
  $("filters").innerHTML=langBtns+'<span class="sep"></span>'+cats.map(c=>`<button class="chip" data-f="${esc(c)}" aria-pressed="${c===filter}">${esc(c)}${c==="Saved"?` (${savedList.length})`:""}</button>`).join("");
  const list=(filter==="Saved"?savedList:filter==="All"?items:items.filter(b=>b.interest===filter)).filter(b=>lang==="all"||b.lang===lang);
  if(!list.length){
    $("grid").innerHTML=!prefs.topics.length?`<div class="empty"><h2>Your board is empty</h2><p>Open <b>Your interests</b> and tick what you like to read.</p></div>`
      :`<div class="empty"><p>No new books this week match these interests and languages.</p></div>`;
    return;
  }
  $("grid").innerHTML=list.map(cardHtml).join("");
}
// ---------- "want to read" laundry rope ----------
let lastSaved=null;
function renderRope(){
  const th=view!=="books",ex=view==="exhibitions",list=Object.values((ex?prefs.visit:th?prefs.seen:prefs.saved)||{}),kf=ex?exKey:th?showKey:keyOf;
  $("rope").setAttribute("aria-label",th?"Want to see":"Want to read");
  $("rope").hidden=!list.length;if(!list.length)return;
  const box=$("ropeIn"),n=list.length,step=118;
  box.style.minWidth=Math.max(n*step+60,0)+"px";
  const W=Math.max(box.clientWidth,n*step+60),sag=Math.min(46,10+n*4);
  const xs=list.map((_,i)=>(i+0.5)*W/n),yAt=x=>14+sag*4*(x/W)*(1-x/W);
  box.innerHTML=`<svg viewBox="0 0 ${W} 236" preserveAspectRatio="none" aria-hidden="true"><path d="M0 14 Q ${W/2} ${14+sag*2} ${W} 14"/></svg>`+
   list.map((b,i)=>{const k=kf(b),r=(hash(k)%9)-4;
     return `<button class="peg${k===lastSaved?" new":""}" data-peg="${esc(k)}" style="left:${xs[i]}px;top:${yAt(xs[i])-6}px;--r:${r}deg;transform:rotate(${r}deg)" title="${esc(b.title)}"><span class="pin"></span><span class="bk"><span class="cv" style="background:${COLORS[hash(k)%COLORS.length]}" dir="auto">${(th?posterTag(b,b.title):imgTag(b,b.title))||esc(b.title)}</span><span class="tt" dir="auto">${esc(b.title)}</span></span></button>`}).join("")+
   `<h2>${th?"Want to see":"Want to read"}</h2>`;
  lastSaved=null;
}
$("ropeIn").addEventListener("click",e=>{
  const p=e.target.closest("[data-peg]");if(!p)return;
  if(view==="theatre")stage="Saved";else if(view==="exhibitions")hall="Saved";else{filter="Saved";lang="all"}
  renderBoard();
  const card=document.querySelector(`[data-save="${CSS.escape(p.dataset.peg)}"],[data-see="${CSS.escape(p.dataset.peg)}"],[data-visit="${CSS.escape(p.dataset.peg)}"]`)?.closest(".card");
  if(card){card.scrollIntoView({behavior:"smooth",block:"center"});card.classList.add("flash");setTimeout(()=>card.classList.remove("flash"),1600)}
});
let ropeW=0;const ropeRO=new ResizeObserver(()=>{const w=$("rope").clientWidth;if(w&&w!==ropeW){ropeW=w;renderRope()}});ropeRO.observe($("rope"));

function cardHtml(b){
  const k=keyOf(b),isSaved=!!prefs.saved[k],col=COLORS[hash(k)%COLORS.length],c=coverCache[k]||{};
  const publisher=b.publisher||c.publisher||"";
  const rec=b.rec&&b.rec.text?b.rec:null,recUrl=rec&&safeUrl(rec.url),url=safeUrl(b.url);
  return `<article class="card">
  <div class="head">
    <div class="cov" style="background:${col}" dir="auto">${imgTag(b,"Cover of "+b.title)||esc(b.title)}</div>
    <div>
      <h3 dir="auto">${esc(b.title)}</h3>
      <div class="au" dir="auto">${esc(b.author)}</div>
      <div class="meta"><span class="tag">${esc(b.interest)}</span>${publisher?`<span dir="auto">${esc(publisher)}</span>`:""}<span>${esc(b.published)}</span><span>${b.lang==="he"?"Hebrew":"English"}</span></div>
    </div>
  </div>
  ${b.about?`<p class="about" dir="auto">${esc(b.about)}</p>`:""}
  ${rec?`<blockquote class="rec" dir="auto"><q>${esc(rec.text)}</q><span class="by">${recUrl?`<a href="${esc(recUrl)}" target="_blank" rel="noopener">${esc(rec.by)}</a>`:esc(rec.by)}</span></blockquote>`:`<p class="why"><b>Review:</b> NA</p>`}
  <div class="acts">
    <button data-save="${esc(k)}" class="${isSaved?"on":""}" aria-pressed="${isSaved}">${isSaved?"Saved":"Want to read"}</button>
    ${url?`<a href="${esc(url)}" target="_blank" rel="noopener">Book page</a>`:""}
  </div></article>`;
}
$("filters").addEventListener("click",e=>{const g=e.target.closest("[data-lang]");if(g){lang=g.dataset.lang;renderBoard();return}const b=e.target.closest("[data-f]");if(!b)return;filter=b.dataset.f;renderBoard()});
$("grid").addEventListener("click",e=>{
  const x=e.target.closest("[data-visit]");
  if(x){const k=x.dataset.visit,s=prefs.visit;if(s[k])delete s[k];else{const it=exhibits.items.find(i=>exKey(i)===k);if(it){s[k]=it;lastSaved=k}}save();renderBoard();return}
  const v=e.target.closest("[data-see]");
  if(v){const k=v.dataset.see,s=prefs.seen;if(s[k])delete s[k];else{const it=shows.items.find(x=>showKey(x)===k);if(it){s[k]=it;lastSaved=k}}save();renderBoard();return}
  const sc=e.target.closest("[data-sched]");if(sc){openSchedule(sc.dataset.sched);return}
  const card=e.target.closest("[data-show]");if(card&&!e.target.closest("a,button")){openSchedule(card.dataset.show);return}
  const b=e.target.closest("[data-save]");if(!b)return;const k=b.dataset.save,s=prefs.saved;
  if(s[k])delete s[k];else{const it=(since?explore.items:feed.items).find(x=>keyOf(x)===k);if(it){s[k]=Object.assign({},it,coverCache[k]||{});lastSaved=k}}
  save();renderBoard();
});

// ---------- theatre: shows.json (Habima, Cameri, Gesher), written weekly by a Claude job ----------
const THEATRES=[["habima","הבימה"],["cameri","הקאמרי"],["gesher","גשר"]];
const theatreName=t=>(THEATRES.find(x=>x[0]===t)||[t,t])[1];
const showKey=s=>(s.theatre+"|"+s.title).toLowerCase();
function posterTag(s,alt){const u=safeUrl(s.image);return u?`<img src="${esc(u)}" alt="${esc(alt)}" loading="lazy" data-t="${esc(s.title)}" referrerpolicy="no-referrer" onerror="this.parentElement.textContent=this.dataset.t">`:""}
const fmtDate=d=>{if(!d)return "";const [y,m,dd]=d.split("-");return `${+dd}.${+m}.${y.slice(2)}`};
function showCard(s){
  const k=showKey(s),on=!!prefs.seen[k],rec=s.rec&&s.rec.text?s.rec:null,recUrl=rec&&safeUrl(rec.url),url=safeUrl(s.url);
  const credits=[s.by&&`מאת ${s.by}`,s.director&&`בימוי ${s.director}`].filter(Boolean).join(" · ");
  const n=upcoming(s).length;
  return `<article class="card" dir="rtl" lang="he" data-show="${esc(k)}" title="לוח ההצגות">
  <div class="head">
    <div class="cov" style="background:${COLORS[hash(k)%COLORS.length]}">${posterTag(s,"פוסטר "+s.title)||esc(s.title)}</div>
    <div>
      <h3>${esc(s.title)}</h3>
      ${credits?`<div class="au">${esc(credits)}</div>`:""}
      <div class="meta"><span class="tag">${esc(theatreName(s.theatre))}</span>${s.genre?`<span>${esc(s.genre)}</span>`:""}${s.next?`<span>הצגה קרובה: ${esc(fmtDate(s.next))}</span>`:""}</div>
    </div>
  </div>
  ${s.about?`<p class="about">${esc(s.about)}</p>`:""}
  ${s.cast&&s.cast.length?`<p class="cast"><b>משתתפים:</b> ${esc(s.cast.join(", "))}</p>`:""}
  ${rec?`<blockquote class="rec"><q>${esc(rec.text)}</q><span class="by">${recUrl?`<a href="${esc(recUrl)}" target="_blank" rel="noopener">${esc(rec.by)}</a>`:esc(rec.by)}${rec.via?` · מצוטט באתר התיאטרון`:""}</span></blockquote>`:`<p class="why"><b>ביקורת:</b> NA</p>`}
  <div class="acts">
    <button data-see="${esc(k)}" class="${on?"on":""}" aria-pressed="${on}">${on?"Saved":"Want to see"}</button>
    ${n?`<button data-sched="${esc(k)}">לוח הצגות (${n})</button>`:""}
    ${url?`<a href="${esc(url)}" target="_blank" rel="noopener">Tickets &amp; info</a>`:""}
  </div></article>`;
}
// ---------- full schedule of one show, opened by tapping its card ----------
const todayISO=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`};
function upcoming(s){const t=todayISO();return (Array.isArray(s.dates)?s.dates:[]).filter(p=>p&&p.d>=t)}
const HEB_DAYS=["ראשון","שני","שלישי","רביעי","חמישי","שישי","שבת"];
function openSchedule(k){
  const s=shows.items.find(x=>showKey(x)===k)||prefs.seen[k];if(!s)return;
  const list=upcoming(s),url=safeUrl(s.url);let mo="",rows="";
  for(const p of list){
    const dt=new Date(p.d+"T12:00:00"),m=dt.toLocaleDateString("he-IL",{month:"long",year:"numeric"});
    if(m!==mo){mo=m;rows+=`<li class="mo">${esc(m)}</li>`}
    const buy=safeUrl(p.buy);
    rows+=`<li><span class="dd">יום ${HEB_DAYS[dt.getDay()]}, ${esc(fmtDate(p.d))}</span><span class="tt">${esc(p.t||"")}</span><span class="nt">${esc(p.note||"")}</span>${buy?`<a href="${esc(buy)}" target="_blank" rel="noopener">לרכישה</a>`:""}</li>`;
  }
  const d=$("sched");
  d.innerHTML=`<div class="sh"><div style="flex:1"><h2 id="schedTitle">${esc(s.title)}</h2><div class="sub">${esc(theatreName(s.theatre))} · ${list.length?`${list.length} הצגות מתוכננות`:"אין מועדים"}</div></div><button class="x" data-close aria-label="סגירה">✕</button></div>
  ${list.length?`<ol>${rows}</ol>`:`<p class="none">${s.dates?"אין הצגות מתוכננות כרגע.":"לוח ההצגות ייטען בעדכון השבועי הבא."}${url?` <a href="${esc(url)}" target="_blank" rel="noopener">לאתר התיאטרון</a>`:""}</p>`}`;
  if(typeof d.showModal==="function")d.showModal();else d.setAttribute("open","");
}
$("sched").addEventListener("click",e=>{const d=$("sched");if(e.target.closest("[data-close]")||e.target===d){d.close?d.close():d.removeAttribute("open")}});
function renderTheatre(){
  const seenList=Object.values(prefs.seen||{});
  $("status").textContent=shows.updated?`${shows.items.length} shows at Habima, Cameri and Gesher`:"Theatre in Tel Aviv";
  $("bar").hidden=false;$("upd").hidden=false;$("updDate").textContent=shows.updated?fmtDay(shows.updated):"–";$("updHint").textContent="Shows update automatically every Thursday.";
  const cats=[["All","All theatres"],...THEATRES];if(seenList.length)cats.push(["Saved",`Want to see (${seenList.length})`]);
  if(!cats.some(c=>c[0]===stage))stage="All";
  $("filters").innerHTML=cats.map(([c,n])=>`<button class="chip" data-stage="${esc(c)}" aria-pressed="${c===stage}">${esc(n)}</button>`).join("");
  const list=stage==="Saved"?seenList:stage==="All"?shows.items:shows.items.filter(s=>s.theatre===stage);
  const sorted=[...list].sort((a,b)=>(a.next||"9999").localeCompare(b.next||"9999"));
  $("grid").innerHTML=sorted.length?sorted.map(showCard).join(""):`<div class="empty"><p>${shows.failed&&!shows.items.length?"Couldn't load the shows. Check the internet connection and reopen the app.":"No shows loaded yet."}</p></div>`;
}
$("filters").addEventListener("click",e=>{const b=e.target.closest("[data-stage]");if(!b)return;stage=b.dataset.stage;renderBoard()});
function fmtDay(iso){const d=new Date(iso+"T12:00:00");return isNaN(d)?iso:d.toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"})}
async function loadShows(){
  try{const r=await fetch("shows.json",{cache:"no-cache"});if(!r.ok)throw new Error(r.status);const j=await r.json();shows={...j,items:Array.isArray(j&&j.items)?j.items:[]}}catch(e){shows.failed=true}
  if(view==="theatre")renderBoard();
}
// ---------- exhibitions: exhibitions.json, written weekly by a GitHub Actions job (TAM, MUZA, Ein Harod) plus hand-picked museums ----------
const MUSEUMS=[["tam","מוזיאון תל אביב"],["muza","מוז\"א"],["einharod","עין חרוד"],["imj","מוזיאון ישראל"],["hma","מוזיאון חיפה"],["ptm","מוזיאון פתח תקווה"]];
const museumName=m=>(MUSEUMS.find(x=>x[0]===m)||[m,m])[1];
const exKey=x=>(x.museum+"|"+x.title).toLowerCase();
const LONG_DAYS=60;
const isoDay=d=>new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
let exhibits={updated:"",items:[]};
function exCard(x){
  const k=exKey(x),on=!!prefs.visit[k],rec=x.rec&&x.rec.text?x.rec:null,recUrl=rec&&safeUrl(rec.url),url=safeUrl(x.url),today=isoDay(new Date());
  const when=[x.start&&x.start>today?`נפתחת ${fmtDate(x.start)}`:"",x.end?`עד ${fmtDate(x.end)}`:"ללא תאריך סיום"].filter(Boolean).join(" · ");
  return `<article class="card" dir="rtl" lang="he">
  <div class="head">
    <div class="cov" style="background:${COLORS[hash(k)%COLORS.length]}">${posterTag(x,x.title)||esc(x.title)}</div>
    <div>
      <h3>${esc(x.title)}</h3>
      ${x.sub?`<div class="au">${esc(x.sub)}</div>`:""}
      <div class="meta"><span class="tag">${esc(museumName(x.museum))}</span><span>${esc(when)}</span></div>
      ${x.curator?`<div class="meta"><span>אוצרות: ${esc(x.curator)}</span></div>`:""}
    </div>
  </div>
  ${x.about?`<p class="about">${esc(x.about)}</p>`:""}
  ${rec?`<blockquote class="rec"><q>${esc(rec.text)}</q><span class="by">${recUrl?`<a href="${esc(recUrl)}" target="_blank" rel="noopener">${esc(rec.by)}</a>`:esc(rec.by)}</span></blockquote>`:`<p class="why"><b>ביקורת:</b> NA</p>`}
  <div class="acts">
    <button data-visit="${esc(k)}" class="${on?"on":""}" aria-pressed="${on}">${on?"Saved":"Want to see"}</button>
    ${url?`<a href="${esc(url)}" target="_blank" rel="noopener">Museum page</a>`:""}
  </div></article>`;
}
function renderExhibitions(){
  const visitList=Object.values(prefs.visit||{}),now=new Date(),today=isoDay(now),far=isoDay(new Date(now.getTime()+LONG_DAYS*864e5));
  const running=exhibits.items.filter(x=>!x.end||x.end>=today),long=running.filter(x=>!x.end||x.end>=far),soon=running.filter(x=>x.end&&x.end<far);
  $("status").textContent=exhibits.updated?`${long.length} exhibitions open for at least 2 more months`:"Museum exhibitions in Israel";
  $("bar").hidden=false;$("upd").hidden=false;$("updDate").textContent=exhibits.updated?fmtDay(exhibits.updated):"–";$("updHint").textContent="Exhibitions update automatically every Thursday.";
  const here=new Set(long.map(x=>x.museum));
  const cats=[["All","All museums"],...MUSEUMS.filter(m=>here.has(m[0]))];
  if(soon.length)cats.push(["Soon",`Closing soon (${soon.length})`]);
  if(visitList.length)cats.push(["Saved",`Want to see (${visitList.length})`]);
  if(!cats.some(c=>c[0]===hall))hall="All";
  $("filters").innerHTML=cats.map(([c,n])=>`<button class="chip" data-hall="${esc(c)}" aria-pressed="${c===hall}">${esc(n)}</button>`).join("");
  const list=hall==="Saved"?visitList:hall==="Soon"?soon:hall==="All"?long:long.filter(x=>x.museum===hall);
  const sorted=[...list].sort((a,b)=>(a.end||"9999").localeCompare(b.end||"9999"));
  $("grid").innerHTML=sorted.length?sorted.map(exCard).join(""):`<div class="empty"><p>${exhibits.failed&&!exhibits.items.length?"Couldn't load the exhibitions. Check the internet connection and reopen the app.":"No exhibitions loaded yet."}</p></div>`;
}
$("filters").addEventListener("click",e=>{const b=e.target.closest("[data-hall]");if(!b)return;hall=b.dataset.hall;renderBoard()});
async function loadExhibits(){
  try{const r=await fetch("exhibitions.json",{cache:"no-cache"});if(!r.ok)throw new Error(r.status);const j=await r.json();exhibits={...j,items:Array.isArray(j&&j.items)?j.items:[]}}catch(e){exhibits.failed=true}
  if(view==="exhibitions")renderBoard();
}
function setView(v){
  view=v;prefs.view=v;save();
  document.querySelectorAll("[data-view]").forEach(t=>t.setAttribute("aria-selected",String(t.dataset.view===v)));
  document.body.classList.toggle("alt",v!=="books");$("upd").hidden=v==="books";
  renderBoard();
}
document.querySelectorAll("[data-view]").forEach(t=>t.addEventListener("click",()=>setView(t.dataset.view)));

// ---------- covers + publisher: looked up in Open Library; images tried from Amazon, Google Books, then Open Library ----------
const OL="https://openlibrary.org/search.json?limit=1&fields=cover_i,publisher,isbn&";
const olCover=id=>`https://covers.openlibrary.org/b/id/${id}-M.jpg`;
const isbn10=i=>{const b=i.slice(3,12);let t=0;for(let k=0;k<9;k++)t+=(10-k)*+b[k];const c=(11-t%11)%11;return b+(c===10?"X":c)};
// cover image candidates, best first; the <img> moves to the next one if an image is missing
function coverList(b){
  const c=coverCache[keyOf(b)]||{},out=[],isbn=String(b.isbn||c.isbn||"").replace(/[^0-9X]/gi,"");
  if(/^978\d{10}$/.test(isbn))out.push(`https://images-na.ssl-images-amazon.com/images/P/${isbn10(isbn)}.01.L.jpg`);
  if(isbn.length===13)out.push(`https://books.google.com/books/content?vid=ISBN${isbn}&printsec=frontcover&img=1&zoom=1`);
  for(const u of [c.cover,b.cover])if(safeUrl(u)&&!out.includes(u))out.push(u);
  return out;
}
function imgTag(b,alt){
  const l=coverList(b);if(!l.length)return "";
  return `<img src="${esc(l[0])}" data-alts="${esc(JSON.stringify(l.slice(1)))}" alt="${esc(alt)}" loading="lazy" referrerpolicy="no-referrer">`;
}
function nextCover(img){
  let alts=[];try{alts=JSON.parse(img.dataset.alts||"[]")}catch(e){}
  if(alts.length){img.dataset.alts=JSON.stringify(alts.slice(1));img.src=alts[0]}
  else img.parentElement.textContent=img.dataset.title||img.alt.replace(/^Cover of /,"");
}
// Amazon answers a missing cover with a 1x1 image instead of an error
document.addEventListener("load",e=>{const i=e.target;if(i.tagName==="IMG"&&i.dataset.alts!==undefined&&i.naturalWidth<10)nextCover(i)},true);
document.addEventListener("error",e=>{const i=e.target;if(i.tagName==="IMG"&&i.dataset.alts!==undefined)nextCover(i)},true);
async function lookup(b){
  const k=keyOf(b);if(b.isbn||(coverCache[k]&&coverCache[k].cover))return;
  const out={};let ok=false;
  try{
    const r=await fetch(OL+"title="+encodeURIComponent(b.title)+"&author="+encodeURIComponent(String(b.author).split(",")[0]));
    if(r.ok){const v=((await r.json()).docs||[])[0];ok=true;
      if(v){if(v.cover_i)out.cover=olCover(v.cover_i);if(v.publisher&&v.publisher[0])out.publisher=v.publisher[0];out.isbn=(v.isbn||[]).find(x=>/^978/.test(x))||""}}
  }catch(e){}
  if(ok)coverCache[k]=out; // a network error is not cached, so the next visit tries again
}

// ---------- start ----------
async function start(){
  renderPrefs();
  loadShows();loadExhibits();
  if(view!=="books"){setView(view)}
  if(!prefs.topics.length)$("prefs").open=true;
  // a saved "from year X" search does not need books.json, so start it first
  if(prefs.since&&prefs.since<=thisYear){since=prefs.since;$("since").value=String(since);sinceHint();runExplore()}
  else msg(`<div class="ptxt"><span id="ptxt">Loading this week's books…</span></div><div class="prog" role="progressbar" aria-label="Loading books" aria-valuemin="0" aria-valuemax="100"><i id="pbar"></i></div>`);
  // while a "from year X" search runs, the progress bar and message belong to it
  const bar=p=>{const b=$("pbar");if(b&&!since){b.style.width=p+"%";b.parentElement.setAttribute("aria-valuenow",Math.round(p))}};
  bar(10);
  try{
    const r=await fetch("books.json",{cache:"no-cache"});
    if(!r.ok)throw new Error(r.status);
    feed=await r.json();if(!Array.isArray(feed.items))feed.items=[];
  }catch(e){if(view==="books"&&!since)msg("Couldn't load this week's books. Check the internet connection and reopen the app.",true);renderBoard();return}
  bar(30);renderBoard();
  const todo=feed.items.filter(b=>!coverCache[keyOf(b)]);
  let done=0;const p=$("ptxt");if(p&&todo.length&&!since)p.textContent="Fetching covers…";
  // a few at a time, so Open Library isn't flooded
  for(let i=0;i<todo.length;i+=4){
    await Promise.all(todo.slice(i,i+4).map(b=>lookup(b).then(()=>{done++;bar(30+70*done/todo.length)})));
  }
  // forget covers of books no longer on the board
  const live=new Set(feed.items.map(keyOf));for(const k in coverCache)if(!live.has(k))delete coverCache[k];
  save();bar(100);if(!since)msg("");renderBoard();
}
start();
}
