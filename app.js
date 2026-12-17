// Culture board: shows books.json (written weekly by a Claude job) filtered by the interests ticked here.
// Covers and missing publishers come from Google Books, then Open Library. No API keys.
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
const LS="culture-board-v2";
let prefs={topics:[],custom:[],langs:["en","he"],saved:{}};
let coverCache={};
try{const v=JSON.parse(localStorage.getItem(LS)||"null");if(v){prefs=Object.assign(prefs,v.prefs);coverCache=v.covers||{}}}catch(e){}
const save=()=>{try{localStorage.setItem(LS,JSON.stringify({prefs,covers:coverCache}))}catch(e){}};
let feed={updated:"",items:[]},filter="All",lang="all";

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

// ---------- "published from year X on": live search in Google Books (keyless) ----------
const SUBJECT={"Literary fiction":"fiction literary","Thrillers & crime":"fiction thrillers","Science fiction":"fiction science fiction","Fantasy":"fiction fantasy","Historical fiction":"fiction historical","Romance":"fiction romance","Biography & memoir":"biography autobiography","History":"history","Science":"science","Psychology":"psychology","Philosophy":"philosophy","Politics & society":"political science","Business":"business economics","Art & design":"art","Poetry":"poetry","Food & cooking":"cooking","Travel":"travel","Israeli literature":"fiction israel","Young adult":"young adult fiction"};
let since=0,explore={key:"",items:[]},exploreRun=0;
const thisYear=new Date().getFullYear();
$("since").innerHTML=`<option value="0">New this season (weekly list with reviews)</option>`+Array.from({length:27},(_,i)=>thisYear-i).map(y=>`<option value="${y}">From ${y} on</option>`).join("");
function sinceHint(){$("sinceHint").textContent=since?"Searched live in Google Books. Reviews show Google Books reader ratings where they exist.":""}
$("since").onchange=()=>{since=+$("since").value;prefs.since=since;save();sinceHint();since?runExplore():(msg(""),renderBoard())};
const strip=h=>new DOMParser().parseFromString(String(h||""),"text/html").body.textContent||"";
const clip=(t,n)=>t.length>n?t.slice(0,t.lastIndexOf(" ",n)>n*0.6?t.lastIndexOf(" ",n):n)+"…":t;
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
      const subj=SUBJECT[topic]||topic;
      const u="https://www.googleapis.com/books/v1/volumes?printType=books&orderBy=relevance&maxResults=40&langRestrict="+l+"&q="+encodeURIComponent(subj.split(" ").map(w=>"subject:"+w).join(" "));
      const r=await fetch(u);if(!r.ok)return;
      const d=await r.json();
      const picks=(d.items||[]).map(x=>x.volumeInfo||{}).filter(v=>v.title&&parseInt(v.publishedDate)>=since&&(v.description||v.imageLinks))
        .sort((a,b)=>(b.ratingsCount||0)-(a.ratingsCount||0)||String(b.publishedDate).localeCompare(String(a.publishedDate))).slice(0,6);
      for(const v of picks){
        const b={kind:"book",title:v.subtitle&&v.title.length<30?v.title+": "+v.subtitle:v.title,author:(v.authors||["Unknown"]).join(", "),publisher:v.publisher||"",
          isbn:((v.industryIdentifiers||[]).find(x=>x.type==="ISBN_13")||{}).identifier||"",published:String(v.publishedDate||""),lang:l,interest:topic,
          about:clip(strip(v.description),280),url:String(v.infoLink||"").replace(/^http:/,"https:"),
          cover:String((v.imageLinks&&(v.imageLinks.thumbnail||v.imageLinks.smallThumbnail))||"").replace(/^http:/,"https:").replace("&edge=curl",""),
          rec:v.averageRating?{text:`${v.averageRating} out of 5 from ${v.ratingsCount||1} reader rating${(v.ratingsCount||1)>1?"s":""}`,by:"Google Books readers",url:String(v.infoLink||"").replace(/^http:/,"https:")}:null};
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
  const list=Object.values(prefs.saved||{});
  $("rope").hidden=!list.length;if(!list.length)return;
  const box=$("ropeIn"),n=list.length,step=118;
  box.style.minWidth=Math.max(n*step+60,0)+"px";
  const W=Math.max(box.clientWidth,n*step+60),sag=Math.min(46,10+n*4);
  const xs=list.map((_,i)=>(i+0.5)*W/n),yAt=x=>14+sag*4*(x/W)*(1-x/W);
  box.innerHTML=`<svg viewBox="0 0 ${W} 236" preserveAspectRatio="none" aria-hidden="true"><path d="M0 14 Q ${W/2} ${14+sag*2} ${W} 14"/></svg>`+
   list.map((b,i)=>{const k=keyOf(b),c=coverCache[k]||{},cover=safeUrl(c.cover||b.cover),r=(hash(k)%9)-4;
     return `<button class="peg${k===lastSaved?" new":""}" data-peg="${esc(k)}" style="left:${xs[i]}px;top:${yAt(xs[i])-6}px;--r:${r}deg;transform:rotate(${r}deg)" title="${esc(b.title)}"><span class="pin"></span><span class="bk"><span class="cv" style="background:${COLORS[hash(k)%COLORS.length]}" dir="auto">${cover?`<img src="${esc(cover)}" alt="${esc(b.title)}" referrerpolicy="no-referrer">`:esc(b.title)}</span><span class="tt" dir="auto">${esc(b.title)}</span></span></button>`}).join("")+
   `<h2>Want to read</h2>`;
  lastSaved=null;
}
$("ropeIn").addEventListener("error",e=>{const img=e.target;if(img.tagName==="IMG")img.parentElement.textContent=img.alt},true);
$("ropeIn").addEventListener("click",e=>{
  const p=e.target.closest("[data-peg]");if(!p)return;
  filter="Saved";lang="all";renderBoard();
  const card=document.querySelector(`[data-save="${CSS.escape(p.dataset.peg)}"]`)?.closest(".card");
  if(card){card.scrollIntoView({behavior:"smooth",block:"center"});card.classList.add("flash");setTimeout(()=>card.classList.remove("flash"),1600)}
});
let ropeW=0;const ropeRO=new ResizeObserver(()=>{const w=$("rope").clientWidth;if(w&&w!==ropeW){ropeW=w;renderRope()}});ropeRO.observe($("rope"));

