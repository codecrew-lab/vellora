/* VELLORA — reading badges. Private and device-local: nothing leaves this browser.
   It only listens to the reader (page label, theme, focus, music, ribbon, diary) and never changes reading,
   pagination or the opening animation. A streak day counts after 10 minutes of real reading (the device's own clock). */
(()=>{"use strict";
if(window.VelloraBadges)return;
const KEY="vellora.badges.v1",DIARY="vellora.readingDiary.v1",STREAK_SEC=600;
const doc=document,root=doc.documentElement,$=s=>doc.querySelector(s);
/* ---------- the reader's own device clock ---------- */
const parts=d=>{const o={};new Intl.DateTimeFormat("en-GB",{year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(d).forEach(p=>o[p.type]=p.value);return o};
const today=()=>{const p=parts(new Date());return p.year+"-"+p.month+"-"+p.day};
const clock=()=>{const p=parts(new Date());return{h:+p.hour,m:+p.minute}};
const dayShift=(key,n)=>{const d=new Date(key+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const niceDate=ts=>new Intl.DateTimeFormat(undefined,{day:"numeric",month:"short",year:"numeric"}).format(new Date(ts));
/* ---------- storage ---------- */
const fresh=()=>({v:1,unlocked:{},pages:0,focusPages:0,musicPages:0,opened:0,themeChanges:0,themes:[],days:{},flags:{}});
/* saved data is checked field by field, so damaged or old data can never break the page */
const num=v=>Number.isFinite(+v)&&+v>0?Math.floor(+v):0,obj=v=>v&&typeof v==="object"&&!Array.isArray(v)?v:{};
const clean=raw=>{const r=obj(raw),o=fresh();["pages","focusPages","musicPages","opened","themeChanges"].forEach(k=>o[k]=num(r[k]));
 Object.entries(obj(r.unlocked)).forEach(([k,v])=>{if(num(v))o.unlocked[k]=num(v)});
 o.themes=Array.isArray(r.themes)?[...new Set(r.themes.filter(t=>typeof t==="string"))].slice(0,5):[];
 Object.entries(obj(r.days)).forEach(([k,v])=>{if(/^\d{4}-\d{2}-\d{2}$/.test(k)&&num(v))o.days[k]=Math.min(num(v),86400)});
 Object.entries(obj(r.flags)).forEach(([k,v])=>{if(v)o.flags[k]=1});return o};
const load=txt=>{try{return clean(JSON.parse(txt||"{}"))}catch(e){return fresh()}};
let S;try{S=load(localStorage.getItem(KEY))}catch(e){S=fresh()}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
const diary=()=>{try{const v=JSON.parse(localStorage.getItem(DIARY)||"[]");return Array.isArray(v)?v:[]}catch(e){return[]}};
const finished=()=>diary().length;
const streak=()=>{let k=today(),n=0;if((S.days[k]||0)<STREAK_SEC)k=dayShift(k,-1);while((S.days[k]||0)>=STREAK_SEC){n++;k=dayShift(k,-1)}return n};
const best=()=>{const ks=Object.keys(S.days).filter(k=>S.days[k]>=STREAK_SEC).sort();let b=0,run=0,prev=null;ks.forEach(k=>{run=prev&&dayShift(prev,1)===k?run+1:1;b=Math.max(b,run);prev=k});return b};
const streakBest=()=>Math.max(streak(),best());
const todayMin=()=>Math.floor((S.days[today()]||0)/60);
/* ---------- the badges: easy → legendary, plus secrets ---------- */
const TIERS={bronze:["Bronze","Easy"],silver:["Silver","Medium"],gold:["Gold","Hard"],legend:["Legendary","Very hard"],secret:["Secret","Find them"]};
const B=[
 {id:"first-steps",t:"bronze",i:"📖",n:"First Steps",d:"Open your first book.",p:()=>[S.opened,1]},
 {id:"page-flipper",u:"pages",t:"bronze",i:"📄",n:"Page Flipper",d:"Turn 10 pages.",p:()=>[S.pages,10]},
 {id:"dress-up",t:"bronze",i:"🎨",n:"Dress Up",d:"Change the reading theme.",p:()=>[S.themeChanges,1]},
 {id:"ten-minutes",t:"bronze",i:"⏱️",n:"Ten-Minute Reader",d:"Read for 10 minutes in one day.",p:()=>[S.flags.tenMin||Object.values(S.days).some(v=>v>=STREAK_SEC)?10:Math.min(todayMin(),10),10]},
 {id:"the-end",t:"silver",i:"🏁",n:"The End",d:"Finish a whole story.",p:()=>[finished(),1]},
 {id:"streak-3",u:"streak days",t:"silver",i:"🔥",n:"On Fire",d:"3-day streak (10 min a day).",p:()=>[streakBest(),3]},
 {id:"night-owl",t:"silver",i:"🦉",n:"Night Owl",d:"Read after 9 PM.",p:()=>[S.flags.night?1:0,1]},
 {id:"early-bird",t:"silver",i:"🌅",n:"Early Bird",d:"Read between 5 and 7 AM.",p:()=>[S.flags.early?1:0,1]},
 {id:"century",u:"pages",t:"silver",i:"💯",n:"Century",d:"Turn 100 pages.",p:()=>[S.pages,100]},
 {id:"bookworm",u:"stories",t:"gold",i:"🐛",n:"Bookworm",d:"Finish 5 stories.",p:()=>[finished(),5]},
 {id:"streak-7",u:"streak days",t:"gold",i:"⚡",n:"Unstoppable",d:"7-day streak (10 min a day).",p:()=>[streakBest(),7]},
 {id:"marathon",u:"pages",t:"gold",i:"🏃",n:"Page Marathon",d:"Turn 500 pages.",p:()=>[S.pages,500]},
 {id:"style-master",u:"themes",t:"gold",i:"👑",n:"Style Master",d:"Try all 5 reading themes.",p:()=>[S.themes.length,5]},
 {id:"deep-focus",u:"Focus-mode pages",t:"gold",i:"🎯",n:"Deep Focus",d:"Turn 50 pages in Focus mode on a phone.",p:()=>[S.focusPages,50]},
 {id:"library-legend",u:"stories",t:"legend",i:"🏛️",n:"Library Legend",d:"Finish 15 stories.",p:()=>[finished(),15]},
 {id:"streak-30",u:"streak days",t:"legend",i:"☄️",n:"The Comet",d:"30-day streak (10 min a day).",p:()=>[streakBest(),30]},
 {id:"completionist",t:"legend",i:"🌟",n:"Completionist",d:"Earn every badge that isn't secret.",p:()=>{const all=B.filter(b=>b.t!=="secret"&&b.id!=="completionist");return[all.filter(b=>S.unlocked[b.id]).length,all.length]}},
 {id:"make-a-wish",t:"secret",i:"✨",n:"Make a Wish",d:"Turned a page at 11:11.",r:"When the clock shows the same numbers twice…",p:()=>[S.flags.wish?1:0,1]},
 {id:"soundtrack",t:"secret",i:"🎵",n:"Soundtrack Reader",d:"Turned 20 pages with VELLORA music playing.",r:"Some readers hum along while the pages turn…",p:()=>[S.musicPages,20]},
 {id:"moonlight",t:"secret",i:"🌙",n:"Moonlight Reader",d:"Read in Dark Mode or Midnight after 9 PM.",r:"Some stories glow brightest in the dark…",p:()=>[S.flags.moon?1:0,1]},
 {id:"ribbon",t:"secret",i:"🎀",n:"Keeper of Places",d:"Placed the silk ribbon on a page.",r:"A ribbon remembers where you stopped…",p:()=>[S.flags.ribbon?1:0,1]},
 {id:"quote",t:"secret",i:"✍️",n:"Quote Collector",d:"Opened the Quote card.",r:"Some lines deserve to be kept forever…",p:()=>[S.flags.quote?1:0,1]},
 {id:"offline",t:"secret",i:"✈️",n:"Sky Reader",d:"Turned a page with no internet.",r:"Stories don't need the sky to be connected…",p:()=>[S.flags.offline?1:0,1]},
 {id:"dear-diary",t:"secret",i:"💌",n:"Dear Diary",d:"Saved a reading memory with stars.",r:"Leave a few stars for a story you loved…",p:()=>[diary().some(e=>Number(e.rating)>=1)?1:0,1]},
];
const LEVELS=[[0,"Curious Reader"],[3,"Story Explorer"],[7,"Book Adventurer"],[12,"Master Storyteller"],[18,"Legendary Reader"]];
const count=()=>B.filter(b=>S.unlocked[b.id]).length;
const level=()=>{const c=count();let L=LEVELS[0];LEVELS.forEach(l=>{if(c>=l[0])L=l});const nx=LEVELS.find(l=>l[0]>c);return{name:L[1],next:nx}};
/* today's mystery: one locked secret shows its clue, changing every day */
const mystery=()=>{const locked=B.filter(b=>b.t==="secret"&&!S.unlocked[b.id]);if(!locked.length)return null;let h=0;for(const c of today())h=(h*31+c.charCodeAt(0))>>>0;return locked[h%locked.length]};
/* ---------- styles ---------- */
const css=`
.vbg-toasts{position:fixed;left:50%;top:max(14px,env(safe-area-inset-top));transform:translateX(-50%);z-index:2147483000;display:grid;gap:10px;width:min(420px,calc(100vw - 24px));pointer-events:none}
.vbg-toast{pointer-events:auto;display:flex;align-items:center;gap:14px;padding:12px 14px;border-radius:18px;background:linear-gradient(135deg,#1d150e,#2a1f14);color:#f6ead0;border:1px solid var(--vbg-c,#d9b06a);box-shadow:0 18px 40px rgba(0,0,0,.4),0 0 0 4px rgba(217,176,106,.08);font:500 14px/1.35 "DM Sans",system-ui,sans-serif;animation:vbgIn .55s cubic-bezier(.2,1.4,.4,1) both;overflow:hidden;position:relative}
.vbg-toast.out{animation:vbgOut .4s ease forwards}
.vbg-toast::after{content:"";position:absolute;inset:0;background:linear-gradient(105deg,transparent 35%,rgba(255,244,214,.28) 50%,transparent 65%);transform:translateX(-100%);animation:vbgShine 1.6s .4s ease}
.vbg-medal{flex:0 0 52px;height:52px;border-radius:50%;display:grid;place-items:center;font-size:26px;background:radial-gradient(circle at 35% 30%,#fff6dd,var(--vbg-c,#d9b06a) 60%,#5c4320);box-shadow:inset 0 -3px 6px rgba(0,0,0,.25),0 0 18px var(--vbg-c,#d9b06a)}
.vbg-toast small{display:block;letter-spacing:.14em;font-size:10.5px;color:var(--vbg-c,#d9b06a);font-weight:700}
.vbg-toast b{display:block;font:700 17px/1.2 "Cormorant Garamond",Georgia,serif;letter-spacing:.01em}
.vbg-toast button{margin-left:auto;flex:none;border:1px solid rgba(217,176,106,.6);background:transparent;color:#f3d9a0;border-radius:999px;padding:7px 12px;font:700 12px "DM Sans",system-ui,sans-serif;cursor:pointer}
@keyframes vbgIn{from{opacity:0;transform:translateY(-24px) scale(.9)}to{opacity:1;transform:none}}
@keyframes vbgOut{to{opacity:0;transform:translateY(-16px) scale(.96)}}
@keyframes vbgShine{to{transform:translateX(100%)}}
.vbg-confetti{position:fixed;inset:0;pointer-events:none;z-index:2147482999;overflow:hidden}
.vbg-confetti i{position:absolute;top:-12px;width:8px;height:14px;border-radius:2px;animation:vbgFall linear forwards}
@keyframes vbgFall{to{transform:translateY(110vh) rotate(720deg);opacity:.2}}
.vbg-legend{position:fixed;inset:0;z-index:2147483001;display:grid;place-items:center;background:radial-gradient(circle at 50% 45%,rgba(60,42,16,.94),rgba(8,6,4,.97));color:#f6ead0;text-align:center;animation:vbgFade .5s ease both;cursor:pointer}
.vbg-legend .vbg-big{font-size:96px;filter:drop-shadow(0 0 30px #e9c27a);animation:vbgPop 1s cubic-bezier(.2,1.5,.4,1) both}
.vbg-legend small{display:block;letter-spacing:.3em;color:#e9c27a;font:700 13px "DM Sans",system-ui,sans-serif;margin-top:18px}
.vbg-legend h2{font:700 44px/1.1 "Cormorant Garamond",Georgia,serif;margin:10px 20px 8px}
.vbg-legend p{margin:0 24px;opacity:.85;font:16px "DM Sans",system-ui,sans-serif}
@keyframes vbgFade{from{opacity:0}}@keyframes vbgPop{from{transform:scale(.2) rotate(-30deg);opacity:0}}
.vbg-open{display:flex;align-items:center;gap:10px;margin:8px 0 6px;padding:9px 14px 9px 10px;border-radius:16px;border:1px solid rgba(217,176,106,.6);background:linear-gradient(135deg,rgba(243,217,160,.12),rgba(201,156,85,.04));color:inherit;font:600 14px "DM Sans",system-ui,sans-serif;cursor:pointer;max-width:440px;width:100%;text-align:left}
.vbg-open .vbg-mini{font-size:22px}.vbg-open em{font-style:normal;margin-left:auto;font-size:12px;opacity:.8;white-space:nowrap}
.vbg-open:hover{border-color:#e9c27a}
.vbg-shelf{position:fixed;inset:0;z-index:2147482990;display:flex;align-items:flex-end;justify-content:center;background:rgba(6,4,2,.62);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);animation:vbgFade .25s ease both}
@media(min-width:700px){.vbg-shelf{align-items:center}}
.vbg-panel{width:min(760px,100vw);max-height:min(92vh,900px);overflow:auto;overscroll-behavior:contain;background:linear-gradient(180deg,#1b140d,#120d09);color:#f3e8d2;border:1px solid rgba(217,176,106,.45);border-radius:26px 26px 0 0;box-shadow:0 -10px 60px rgba(0,0,0,.5);font:15px/1.45 "DM Sans",system-ui,sans-serif;animation:vbgUp .4s cubic-bezier(.2,1,.3,1) both}
@media(min-width:700px){.vbg-panel{border-radius:26px}}
@keyframes vbgUp{from{transform:translateY(40px);opacity:0}}
.vbg-head{position:sticky;top:0;z-index:2;padding:20px 22px 16px;background:#1b140d;border-bottom:1px solid rgba(217,176,106,.18);box-shadow:0 10px 24px rgba(0,0,0,.35);display:grid;gap:12px}
.vbg-top{display:flex;align-items:center;gap:12px}
.vbg-top h2{margin:0;font:700 28px/1.1 "Cormorant Garamond",Georgia,serif;color:#f6e1b0}
.vbg-top small{display:block;letter-spacing:.18em;font-size:11px;color:#d9b06a;font-weight:700}
.vbg-x{margin-left:auto;width:40px;height:40px;border-radius:50%;border:1px solid rgba(217,176,106,.5);background:transparent;color:#f3d9a0;font-size:22px;cursor:pointer}
.vbg-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}
.vbg-stat{padding:10px 12px;border-radius:16px;background:rgba(243,217,160,.07);border:1px solid rgba(217,176,106,.22)}
.vbg-stat b{display:block;font:700 22px/1.1 "Cormorant Garamond",Georgia,serif;color:#f6e1b0}
.vbg-stat span{font-size:12px;opacity:.8}
.vbg-bar{height:7px;border-radius:9px;background:rgba(255,255,255,.08);overflow:hidden;margin-top:6px}.vbg-bar i{display:block;height:100%;border-radius:9px;background:linear-gradient(90deg,#c99c55,#f3d9a0)}
.vbg-mystery{display:flex;gap:12px;align-items:center;padding:12px 14px;border-radius:16px;border:1px dashed rgba(217,176,106,.6);background:rgba(217,176,106,.06)}
.vbg-mystery span{font-size:26px;animation:vbgWiggle 2.4s ease-in-out infinite}
@keyframes vbgWiggle{0%,100%{transform:rotate(0)}20%{transform:rotate(-12deg)}40%{transform:rotate(10deg)}}
.vbg-mystery small{display:block;letter-spacing:.16em;font-size:10.5px;color:#d9b06a;font-weight:700}
.vbg-body{padding:4px 22px 26px}
.vbg-tier{margin:18px 0 10px;display:flex;align-items:baseline;gap:10px}
.vbg-tier h3{margin:0;font:700 20px "Cormorant Garamond",Georgia,serif;color:var(--vbg-c)}
.vbg-tier span{font-size:12px;opacity:.7}
.vbg-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.vbg-card{position:relative;padding:14px 12px 12px;border-radius:18px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.08);text-align:center;transition:transform .2s}
.vbg-card.on{background:linear-gradient(160deg,rgba(243,217,160,.14),rgba(255,255,255,.03));border-color:var(--vbg-c)}
.vbg-card .vbg-medal{margin:0 auto 8px;width:56px;height:56px}
.vbg-card:not(.on) .vbg-medal{background:radial-gradient(circle at 35% 30%,#4a4036,#2a231d);box-shadow:inset 0 -3px 6px rgba(0,0,0,.4);filter:grayscale(1);opacity:.55}
.vbg-card:not(.on).secret .vbg-medal{filter:none;opacity:1;background:radial-gradient(circle at 35% 30%,#5a4a66,#231a2c);font-size:24px}
.vbg-card b{display:block;font:700 15.5px/1.2 "Cormorant Garamond",Georgia,serif;color:#f6ead0}
.vbg-card p{margin:4px 0 0;font-size:12px;opacity:.78;line-height:1.35}
.vbg-card .vbg-when{display:block;margin-top:6px;font-size:11px;color:var(--vbg-c);font-weight:700}
.vbg-card .vbg-bar{height:5px;margin-top:8px}
.vbg-card.today{border-color:#b99ad6;box-shadow:0 0 0 2px rgba(185,154,214,.25)}
.vbg-note{margin:18px 0 0;font-size:12px;opacity:.65;text-align:center}
html.vbg-lock,html.vbg-lock body{overflow:hidden!important}
.vbg-panel:focus{outline:none}.vbg-x:focus-visible,.vbg-toast button:focus-visible,.vbg-open:focus-visible{outline:2px solid #f3d9a0;outline-offset:2px}
@media(max-width:380px){.vbg-stats{grid-template-columns:1fr 1fr}.vbg-stats .vbg-stat:last-child{grid-column:1/-1}.vbg-grid{grid-template-columns:1fr 1fr}}
@media(prefers-reduced-motion:reduce){.vbg-toast,.vbg-legend,.vbg-legend .vbg-big,.vbg-panel,.vbg-shelf,.vbg-mystery span{animation:none!important}.vbg-toast::after{display:none}}
`;
const COLOR={bronze:"#d49a62",silver:"#cfd6de",gold:"#e9c27a",legend:"#ffcf6e",secret:"#b99ad6"};
const style=()=>{if($("#vbgStyle"))return;const s=doc.createElement("style");s.id="vbgStyle";s.textContent=css;doc.head.appendChild(s)};
const esc=v=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
/* ---------- celebrations ---------- */
let host,queue=[],busy=false;const shown=[];/* names of recent celebrations, for checks */
function confetti(n){const c=doc.createElement("div");c.className="vbg-confetti";const cols=["#f3d9a0","#e9c27a","#c99c55","#fff4d8","#b99ad6","#8fb57a"];for(let i=0;i<n;i++){const p=doc.createElement("i");p.style.left=Math.random()*100+"%";p.style.background=cols[i%cols.length];p.style.animationDuration=(1.8+Math.random()*1.6)+"s";p.style.animationDelay=Math.random()*.5+"s";c.appendChild(p)}doc.body.appendChild(c);setTimeout(()=>c.remove(),4200)}
function next(){
 if(busy||!queue.length)return;
 /* a burst of many badges at once (e.g. a returning reader) becomes one celebration */
 if(queue.length>3&&!queue.some(q=>q.t==="legend")){const n=queue.length,best=["gold","silver","secret","bronze"].find(t=>queue.some(q=>q.t===t));queue=[{t:best==="secret"?"gold":best,i:"🎉",n:"You unlocked "+n+" badges!",d:"Open your badge shelf to see them all.",burst:1}]}
 busy=true;const b=queue.shift();shown.push(b.n);if(shown.length>20)shown.shift();style();const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
 if(b.t==="legend"){const o=doc.createElement("div");o.className="vbg-legend";o.setAttribute("role","alert");o.innerHTML='<div><div class="vbg-big">'+b.i+'</div><small>LEGENDARY BADGE UNLOCKED</small><h2>'+esc(b.n)+'</h2><p>'+esc(b.d)+'</p><p style="margin-top:18px;font-size:13px;opacity:.6">Tap anywhere to continue</p></div>';doc.body.appendChild(o);if(!reduce)confetti(120);const done=()=>{o.remove();busy=false;next()};o.addEventListener("click",done);setTimeout(()=>{if(o.isConnected)done()},6500);return}
 if(!host){host=doc.createElement("div");host.className="vbg-toasts";host.setAttribute("aria-live","polite");doc.body.appendChild(host)}
 const t=doc.createElement("div");t.className="vbg-toast";t.style.setProperty("--vbg-c",COLOR[b.t]);t.setAttribute("role","status");
 t.innerHTML='<span class="vbg-medal">'+b.i+'</span><span><small>'+(b.burst?"WELCOME BACK, READER":b.t==="secret"?"SECRET BADGE FOUND":TIERS[b.t][0].toUpperCase()+" BADGE UNLOCKED")+'</small><b>'+esc(b.n)+'</b>'+esc(b.d)+'</span><button type="button">See all</button>';
 t.querySelector("button").addEventListener("click",()=>{t.remove();openShelf()});host.appendChild(t);
 if(!reduce&&(b.t==="gold"||b.t==="secret"))confetti(b.t==="gold"?70:40);
 setTimeout(()=>{t.classList.add("out");setTimeout(()=>{t.remove();busy=false;next()},400)},b.t==="bronze"?3200:4400);
}
/* ---------- checking ---------- */
let ready=false;/* set in start(): badges earned before the first visit also celebrate */
function check(){
 let changed=false;
 if((S.days[today()]||0)>=STREAK_SEC&&!S.flags.tenMin){S.flags.tenMin=1;changed=true}
 for(let round=0;round<2;round++)B.forEach(b=>{if(S.unlocked[b.id])return;const[v,max]=b.p();if(v>=max){S.unlocked[b.id]=Date.now();changed=true;if(ready)queue.push(b)}});
 if(changed){save();refreshButton();if(shelf)renderShelf();announce()}
 next();
}
/* ---------- the shelf ---------- */
let shelf=null,lastFocus=null,seenAt=0;/* badges earned since the shelf was last opened are marked as new */
function renderShelf(){
 const c=count(),L=level(),m=mystery(),tm=todayMin(),sk=streak();
 const tiers=["bronze","silver","gold","legend","secret"];
 const card=b=>{const on=!!S.unlocked[b.id],[v,max]=b.p(),sec=b.t==="secret",isToday=m&&m.id===b.id;
  const name=sec&&!on?"???":b.n,desc=sec&&!on?(isToday?"Clue: "+b.r:"Clue hidden. A new clue appears each day."):b.d;
  const bar=!on&&max>1?'<div class="vbg-bar"><i style="width:'+Math.min(100,Math.round(v/max*100))+'%"></i></div><p>'+Math.min(v,max)+" / "+max+"</p>":"";
  return '<div class="vbg-card'+(on?" on":"")+(on&&S.unlocked[b.id]>seenAt?" vbg-new":"")+(sec?" secret":"")+(isToday&&!on?" today":"")+'" style="--vbg-c:'+COLOR[b.t]+'"><span class="vbg-medal">'+(on?b.i:sec?"❔":"🔒")+'</span><b>'+esc(name)+'</b><p>'+esc(desc)+'</p>'+bar+(on?'<span class="vbg-when">Earned '+niceDate(S.unlocked[b.id])+'</span>':"")+'</div>'};
 shelf.querySelector(".vbg-panel").innerHTML=
  '<div class="vbg-head"><div class="vbg-top"><div><small>YOUR BADGE SHELF</small><h2>'+esc(L.name)+'</h2></div><button type="button" class="vbg-x" aria-label="Close badges">×</button></div>'+
  '<div class="vbg-stats"><div class="vbg-stat"><b>'+c+' / '+B.length+'</b><span>badges</span><div class="vbg-bar"><i style="width:'+Math.round(c/B.length*100)+'%"></i></div></div>'+
  '<div class="vbg-stat"><b>🔥 '+sk+' day'+(sk===1?"":"s")+'</b><span>streak · best '+streakBest()+'</span></div>'+
  '<div class="vbg-stat"><b>'+Math.min(tm,10)+' / 10 min</b><span>'+(tm>=10?"today counts ✓":"today · keeps streak")+'</span><div class="vbg-bar"><i style="width:'+Math.min(100,tm*10)+'%"></i></div></div></div>'+
  (m?'<div class="vbg-mystery"><span>🔮</span><div><small>TODAY\'S MYSTERY CLUE</small>'+esc(m.r)+'</div></div>':"")+
  (L.next?'<div style="font-size:12.5px;opacity:.75">'+(L.next[0]-c)+' more badge'+(L.next[0]-c===1?"":"s")+' to become a <b style="color:#f3d9a0">'+esc(L.next[1])+'</b></div>':"")+'</div>'+
  '<div class="vbg-body">'+tiers.map(t=>{const list=B.filter(b=>b.t===t),got=list.filter(b=>S.unlocked[b.id]).length;return '<div class="vbg-tier" style="--vbg-c:'+COLOR[t]+'"><h3>'+TIERS[t][0]+'</h3><span>'+TIERS[t][1]+' · '+got+'/'+list.length+'</span></div><div class="vbg-grid">'+list.map(card).join("")+'</div>'}).join("")+
  '<p class="vbg-note">Badges are saved only on this device. A streak day counts after 10 minutes of reading.</p></div>';
 shelf.querySelector(".vbg-x").addEventListener("click",closeShelf);
}
function openShelf(){
 style();if(shelf)return;lastFocus=doc.activeElement;try{seenAt=Number(localStorage.getItem("vellora.badges.seen"))||0;localStorage.setItem("vellora.badges.seen",String(Date.now()))}catch{}
 shelf=doc.createElement("div");shelf.className="vbg-shelf";shelf.setAttribute("role","dialog");shelf.setAttribute("aria-modal","true");shelf.setAttribute("aria-label","Your badge shelf");
 shelf.innerHTML='<div class="vbg-panel" tabindex="-1"></div>';doc.body.appendChild(shelf);renderShelf();root.classList.add("vbg-lock");
 shelf.addEventListener("click",e=>{if(e.target===shelf)closeShelf()});shelf.querySelector(".vbg-x").focus();
}
function closeShelf(){if(!shelf)return;shelf.remove();shelf=null;root.classList.remove("vbg-lock");if(lastFocus&&lastFocus.focus&&lastFocus.isConnected)lastFocus.focus()}
/* while the shelf is open, keys belong to it: no page turns underneath, focus stays inside */
addEventListener("keydown",e=>{if(!shelf)return;const p=shelf.querySelector(".vbg-panel"),x=shelf.querySelector(".vbg-x");
 if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();closeShelf();return}
 if(e.key==="Tab"){e.preventDefault();e.stopImmediatePropagation();(doc.activeElement===x?p:x).focus();return}
 const step={ArrowDown:60,ArrowUp:-60,PageDown:p.clientHeight*.9,PageUp:-p.clientHeight*.9," ":p.clientHeight*.9,Home:-1e6,End:1e6}[e.key];
 if(step!==undefined){e.preventDefault();e.stopImmediatePropagation();p.scrollBy({top:e.shiftKey&&e.key===" "?-step:step});return}
 if(/^Arrow(Left|Right)$/.test(e.key)){e.preventDefault();e.stopImmediatePropagation()}},true);
/* ---------- entry points ---------- */
const btnText=()=>{const c=count();return '<span class="vbg-mini" aria-hidden="true">🏅</span><span>My badges<br><small style="opacity:.75;font-weight:500">'+esc(level().name)+'</small></span><em>'+c+" / "+B.length+'</em>'};
function refreshButton(){doc.querySelectorAll("[data-vbg-open]").forEach(b=>{if(b.classList.contains("vbg-open"))b.innerHTML=btnText()})}
function addButtons(){
 style();
 const safe=$(".vh-safe");if(safe&&!$(".vbg-open")){const b=doc.createElement("button");b.type="button";b.className="vbg-open";b.setAttribute("data-vbg-open","");b.innerHTML=btnText();safe.insertAdjacentElement("afterend",b)}
 const aa=$("#rfAaCard");if(aa&&!aa.querySelector("[data-vbg-open]")){const r=doc.createElement("button");r.type="button";r.className="rf-row";r.setAttribute("data-vbg-open","");r.innerHTML='<span aria-hidden="true">🏅</span>My badges';aa.appendChild(r)}
}
doc.addEventListener("click",e=>{const o=e.target.closest&&e.target.closest("[data-vbg-open]");if(o){e.preventDefault();e.stopPropagation();const card=$("#rfAaCard");if(card)card.classList.remove("open");openShelf();return}
 if(e.target.closest&&e.target.closest(".rb.off")){S.flags.ribbon=1;save();check()}
 if(e.target.closest&&e.target.closest('#vxQuoteBtn,[data-rf="vxQuoteBtn"]')){S.flags.quote=1;save();check()}},true);
/* ---------- the reader ---------- */
function reader(){
 const pl=$("#pl"),book=$("#book");if(!pl||!book)return;
 S.opened++;save();
 let last=pl.textContent,active=Date.now();
 const theme=()=>root.dataset.readerTheme||root.dataset.theme||"";
 const noteTheme=v=>{if(v&&!S.themes.includes(v)&&/^(manuscript|heritage|midnight|sage-mist|rose-paper)$/.test(v))S.themes.push(v)};
 let th=theme();noteTheme(th);
 new MutationObserver(()=>{const v=theme();if(v&&v!==th){th=v;S.themeChanges++;noteTheme(v);save();check()}}).observe(root,{attributes:true,attributeFilter:["data-theme","data-reader-theme"]});
 new MutationObserver(()=>{const now=pl.textContent;if(!now||now===last)return;const a=/\d+/.exec(last||""),b=/\d+/.exec(now);last=now;if(!a||!b||a[0]===b[0])return;
  active=Date.now();S.pages++;const{h,m}=clock();
  if(h>=21||h<4)S.flags.night=1;if(h>=5&&h<7)S.flags.early=1;if(h%12===11&&m===11)S.flags.wish=1;
  if((h>=21||h<4)&&/^(heritage|midnight)$/.test(theme()))S.flags.moon=1;
  if(navigator.onLine===false)S.flags.offline=1;
  if(root.classList.contains("rf-calm")&&matchMedia("(max-width: 767px)").matches)S.focusPages++;
  const mb=$("#readerVelloraMusicPlay");if(mb&&mb.textContent.trim()==="Ⅱ")S.musicPages++;
  save();check()}).observe(pl,{childList:true,characterData:true,subtree:true});
 ["pointerdown","keydown","wheel","touchstart"].forEach(ev=>addEventListener(ev,()=>{active=Date.now()},{passive:true,capture:true}));
 /* reading time: counts only while the page is visible and the reader was active in the last 3 minutes */
 setInterval(()=>{if(doc.visibilityState!=="visible"||Date.now()-active>180000)return;const k=today();S.days[k]=(S.days[k]||0)+5;
  const keys=Object.keys(S.days).sort();if(keys.length>120)keys.slice(0,keys.length-120).forEach(x=>delete S.days[x]);
  save();if((S.days[k]||0)%60===0){check();announce()}if(shelf&&S.days[k]%60===0)renderShelf()},5000);
}
addEventListener("vellora:diary-updated",()=>check());
/* another tab saved badges or the diary: stay in step */
addEventListener("storage",e=>{if(e.key===KEY){S=load(e.newValue);refreshButton();if(shelf)renderShelf();announce()}else if(e.key===DIARY)check()});
/* ---------- read-only summary for the notification centre and the home "Today" card ---------- */
function announce(){try{dispatchEvent(new Event("vellora:badges"))}catch(e){}}
function near(){let pick=null;B.forEach(b=>{if(!b.u||S.unlocked[b.id])return;const[v,max]=b.p(),left=max-v;if(v/max>=.8&&left>0&&(!pick||v/max>pick.r))pick={id:b.id,n:b.n,i:b.i,left,unit:left===1?(b.u==="stories"?"story":b.u.replace(/s$/,"")):b.u,r:v/max}});return pick}
/* the 7 days ending on endKey: minutes read, badges earned, stories finished */
function week(endKey){const keys=[];for(let i=6;i>=0;i--)keys.push(dayShift(endKey,-i));const inWeek=ts=>{const p=parts(new Date(ts)),k=p.year+"-"+p.month+"-"+p.day;return keys.includes(k)};
 return{from:keys[0],to:endKey,min:Math.floor(keys.reduce((a,k)=>a+(S.days[k]||0),0)/60),badges:B.filter(b=>S.unlocked[b.id]&&inWeek(S.unlocked[b.id])).length,stories:diary().filter(e=>e&&e.completed_at&&inWeek(Date.parse(e.completed_at))).length}}
function info(){const m=mystery();return{streak:streak(),best:streakBest(),todayMin:todayMin(),needMin:STREAK_SEC/60,count:count(),total:B.length,level:level().name,
 unlocked:B.filter(b=>S.unlocked[b.id]).map(b=>({id:b.id,n:b.n,d:b.d,i:b.i,t:b.t,at:S.unlocked[b.id]})),near:near(),clue:m?m.r:"",today:today(),week}}
function start(){ready=true;addButtons();reader();check();announce();
 /* buttons that other scripts build or rebuild later (Aa card, home hero) */
 let pend=false;new MutationObserver(()=>{if(pend)return;pend=true;requestAnimationFrame(()=>{pend=false;if((!$(".vbg-open")&&$(".vh-safe"))||($("#rfAaCard")&&!$("#rfAaCard [data-vbg-open]")))addButtons()})}).observe(doc.body,{childList:true,subtree:true})}
window.VelloraBadges={open:openShelf,check,shown,info};
if(doc.readyState==="loading")doc.addEventListener("DOMContentLoaded",start);else start();
})();