function cardHtml(b){
  const k=keyOf(b),isSaved=!!prefs.saved[k],col=COLORS[hash(k)%COLORS.length],c=coverCache[k]||{};
  const cover=safeUrl(c.cover||b.cover),publisher=b.publisher||c.publisher||"";
  const rec=b.rec&&b.rec.text?b.rec:null,recUrl=rec&&safeUrl(rec.url),url=safeUrl(b.url);
  return `<article class="card">
  <div class="head">
    <div class="cov" style="background:${col}" dir="auto">${cover?`<img src="${esc(cover)}" alt="Cover of ${esc(b.title)}" loading="lazy" referrerpolicy="no-referrer">`:esc(b.title)}</div>
    <div>
      <h3 dir="auto">${esc(b.title)}</h3>
      <div class="au" dir="auto">${esc(b.author)}</div>
      <div class="meta"><span class="tag">${esc(b.interest)}</span>${publisher?`<span dir="auto">${esc(publisher)}</span>`:""}<span>${esc(b.published)}</span><span>${b.lang==="he"?"Hebrew":"English"}</span></div>
    </div>
  </div>
  <p class="about" dir="auto">${esc(b.about)}</p>
  ${rec?`<blockquote class="rec" dir="auto"><q>${esc(rec.text)}</q><span class="by">${recUrl?`<a href="${esc(recUrl)}" target="_blank" rel="noopener">${esc(rec.by)}</a>`:esc(rec.by)}</span></blockquote>`:`<p class="why"><b>Review:</b> NA</p>`}
  <div class="acts">
    <button data-save="${esc(k)}" class="${isSaved?"on":""}" aria-pressed="${isSaved}">${isSaved?"Saved":"Want to read"}</button>
    ${url?`<a href="${esc(url)}" target="_blank" rel="noopener">Book page</a>`:""}
  </div></article>`;
}
// a cover that fails to load falls back to the coloured title card
$("grid").addEventListener("error",e=>{const img=e.target;if(img.tagName!=="IMG")return;img.parentElement.textContent=img.alt.replace(/^Cover of /,"")},true);
$("filters").addEventListener("click",e=>{const g=e.target.closest("[data-lang]");if(g){lang=g.dataset.lang;renderBoard();return}const b=e.target.closest("[data-f]");if(!b)return;filter=b.dataset.f;renderBoard()});
$("grid").addEventListener("click",e=>{
  const b=e.target.closest("[data-save]");if(!b)return;const k=b.dataset.save,s=prefs.saved;
  if(s[k])delete s[k];else{const it=(since?explore.items:feed.items).find(x=>keyOf(x)===k);if(it){s[k]=Object.assign({},it,coverCache[k]||{});lastSaved=k}}
  save();renderBoard();
});

// ---------- covers + publisher: Google Books, then Open Library ----------
async function lookup(b){
  const k=keyOf(b);if(coverCache[k])return;
  const out={};
  try{
    const q=b.isbn?`isbn:${b.isbn}`:`intitle:"${b.title}" inauthor:"${String(b.author).split(",")[0]}"`;
    const r=await fetch("https://www.googleapis.com/books/v1/volumes?maxResults=1&q="+encodeURIComponent(q));
    if(r.ok){const d=await r.json(),v=d.items&&d.items[0]&&d.items[0].volumeInfo;
      if(v){const img=v.imageLinks&&(v.imageLinks.thumbnail||v.imageLinks.smallThumbnail);
        if(img)out.cover=img.replace(/^http:/,"https:").replace("&edge=curl","");
        if(v.publisher)out.publisher=v.publisher;}}
  }catch(e){}
  if(!out.cover&&b.isbn)out.cover=`https://covers.openlibrary.org/b/isbn/${encodeURIComponent(b.isbn)}-M.jpg?default=false`;
  if(!out.cover&&safeUrl(b.cover))out.cover=b.cover;
  coverCache[k]=out;
}

// ---------- start ----------
async function start(){
  renderPrefs();
  if(!prefs.topics.length)$("prefs").open=true;
  msg(`<div class="ptxt"><span id="ptxt">Loading this week's books…</span></div><div class="prog" role="progressbar" aria-label="Loading books" aria-valuemin="0" aria-valuemax="100"><i id="pbar"></i></div>`);
  const bar=p=>{const b=$("pbar");if(b){b.style.width=p+"%";b.parentElement.setAttribute("aria-valuenow",Math.round(p))}};
  bar(10);
  try{
    const r=await fetch("books.json",{cache:"no-cache"});
    if(!r.ok)throw new Error(r.status);
    feed=await r.json();if(!Array.isArray(feed.items))feed.items=[];
  }catch(e){msg("Couldn't load this week's books. Check the internet connection and reopen the app.",true);renderBoard();return}
  bar(30);renderBoard();
  const todo=feed.items.filter(b=>!coverCache[keyOf(b)]);
  let done=0;const p=$("ptxt");if(p&&todo.length)p.textContent="Fetching covers…";
  // a few at a time, so Google Books isn't flooded
  for(let i=0;i<todo.length;i+=4){
    await Promise.all(todo.slice(i,i+4).map(b=>lookup(b).then(()=>{done++;bar(30+70*done/todo.length)})));
  }
  // forget covers of books no longer on the board
  const live=new Set(feed.items.map(keyOf));for(const k in coverCache)if(!live.has(k))delete coverCache[k];
  save();bar(100);msg("");renderBoard();
  if(prefs.since&&prefs.since<=thisYear){since=prefs.since;$("since").value=String(since);sinceHint();runExplore()}
}
start();
}
