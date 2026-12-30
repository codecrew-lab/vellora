(function(){
"use strict";
const cfg=window.VELLORA_CONFIG||{},db=window.supabase&&cfg.url?window.supabase.createClient(cfg.url,cfg.publishableKey):null,$=s=>document.querySelector(s);
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch(_){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(_){}}};

/* Device-local manuscript copies for explicit offline reading. */
const OFFLINE_DB="vellora-offline-library";
function offlineDB(){return new Promise((resolve,reject)=>{const q=indexedDB.open(OFFLINE_DB,1);q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains("books"))q.result.createObjectStore("books",{keyPath:"id"})};q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
async function offlinePut(book){const d=await offlineDB();return new Promise((resolve,reject)=>{const t=d.transaction("books","readwrite");t.objectStore("books").put(book);t.oncomplete=()=>{d.close();resolve()};t.onerror=()=>{const e=t.error;d.close();reject(e)}})}
async function offlineAll(){const d=await offlineDB();return new Promise((resolve,reject)=>{const t=d.transaction("books","readonly"),q=t.objectStore("books").getAll();q.onsuccess=()=>{const v=q.result||[];d.close();resolve(v)};q.onerror=()=>{const e=q.error;d.close();reject(e)}})}
async function offlineGet(id){const d=await offlineDB();return new Promise((resolve,reject)=>{const t=d.transaction("books","readonly"),q=t.objectStore("books").get(String(id));q.onsuccess=()=>{const v=q.result||null;d.close();resolve(v)};q.onerror=()=>{const e=q.error;d.close();reject(e)}})}
async function offlineDelete(id){const d=await offlineDB();return new Promise((resolve,reject)=>{const t=d.transaction("books","readwrite");t.objectStore("books").delete(String(id));t.oncomplete=()=>{d.close();resolve()};t.onerror=()=>{const e=t.error;d.close();reject(e)}})}
async function saveActiveOffline(){if(!active)return;const b=$("#offlineBook");if(b){b.disabled=true;b.textContent="Saving…"}try{if(!String(active.manuscript_content||"").trim())throw new Error("This book has no manuscript text to save.");await offlinePut({...active,_offline:true,offlineSavedAt:Date.now()});if(b)b.textContent="Saved on this device ✓";await renderOfflineShelf()}catch(e){if(b)b.textContent="Save for offline";alert("Could not save this book: "+(e.message||"Storage unavailable."))}finally{if(b)b.disabled=false}}
async function renderOfflineShelf(){const section=$("#offlineShelf"),row=$("#offlineShelfRow"),count=$("#offlineShelfCount");if(!section||!row)return;try{const saved=(await offlineAll()).filter(x=>x&&x._offline);count.textContent=saved.length+" saved "+(saved.length===1?"book":"books");row.classList.toggle("managing",shelfManage.offline);row.innerHTML=saved.length?saved.map(b=>shelfCard(b,"offline")).join(""):'<div class="empty-state"><h3>No offline books yet</h3><p>Open a manuscript while online and choose “Save for offline”.</p></div>'}catch(e){console.warn("VELLORA offline shelf:",e)}}
async function renderOfflineLibrary(){try{books=(await offlineAll()).filter(x=>x&&x._offline);buildLibraryTools();drawDiscovery();const f=books.find(b=>b.is_featured)||books[0];if(f){$("#featured").hidden=false;$("#featured").innerHTML='<div class="featured"><span class="tag">Saved edition</span>'+cover(f)+'<div><div class="meta">'+esc(f.author||"")+' · '+esc(f.genre||"")+'</div><h2>'+esc(f.title)+'</h2><p>'+esc(f.description||"")+'</p><button class="btn" data-id="'+esc(f.id)+'">Discover story</button></div></div>'}else $("#featured").hidden=true;drawGrid();drawRecent();await renderOfflineShelf();revealVellora(document);publishLibrary(true)}catch(e){empty($("#grid"),"Library unavailable offline","Connect once, then save books for offline reading.")}}

const themes=[["manuscript","Manuscript","Faded manuscript","#EDE3D0"],["heritage","Dark Mode","Dark manuscript","#2D231C"]];
const VELLORA_PUSH_PUBLIC_KEY="BMP43Apish_UsJ34CYy2hiTgFx8LwzuDTeOL1_RSH_LSEGPiOkyGF0-BXNzsNwxzYXolJk-LAGCv1_gC-RQ3Ptw";
let notificationTargetBook=new URLSearchParams(location.search).get("book"),landingFinished=false;
let books=[],reviewSummaries={},genre="All",sortMode="newest",showFavorites=false,active=null,pdf=null,page=1,sound=store.get("vellora.sound",true),outline=[],drawVersion=0,renderTask=null,genreVisibleCount=4,genreFiltersExpanded=false,libraryVisibleCount=8,endReviewBookId="";
const shelfManage={recent:false,continue:false,offline:false};
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const slug=v=>String(v||"book").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
let libraryAudio;
function libraryClickSound(){if(!sound)return;try{libraryAudio=libraryAudio||new (window.AudioContext||window.webkitAudioContext)();if(libraryAudio.state==="suspended")libraryAudio.resume();const t=libraryAudio.currentTime;[1040,1520].forEach((hz,i)=>{const o=libraryAudio.createOscillator(),g=libraryAudio.createGain();o.type="sine";o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(hz*.76,t+.03);g.gain.setValueAtTime(i?.012:.019,t);g.gain.exponentialRampToValueAtTime(.0001,t+.045);o.connect(g);g.connect(libraryAudio.destination);o.start(t);o.stop(t+.05)})}catch{}}
function makeBookPdf(title,author,genre,coverStyle,manuscript){
const colors={manuscript:[237,227,208],nocturne:[39,31,26],botanical:[35,56,43],gilded:[91,65,40],midnight:[24,31,49],terracotta:[139,76,58]},bg=colors[coverStyle]||colors.manuscript;
const clean=s=>String(s).normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replaceAll("—","-").replaceAll("–","-").replaceAll("½"," 1/2").replaceAll("¼"," 1/4").replaceAll("¾"," 3/4").replaceAll("’","'").replaceAll("‘","'").replaceAll("“",'"').replaceAll("”",'"').replaceAll("…","...").replace(/[^\x20-\x7E]/g,"?");
const esc=s=>clean(s).replaceAll("\\","\\\\").replaceAll("(","\\(").replaceAll(")","\\)");
const wrap=(s,n)=>{let out=[],line="";for(const token of clean(s).split(/\s+/)){let word=token;if(!word)continue;while(word.length>n){if(line){out.push(line);line=""}out.push(word.slice(0,n));word=word.slice(n)}const t=line?line+" "+word:word;if(t.length>n&&line){out.push(line);line=word}else line=t}if(line)out.push(line);return out};
let pages=[],cover="q\n"+bg.map(v=>(v/255).toFixed(3)).join(" ")+" rg\n0 0 595 842 re f\n0.82 0.69 0.48 RG 1 w 32 32 531 778 re S 42 42 511 758 re S\nBT /F2 13 Tf 0.82 0.69 0.48 rg 1 0 0 1 190 700 Tm (V E L L O R A   E D I T I O N S) Tj ET\n";
let lines=wrap(title,28),yy=480;cover+="BT /F2 28 Tf "+(coverStyle==="manuscript"?"0.29 0.22 0.15":"0.96 0.92 0.84")+" rg\n";lines.forEach((v,i)=>cover+="1 0 0 1 "+(297-v.length*7.5)+" "+(yy-i*38)+" Tm ("+esc(v)+") Tj\n");cover+="ET\nBT /F3 17 Tf 0.82 0.69 0.48 rg 1 0 0 1 220 340 Tm ("+esc("by "+author)+") Tj ET\nBT /F2 10 Tf "+(coverStyle==="manuscript"?"0.29 0.22 0.15":"0.96 0.92 0.84")+" rg 1 0 0 1 240 115 Tm ("+esc(genre.toUpperCase())+") Tj ET\nQ";pages.push(cover);
let body="",y=785,n=2;
const footer=(s,num)=>s+"\n0.65 0.55 0.42 RG 0.5 w 65 42 m 530 42 l S\nBT /F3 9 Tf 0.35 0.30 0.25 rg 1 0 0 1 65 26 Tm ("+esc(title.slice(0,60))+") Tj ET\nBT /F1 9 Tf 0.35 0.30 0.25 rg 1 0 0 1 520 26 Tm ("+num+") Tj ET";
const next=()=>{pages.push(footer(body,n++));body="BT /F3 9 Tf 0.48 0.41 0.31 rg 1 0 0 1 65 810 Tm ("+esc(title.slice(0,65))+") Tj ET\n";y=785};
for(const raw of String(manuscript).replaceAll("\r","").split("\n\n")){let b=raw.trim();if(!b)continue;let ch=b.startsWith("# "),sec=b.startsWith("## "),txt=b.replace(/^#{1,2}\s*/,""),sz=ch?34:sec?28:22,lh=ch?44:sec?36:30,ls=wrap(txt,ch?25:sec?32:42),gap=ch?26:sec?20:18;if(ch){y-=10;if(y<100)next();body+="0.65 0.52 0.34 RG 0.7 w 65 "+y+" m 530 "+y+" l S\n"}const font=ch||sec?"/F2":"/F1";body+="BT "+font+" "+sz+" Tf 0.06 0.05 0.04 rg\n";for(const line of ls){if(y<65+lh){body+="ET\n";next();body+="BT "+font+" "+sz+" Tf 0.06 0.05 0.04 rg\n"}body+="1 0 0 1 65 "+y+" Tm ("+esc(line)+") Tj\n";y-=lh}body+="ET\n";y-=gap}
pages.push(footer(body,n));
let o=[];o[1]="<< /Type /Catalog /Pages 2 0 R >>";o[3]="<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";o[4]="<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>";o[5]="<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique >>";let kids=[];
pages.forEach((s,i)=>{let p=6+i*2,q=p+1;kids.push(p+" 0 R");o[p]="<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents "+q+" 0 R >>";o[q]="<< /Length "+s.length+" >>\nstream\n"+s+"\nendstream"});
o[2]="<< /Type /Pages /Kids ["+kids.join(" ")+"] /Count "+pages.length+" >>";let out="%PDF-1.4\n",off=[0];for(let i=1;i<o.length;i++){off[i]=out.length;out+=i+" 0 obj\n"+o[i]+"\nendobj\n"}let x=out.length;out+="xref\n0 "+o.length+"\n0000000000 65535 f \n";for(let i=1;i<o.length;i++)out+=String(off[i]).padStart(10,"0")+" 00000 n \n";out+="trailer\n<< /Size "+o.length+" /Root 1 0 R /Info << /Title ("+esc(title)+") /Author ("+esc(author)+") /Creator (VELLORA Editions) >> >>\nstartxref\n"+x+"\n%%EOF";return new Blob([out],{type:"application/pdf"});
}
function generatedBookPdf(b){const style=String(b.cover_url||"vellora-cover://manuscript").replace("vellora-cover://","");return makeBookPdf(b.title||"Untitled",b.author||"VELLORA Editions",b.genre||"Fiction",style,b.manuscript_content||"");}
function theme(t){if(!themes.some(x=>x[0]===t))t="manuscript";document.documentElement.dataset.theme=t;store.set("vellora.theme",t);const picker=$("#readerTheme");if(picker)picker.value=t}
theme(store.get("vellora.theme","manuscript"));

/* One persistent soundtrack instance shared by the Library and in-page Reader. */
const velloraTracks=["https://egyrlxgpgkflcejtgvvc.supabase.co/storage/v1/object/public/vellora-music/konstantinpazuzustudio-ocean-piano-waves-part-4-510370.mp3","https://egyrlxgpgkflcejtgvvc.supabase.co/storage/v1/object/public/vellora-music/adiiswanto-calm-reading-chill-hop-music-475936.mp3","https://egyrlxgpgkflcejtgvvc.supabase.co/storage/v1/object/public/vellora-music/lofcosmos-midnight-echoes-lofi-271366.mp3","https://egyrlxgpgkflcejtgvvc.supabase.co/storage/v1/object/public/vellora-music/leberch-reading-books-590361.mp3","https://egyrlxgpgkflcejtgvvc.supabase.co/storage/v1/object/public/vellora-music/leberch-reading-590426.mp3"];
const velloraTrackNames=["Ocean Piano Waves","Calm Reading Chill Hop","Midnight Echoes Lo-fi","Reading Books","Reading"];
const velloraMusic=new Audio();velloraMusic.preload="none";velloraMusic.loop=true;
let lastMusicSave=0;
function musicStore(){return {track:Math.max(0,Math.min(velloraTracks.length-1,Number(store.get("vellora.music.track",0))||0)),time:Math.max(0,Number(store.get("vellora.music.time",0))||0),volume:Math.max(0,Math.min(1,Number(store.get("vellora.music.volume",.32)))),playing:!!store.get("vellora.music.playing",false)}}
function musicSetStatus(t){const el=$("#velloraMusicStatus");if(el)el.textContent=t}
let musicCollapsed=!!store.get("vellora.music.collapsed",false);function musicShow(){const el=$("#velloraMusicPlayer");if(el&&!musicCollapsed)el.classList.add("active")}function musicCollapse(){musicCollapsed=true;store.set("vellora.music.collapsed",true);$("#velloraMusicPlayer")?.classList.remove("active");$("#velloraMusicFab")?.classList.add("show")}function musicExpand(){musicCollapsed=false;store.set("vellora.music.collapsed",false);$("#velloraMusicPlayer")?.classList.add("active");$("#velloraMusicFab")?.classList.remove("show")}
function musicSave(){if(velloraMusic.src){store.set("vellora.music.track",Math.max(0,velloraTracks.indexOf(velloraMusic.src)));store.set("vellora.music.time",Number.isFinite(velloraMusic.currentTime)?velloraMusic.currentTime:0);store.set("vellora.music.playing",!velloraMusic.paused)}}
function musicPlay(){const p=musicStore(),idx=p.track;if(!velloraMusic.src||velloraMusic.dataset.track!==String(idx)){velloraMusic.src=velloraTracks[idx];velloraMusic.dataset.track=String(idx);velloraMusic.load();velloraMusic.currentTime=p.time||0}velloraMusic.volume=p.volume;velloraMusic.play().then(()=>{musicShow();musicSetStatus(velloraTrackNames[idx]);const b=$("#velloraMusicPlay");if(b){b.textContent="Ⅱ";b.setAttribute("aria-label","Pause background music")}store.set("vellora.music.playing",true)}).catch(()=>{musicShow();musicSetStatus("Tap play to start your soundtrack");store.set("vellora.music.playing",false)})}
function musicPause(){velloraMusic.pause();musicSave();store.set("vellora.music.playing",false);const b=$("#velloraMusicPlay");if(b){b.textContent="▶";b.setAttribute("aria-label","Play background music")}}
function musicFadeIn(){const target=musicStore().volume;musicPlay();velloraMusic.volume=0;let n=0;const timer=setInterval(()=>{n++;velloraMusic.volume=Math.min(target,target*n/12);if(n>=12)clearInterval(timer)},110)}
(function setupVelloraMusic(){const p=musicStore(),track=$("#velloraMusicTrack"),volume=$("#velloraMusicVolume"),value=$("#velloraMusicVolumeValue"),button=$("#velloraMusicPlay");if(!track||!volume||!button)return;const close=$("#velloraMusicClose"),fab=$("#velloraMusicFab");close?.addEventListener("click",musicCollapse);fab?.addEventListener("click",musicExpand);if(musicCollapsed){$("#velloraMusicPlayer")?.classList.remove("active");fab?.classList.add("show")}else{$("#velloraMusicPlayer")?.classList.add("active");fab?.classList.remove("show")}track.value=String(p.track);volume.value=String(Math.round(p.volume*100));if(value)value.textContent=volume.value+"%";velloraMusic.volume=p.volume;track.addEventListener("change",()=>{const idx=Number(track.value);store.set("vellora.music.track",idx);store.set("vellora.music.time",0);velloraMusic.pause();velloraMusic.src=velloraTracks[idx];velloraMusic.dataset.track=String(idx);velloraMusic.currentTime=0;musicPlay()});volume.addEventListener("input",()=>{const v=Number(volume.value)/100;velloraMusic.volume=v;store.set("vellora.music.volume",v);if(value)value.textContent=volume.value+"%"});button.addEventListener("click",()=>{if(velloraMusic.paused)musicPlay();else musicPause()});velloraMusic.addEventListener("error",()=>musicSetStatus("Music files need to be uploaded"));velloraMusic.addEventListener("play",()=>{musicShow();button.textContent="Ⅱ";button.setAttribute("aria-label","Pause background music")});velloraMusic.addEventListener("pause",()=>{button.textContent="▶";button.setAttribute("aria-label","Play background music")});velloraMusic.addEventListener("timeupdate",()=>{if(Date.now()-lastMusicSave>1800){lastMusicSave=Date.now();musicSave()}});window.addEventListener("pagehide",musicSave);window.addEventListener("beforeunload",musicSave);if(p.playing){velloraMusic.src=velloraTracks[p.track];velloraMusic.dataset.track=String(p.track);velloraMusic.currentTime=p.time;musicShow();musicSetStatus("Tap play to resume your soundtrack")}})();

/* Original VELLORA manuscript opening — preserved from the supplied index.html. */
const landing=$("#landing");
function showLanding(){
  landing.hidden=false;
  try{sessionStorage.setItem("vellora.landing","1")}catch(_){}
  landing.className="";
  const dust=$("#dust");
  dust.innerHTML="";
  for(let i=0;i<26;i++){
    const p=document.createElement("i");
    p.style.cssText=`left:${Math.random()*100}%;top:${50+Math.random()*50}%;animation-duration:${9+Math.random()*10}s;animation-delay:${-Math.random()*12}s;transform:scale(${.6+Math.random()*1.4})`;
    dust.appendChild(p);
  }
  $("#open").focus();
}
$("#open").onclick=()=>{
  musicCollapse();
  musicFadeIn();
  landing.classList.add("opening");
  store.set("vellora.seen",1);
  try{sessionStorage.setItem("vellora.opened","1")}catch(_){}
  setTimeout(()=>{landing.hidden=true;document.body.classList.add("library-ready");landingFinished=true;finishOpeningExperience()},window.matchMedia("(prefers-reduced-motion: reduce)").matches?40:2250);
};
/* Always show the signature opening on a fresh page load, even if a
   previous preview already set the old one-time seen flag. */
/* Coming back from the reader or the Author Studio (a "#home" or "#library" link, or the Back button in the same tab) opens straight into the library. A fresh visit still gets the full opening, and so does a visitor who left the opening page (for example via the safety check) before opening the doors. */
(function(){let back=false;try{const nav=performance.getEntriesByType("navigation")[0];back=location.hash==="#home"||location.hash==="#library"||(!!nav&&nav.type==="back_forward"&&sessionStorage.getItem("vellora.opened")==="1");if(sessionStorage.getItem("vellora.landing")==="1"&&sessionStorage.getItem("vellora.opened")!=="1")back=false;if(sessionStorage.getItem("vellora.fromSafety")==="1"){back=false;sessionStorage.removeItem("vellora.fromSafety")}}catch(_){}
 if(!back){if(location.hash==="#home")history.replaceState(null,"",location.pathname+location.search);showLanding();return}
 musicCollapse();landing.hidden=true;document.body.classList.add("library-ready");landingFinished=true;
 try{sessionStorage.setItem("vellora.opened","1")}catch(_){}
 if(location.hash==="#home")history.replaceState(null,"",location.pathname+location.search);
})();


function isIOSDevice(){return /iphone|ipad|ipod/i.test(navigator.userAgent)}
function isStandaloneApp(){return window.matchMedia("(display-mode: standalone)").matches||navigator.standalone===true}
function showNotificationInvite(){
 const dialog=$("#notificationInvite");
 if(!dialog||!("Notification" in window)||!("serviceWorker" in navigator)||!("PushManager" in window))return;
 if(Notification.permission!=="default"||store.get("vellora.pushEnabled",false))return;
 /* not on a first visit: only once someone has come back or started reading */
 if(store.get("vellora.pushOff",false))return;
 const readMs=Object.values((store.get("vellora.reading-analytics.v1",{})||{}).days||{}).reduce((a,b)=>a+(Number(b)||0),0);
 if(Number(store.get("vellora.visits",0))<2&&readMs<120000)return;
 const promptKey=isIOSDevice()&&!isStandaloneApp()?"vellora.pushPromptAt.ios-browser":"vellora.pushPromptAt";
 const last=Number(store.get(promptKey,0));
 if(last&&Date.now()-last<14*24*60*60*1000)return;
 const iosHelp=$("#notificationIOSNote");
 if(iosHelp)iosHelp.hidden=!(isIOSDevice()&&!isStandaloneApp());
 if(!dialog.open)dialog.showModal();
}
function finishOpeningExperience(){
 if(!landingFinished)return;
 if(notificationTargetBook&&books.length){
  const id=notificationTargetBook;notificationTargetBook=null;
  history.replaceState({}, "", location.pathname+location.hash);
  openBook(id);return;
 }
 if(!notificationTargetBook)showNotificationInvite();
}
function urlBase64ToUint8Array(value){
 const padding="=".repeat((4-value.length%4)%4),base=(value+padding).replace(/-/g,"+").replace(/_/g,"/");
 const raw=atob(base);return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
async function pushCall(body,fallback){
 if(!cfg.url||!cfg.publishableKey)throw new Error("VELLORA notification service is not configured.");
 for(let attempt=1;;attempt++){
  let response;
  try{response=await fetch(cfg.url.replace(/\/$/,"")+"/functions/v1/vellora-push",{method:"POST",headers:{"Content-Type":"application/json","apikey":cfg.publishableKey},body:JSON.stringify(body)})}
  catch(_){if(attempt===1){await new Promise(r=>setTimeout(r,800));continue}throw new Error("Could not reach VELLORA. Check your internet connection and try again.")}
  if(response.status>=500&&attempt===1&&body.action!=="test"){await new Promise(r=>setTimeout(r,800));continue}
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(result.error||fallback);
  return result;
 }
}
function savePushSubscription(subscription){return pushCall({action:"subscribe",subscription:subscription.toJSON()},"Could not save this device's notification subscription.")}
/* The service worker, or a clear message instead of waiting for ever. */
async function pushRegistration(){
 if(!await navigator.serviceWorker.getRegistration())await navigator.serviceWorker.register("/vellora/sw.js",{scope:"/vellora/"});
 return Promise.race([navigator.serviceWorker.ready,new Promise((_,no)=>setTimeout(()=>no(new Error("VELLORA is still getting ready. Please try again in a moment.")),12000))]);
}
/* This device's push address. An old one made with another key is replaced, because it can no longer receive anything. */
async function pushSubscribe(registration){
 const key=urlBase64ToUint8Array(VELLORA_PUSH_PUBLIC_KEY),options={userVisibleOnly:true,applicationServerKey:key};
 const existing=await registration.pushManager.getSubscription();
 if(existing){const own=existing.options?.applicationServerKey&&new Uint8Array(existing.options.applicationServerKey);if(!own||(own.length===key.length&&own.every((v,i)=>v===key[i])))return existing;await existing.unsubscribe()}
 try{return await registration.pushManager.subscribe(options)}
 catch(error){if(error?.name==="NotAllowedError")throw new Error("Notifications are blocked in your browser settings.");await new Promise(r=>setTimeout(r,900));
  try{return await registration.pushManager.subscribe(options)}catch(_){throw new Error("Your browser could not connect to its notification service. Check your internet connection, or try Chrome, Edge or Safari.")}}
}
window.VelloraPush={
 async test(){const s=await(await pushRegistration()).pushManager.getSubscription();if(!s)throw new Error("Turn notifications on first.");await savePushSubscription(s);return pushCall({action:"test",endpoint:s.endpoint},"Could not send the test notification.")},
 async off(){const s=await(await pushRegistration()).pushManager.getSubscription();if(!s)return;const endpoint=s.endpoint;await s.unsubscribe();pushCall({action:"unsubscribe",endpoint},"").catch(()=>{})}
};
async function enableVelloraNotifications(){
 const status=$("#notificationInviteStatus"),button=$("#enableNotifications");
 if(isIOSDevice()&&!isStandaloneApp()){
  if(status)status.textContent="On iPhone or iPad: use Share → Add to Home Screen, then open the installed VELLORA app and enable notifications there.";
  return;
 }
 if(!("Notification" in window)||!("serviceWorker" in navigator)||!("PushManager" in window)){
  if(status)status.textContent="Push notifications are not supported by this browser.";return;
 }
 if(button){button.disabled=true;button.textContent="Enabling…"}
 try{
  const permission=await Notification.requestPermission();
  if(permission!=="granted")throw new Error(permission==="denied"?"Notifications are blocked in your browser settings.":"Notification permission was not granted.");
  const subscription=await pushSubscribe(await pushRegistration());
  await savePushSubscription(subscription);store.set("vellora.pushEnabled",true);store.set("vellora.pushOff",false);window.dispatchEvent(new CustomEvent("vellora:push-changed"));
  const dialog=$("#notificationInvite");if(dialog?.open)dialog.close();
 }catch(error){if(status)status.textContent=error.message||"Could not enable notifications. Please try again."}
 finally{if(button){button.disabled=false;button.textContent="Enable notifications"}}
}
$("#enableNotifications")?.addEventListener("click",enableVelloraNotifications);
$("#skipNotifications")?.addEventListener("click",()=>{const key=isIOSDevice()&&!isStandaloneApp()?"vellora.pushPromptAt.ios-browser":"vellora.pushPromptAt";store.set(key,Date.now());$("#notificationInvite")?.close()});
async function restoreVelloraPushSubscription(){
 if(store.get("vellora.pushOff",false))return;
 if(!("Notification" in window)||Notification.permission!=="granted"||!("serviceWorker" in navigator))return;
 try{const subscription=await pushSubscribe(await pushRegistration());await savePushSubscription(subscription);store.set("vellora.pushEnabled",true)}catch(error){console.warn("VELLORA push subscription:",error)}
}

function cover(b){const styles={manuscript:"cover-manuscript",nocturne:"cover-nocturne",botanical:"cover-botanical",gilded:"cover-gilded",midnight:"cover-midnight",terracotta:"cover-terracotta"};const key=String(b.cover_url||"").replace("vellora-cover://","");const cls=styles[key]||"cover-manuscript";const titleLength=String(b.title||"").trim().length;const titleScale=titleLength>42?0.66:titleLength>30?0.76:titleLength>22?0.86:titleLength>14?0.94:1;return '<div class="cover '+cls+'" style="--title-scale:'+titleScale+'"><em>'+esc(b.genre||"VELLORA EDITIONS")+'</em><b>'+esc(b.title||"Untitled") +'</b><small>'+esc(b.author||"VELLORA")+'</small></div>'}
function favoriteIds(){return store.get("vellora.favorites",[]).map(String)}
function isFavorite(id){return favoriteIds().includes(String(id))}
function readingProgress(id){const p=store.get("vellora.progress."+id,null);if(!p)return null;const page=Math.max(1,Number(p.page)||1),total=Math.max(1,Number(p.totalPages)||Number(p.total)||1),raw=Number(p.percent),percent=Number.isFinite(raw)&&raw>0?raw:(Number(p.total)>0?page/total*100:0);if(!Number.isFinite(percent)||percent<=0)return null;return {percent:Math.min(100,Math.max(0,Math.round(percent))),page,total}}
function reviewRatingMarkup(bookId){const s=reviewSummaries[String(bookId)];if(!s||!Number(s.review_count))return '<div class="card-rating card-rating-empty">No reviews yet</div>';const avg=Number(s.average_rating)||0;const filled=Math.max(0,Math.min(5,Math.round(avg)));return '<div class="card-rating"><span class="card-rating-stars" aria-label="'+avg.toFixed(1)+' out of 5 stars">'+("★".repeat(filled))+("☆".repeat(5-filled))+'</span><strong>'+avg.toFixed(1)+'</strong><small>('+Number(s.review_count)+')</small></div>'}
async function loadReviewSummaries(){if(!db){reviewSummaries={};return}try{const {data,error}=await db.rpc("get_public_book_review_summaries");if(error)throw error;reviewSummaries={};(data||[]).forEach(row=>{reviewSummaries[String(row.book_id)]=row})}catch(error){console.warn("VELLORA public review ratings:",error);reviewSummaries={}}}
function renderBookRatingSummary(bookId){const host=$("#bookRatingSummary");if(!host)return;const s=reviewSummaries[String(bookId)];const avg=Number(s?.average_rating)||0,filled=Math.max(0,Math.min(5,Math.round(avg)));host.innerHTML=s&&Number(s.review_count)?'<span class="modal-rating-stars" aria-label="'+avg.toFixed(1)+' out of 5 stars">'+("★".repeat(filled))+("☆".repeat(5-filled))+'</span><strong>'+avg.toFixed(1)+'/5</strong><small>'+Number(s.review_count)+' '+(Number(s.review_count)===1?"review":"reviews")+'</small>':'<span class="review-muted">No ratings yet</span>'}
function card(b){const saved=isFavorite(b.id),label=(saved?"Remove ":"Add ")+String(b.title||"book")+" "+(saved?"from":"to")+" favourites",p=readingProgress(b.id),progress=p?'<div class="card-progress" aria-label="Reading progress '+p.percent+' percent"><div><span>Reading progress</span><strong>'+p.percent+'%</strong></div><i><span style="width:'+p.percent+'%"></span></i><small>Page '+p.page+' of '+p.total+'</small></div>':"",rating=reviewRatingMarkup(b.id);return '<div class="book-card"><button class="card" data-id="'+esc(b.id)+'">'+cover(b)+'<h3>'+esc(b.title)+'</h3><p>'+esc(b.description||"")+'</p><div class="meta">'+esc(b.author||"VELLORA")+' · '+esc(b.genre||"")+'</div>'+rating+progress+'</button><button type="button" class="fav-toggle" data-fav-id="'+esc(b.id)+'" aria-label="'+esc(label)+'" aria-pressed="'+saved+'" title="'+esc(label)+'">'+(saved?"♥":"♡")+'</button></div>'}
function shelfCard(b,kind){const html=card(b),label=kind==="offline"?"Delete offline copy":kind==="recent"?"Remove from Recently Read":"Remove from Continue Reading";return html.replace(/<\/div>$/, '<button type="button" class="shelf-remove" data-shelf-remove data-shelf-kind="'+kind+'" data-shelf-id="'+esc(b.id)+'" aria-label="'+label+'" title="'+label+'">×</button></div>')}
function setShelfManage(kind,on){shelfManage[kind]=on;const row=$(kind==="offline"?"#offlineShelfRow":kind==="recent"?"#recentRow":"#contRow"),button=$(kind==="offline"?"#manageOffline":kind==="recent"?"#manageRecent":"#manageContinue");if(row)row.classList.toggle("managing",on);if(button){button.textContent=on?"Done":"Manage";button.setAttribute("aria-pressed",String(on))}}
function empty(el,title,msg){el.innerHTML='<div class="empty-state"><h3>'+title+'</h3><p>'+msg+'</p></div>'}
function recent(){return store.get("vellora.recent",[]).map(id=>books.find(b=>b.id===id)).filter(Boolean)}
// Full-site reveal observer; also handles cards rendered after Supabase loads.
let velloraRevealObserver=null;
function revealVellora(root=document){
  const selectors=".hero,#library .bar,footer,.discovery-section";
  if(root.matches&&root.matches(selectors))root.classList.add("rv");
  root.querySelectorAll?.(selectors).forEach(el=>el.classList.add("rv"));
  const items=[];
  if(root.matches&&root.matches(".rv:not(.in)"))items.push(root);
  root.querySelectorAll?.(".rv:not(.in)").forEach(el=>items.push(el));
  if(!("IntersectionObserver" in window)){items.forEach(el=>el.classList.add("in"));return}
  if(!velloraRevealObserver){
    velloraRevealObserver=new IntersectionObserver(entries=>{
      entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add("in");velloraRevealObserver.unobserve(entry.target)}});
    },{threshold:.08,rootMargin:"0px 0px -35px 0px"});
  }
  items.forEach((el,i)=>{el.style.setProperty("--rv-delay",((i%4)*75)+"ms");velloraRevealObserver.observe(el)});
}
function drawRecent(){
 const r=recent(),recentRow=$("#recentRow"),recentSection=$("#recentShelf");
 if(recentSection&&recentRow){recentSection.hidden=false;recentRow.classList.toggle("managing",shelfManage.recent);recentRow.innerHTML=r.length?r.map(b=>shelfCard(b,"recent")).join(""):'<div class="empty-state"><h3>No recently read books yet</h3><p>Books you open will appear here.</p></div>'}
 const continuing=r.filter(b=>{const p=readingProgress(b.id);return p&&p.percent<100});
 const section=$("#continue"),row=$("#contRow");if(section)section.hidden=false;
 if(row){row.classList.toggle("managing",shelfManage.continue);row.innerHTML=continuing.length?continuing.map(b=>shelfCard(b,"continue")).join(""):'<div class="empty-state"><h3>Nothing to continue yet</h3><p>Books with saved reading progress will appear here.</p></div>'}
 revealVellora(document)
}
function buildLibraryTools(){
const bar=$("#library .finder")||$("#library .bar");if(!bar)return;
const authors=[...new Set(books.map(b=>String(b.author||"VELLORA").trim()).filter(Boolean))].sort((x,y)=>x.localeCompare(y));
const languages=[...new Set(books.map(b=>String(b.language||"English").trim()).filter(Boolean))].sort((x,y)=>x.localeCompare(y));
const fill=(id,label,values)=>{const el=$("#"+id);if(!el)return;const previous=el.value;el.innerHTML='<option value="">All '+label+'</option>'+values.map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join("");el.value=values.includes(previous)?previous:""};
fill("fa","authors",authors);fill("fl","languages",languages);
const count=$("#count")||document.createElement("p");if(!count.id){count.id="libraryResults";count.className="library-results";bar.after(count)}
const genres=document.createElement("section");genres.id="genreShelf";genres.className="discovery-section";genres.innerHTML='<div class="discovery-heading"><span class="eyebrow">Find your next world</span><h2>Explore by genre</h2></div><div class="genre-tiles" id="genreTiles"></div>';bar.after(genres);
}
function drawDiscovery(){
const rec=books.filter(b=>b.is_recommended);
const shelf=$("#recommendedShelf");
if(shelf){shelf.hidden=false;shelf.innerHTML='<div class="discovery-heading"><span class="eyebrow">Handpicked for your journey</span><h2>Recommended for You</h2></div>'+(rec.length?'<div class="cont">'+rec.slice(0,10).map(card).join("")+'</div>':'<div class="empty-state"><h3>Recommendations are on their way</h3><p>Books selected by VELLORA will appear here.</p></div>')}
const counts=[...new Set(books.map(b=>String(b.genre||"").trim()).filter(Boolean))].sort((x,y)=>x.localeCompare(y));
const tiles=$("#genreTiles");
if(tiles){
 const visible=counts.slice(0,genreVisibleCount);
 tiles.innerHTML=counts.length?visible.map(g=>{
  const editions=books.filter(b=>String(b.genre||"").trim()===g);
  const previews=editions.slice(0,2).map(b=>esc(b.title||"Untitled")).join(" · ");
  const remaining=Math.max(0,editions.length-2);
  const meta=remaining?remaining+" more "+(remaining===1?"edition":"editions"):(editions.length+" "+(editions.length===1?"edition":"editions"));
  return '<button class="genre-tile" data-genre-tile="'+esc(g)+'"><span>'+esc(g)+'</span><small class="genre-preview">'+(previews||"Explore this genre")+'</small><small class="genre-count">'+meta+'</small></button>';
 }).join(""):'<p class="empty">Genres will appear as books are published.</p>';
 const more=counts.length>genreVisibleCount;
 let moreWrap=$("#genreMoreWrap");
 if(!moreWrap){moreWrap=document.createElement("div");moreWrap.id="genreMoreWrap";moreWrap.className="genre-more-wrap";tiles.after(moreWrap)}
 moreWrap.innerHTML=more?'<button type="button" id="genreMore" class="genre-more">More genres <span aria-hidden="true">＋</span></button>':"";
 const moreButton=$("#genreMore");
 if(moreButton)moreButton.onclick=()=>{genreVisibleCount=Math.min(counts.length,genreVisibleCount+4);drawDiscovery()};
}
revealVellora(document);
}
function renderLibraryPagination(total){
 const host=$("#libraryPagination");if(!host)return;
 const shown=Math.min(libraryVisibleCount,total),hasMore=shown<total,canCollapse=libraryVisibleCount>6;
 host.innerHTML=(hasMore?'<button type="button" data-library-more>More books</button>':"")+(canCollapse?'<button type="button" data-library-less>Show Less</button>':"");
}
function drawGrid(){
const q=(($("#search")||$("#q"))?.value||"").toLowerCase().trim(),gs=["All"].concat([...new Set(books.map(b=>String(b.genre||"").trim()).filter(Boolean))].sort((x,y)=>x.localeCompare(y)));
const savedCount=favoriteIds().length;
const mobile=window.matchMedia("(max-width:639px)").matches,limit=mobile?1:4;let visible=genreFiltersExpanded?gs.slice(1):gs.slice(1,limit+1);if(genre!=="All"&&!visible.includes(genre))visible=[genre,...visible].slice(0,limit+1);const hiddenCount=Math.max(0,gs.length-1-visible.length);$("#chips").classList.toggle("expanded",genreFiltersExpanded);$("#chips").innerHTML='<button class="chip" aria-pressed="'+(genre==="All")+'" data-g="All">All</button>'+visible.map(g=>'<button class="chip" aria-pressed="'+(g===genre)+'" data-g="'+esc(g)+'">'+esc(g)+'</button>').join("")+(hiddenCount||genreFiltersExpanded?'<button type="button" class="chip more-chip" data-more-genres="true">'+(genreFiltersExpanded?"Less":"More ("+hiddenCount+")")+"</button>":"")+'<button class="chip saved-chip" aria-pressed="'+showFavorites+'" data-favs="true">♥ Saved ('+savedCount+')</button>';
const time=$("#ft")?.value||"",language=$("#fl")?.value||"",author=$("#fa")?.value||"",ranges={"":[0,Infinity],s:[0,29],m:[30,49],l:[50,Infinity]},[lo,hi]=ranges[time]||ranges[""];
const saved=new Set(favoriteIds());
let found=books.filter(b=>(!showFavorites||saved.has(String(b.id)))&&(genre==="All"||String(b.genre||"").trim()===genre)&&(!language||String(b.language||"English").trim()===language)&&(!author||String(b.author||"VELLORA").trim()===author)&&(!q||(b.title+" "+b.author+" "+b.description+" "+b.genre+" "+b.language).toLowerCase().includes(q))&&(!time||((Number(b.reading_time_minutes)||0)>=lo&&(Number(b.reading_time_minutes)||0)<=hi)));
const sort=$("#fs")?.value||sortMode;
found.sort((x,y)=>sort==="az"||sort==="title"?String(x.title||"").localeCompare(String(y.title||"")):sort==="short"?Number(x.reading_time_minutes||0)-Number(y.reading_time_minutes||0):sort==="long"?Number(y.reading_time_minutes||0)-Number(x.reading_time_minutes||0):sort==="author"?String(x.author||"").localeCompare(String(y.author||"")):sort==="genre"?String(x.genre||"").localeCompare(String(y.genre||"")):new Date(y.published_at||y.updated_at||y.created_at||0)-new Date(x.published_at||x.updated_at||x.created_at||0));
const result=$("#count")||$("#libraryResults");if(result)result.textContent=found.length+" "+(found.length===1?"story":"stories")+(showFavorites?" in your saved stories":q?' for “'+q+'”':genre!=="All"||time||language||author?" matching your filters":" in the collection");
if($("#qx"))$("#qx").hidden=!q;if($("#adv"))$("#adv").toggleAttribute("data-on",!!(time||language||author||($("#fs")?.value||"")));
const visibleFound=found.slice(0,libraryVisibleCount);if(found.length)$("#grid").innerHTML=visibleFound.map(card).join("");else empty($("#grid"),books.length?"No matching stories":"The library is waiting for its first story",books.length?(showFavorites?"Tap the heart on a book to save it here.":"Try another search or reset the filters."):"New books published by the VELLORA admin will appear here.");renderLibraryPagination(found.length);
revealVellora($("#library"));
}
async function load(){
 if(!db){await renderOfflineLibrary();return}
 const {data,error}=await db.from("books").select("id,title,author,slug,description,genre,cover_url,pdf_path,language,reading_time_minutes,is_featured,is_recommended,is_published,created_at,updated_at,published_at").eq("is_published",true).order("published_at",{ascending:false,nullsFirst:false}).order("created_at",{ascending:false});
 if(error){console.error(error);await renderOfflineLibrary();return}
 books=data||[];
 await loadReviewSummaries();
 buildLibraryTools();drawDiscovery();const f=books.find(b=>b.is_featured)||books[0];
 if(f){$("#featured").hidden=false;$("#featured").innerHTML='<div class="featured"><span class="tag">Featured story</span>'+cover(f)+'<div><div class="meta">'+esc(f.author||"")+' · '+esc(f.genre||"")+'</div><h2>'+esc(f.title)+'</h2><p>'+esc(f.description||"")+'</p><button class="btn" data-id="'+esc(f.id)+'">Discover story</button></div></div>'}else $("#featured").hidden=true;
 drawGrid();drawRecent();await renderOfflineShelf();revealVellora(document);publishLibrary(false);if(landingFinished)finishOpeningExperience();restoreVelloraPushSubscription();
 // Refresh any already-saved offline copies after the live Library is visible.
 Promise.all(books.filter(b=>String(b.manuscript_content||"").trim()).map(async b=>{const saved=await offlineGet(b.id);if(saved&&saved._offline)await offlinePut({...b,_offline:true,offlineSavedAt:saved.offlineSavedAt})})).catch(e=>console.warn("VELLORA offline refresh:",e));
}
/* VELLORA 2.0 homepage (vellora-home.js): a read-only view of the books this
   page already loaded, plus the page's own actions. No extra book queries. */
function readNow(id){const b=books.find(x=>String(x.id)===String(id));if(!b)return;store.set("vellora.recent",[b.id,...store.get("vellora.recent",[]).filter(x=>x!==b.id)].slice(0,12));musicPause();store.set("vellora.music.playing",false);try{sessionStorage.setItem("vellora.reader.startMusic","1")}catch(_){}location.href="reader.html?id="+encodeURIComponent(b.id)}
function publishLibrary(offline){window.VelloraLibrary={books:books.slice(),reviews:reviewSummaries,offline:!!offline,db,cover,esc,progress:readingProgress,recentIds:()=>store.get("vellora.recent",[]).map(String),open:openBook,read:readNow,showGenre:g=>{genre=g;libraryVisibleCount=8;drawGrid()}};window.dispatchEvent(new CustomEvent("vellora:library",{detail:window.VelloraLibrary}))}
function openBook(id){active=books.find(b=>String(b.id)===String(id));if(!active)return;const selected=active;store.set("vellora.recent",[active.id,...store.get("vellora.recent",[]).filter(x=>x!==active.id)].slice(0,12));$("#dT").textContent=active.title;$("#dMeta").textContent=(active.author||"VELLORA")+" · "+(active.genre||"")+" · "+(active.language||"English");$("#dDesc").textContent=active.description||"";const shareStatus=$("#shareBookStatus");if(shareStatus)shareStatus.textContent="";$("#dCover").innerHTML=cover(active);renderBookRatingSummary(active.id);const publicReviews=$("#publicReviewSection");if(publicReviews)publicReviews.hidden=true;const favoriteButton=$("#favoriteBook");if(favoriteButton){favoriteButton.dataset.favId=String(active.id);favoriteButton.textContent=isFavorite(active.id)?"♥ Saved":"♡ Save";favoriteButton.setAttribute("aria-pressed",String(isFavorite(active.id)))}const readButton=$("#readBook"),offlineButton=$("#offlineBook");readButton.disabled=false;readButton.textContent="Read";readButton.hidden=!(active.pdf_path||active.manuscript_content);if(offlineButton){offlineButton.hidden=!String(active.manuscript_content||"").trim();offlineButton.textContent="Save for offline"}$("#dlg").showModal();drawRecent();if(!Object.prototype.hasOwnProperty.call(selected,"manuscript_content")&&db){readButton.hidden=false;readButton.disabled=true;readButton.textContent="Preparing…";db.from("books").select("manuscript_content").eq("id",selected.id).eq("is_published",true).maybeSingle().then(({data,error})=>{if(active!==selected)return;if(error)throw error;selected.manuscript_content=data?.manuscript_content||"";readButton.hidden=!(selected.pdf_path||selected.manuscript_content);readButton.disabled=false;readButton.textContent="Read";if(offlineButton)offlineButton.hidden=!String(selected.manuscript_content||"").trim()}).catch(error=>{if(active!==selected)return;console.warn("VELLORA manuscript fetch:",error);readButton.hidden=true;readButton.disabled=false;readButton.textContent="Read"})}}
async function shareActiveBook(){if(!active)return;const book=active,url=new URL("reader.html",location.href);url.searchParams.set("id",String(book.id));const link=url.href,title=String(book.title||"A VELLORA story").trim(),description=String(book.description||"A story waiting to be discovered.").trim(),message="Discover "+title+" on VELLORA.\n\n"+description+"\n\nRead the story: "+link,status=$("#shareBookStatus"),button=$("#shareBook");if(status)status.textContent="";if(button){button.disabled=true;button.textContent="Preparing…"}try{if(navigator.share){try{await navigator.share({title:title+" | VELLORA",text:"Discover "+title+" on VELLORA.\n\n"+description,url:link});if(status)status.textContent="Ready to share — thank you for spreading the story."}catch(error){if(error&&error.name==="AbortError")return;throw error}}else{throw new Error("Native sharing is unavailable")}}catch(error){try{if(navigator.clipboard&&navigator.clipboard.writeText){await navigator.clipboard.writeText(message)}else{const field=document.createElement("textarea");field.value=message;field.setAttribute("readonly","");field.style.position="fixed";field.style.opacity="0";document.body.append(field);field.select();const copied=document.execCommand("copy");field.remove();if(!copied)throw new Error("Clipboard copy was blocked")}if(status)status.textContent="Book message and link copied. Share it anywhere!"}catch(copyError){if(status)status.textContent="Sharing is unavailable here. Copy this link: "+link;console.warn("VELLORA share fallback:",copyError)}}finally{if(button){button.disabled=false;button.textContent="Share book"}}}
async function signed(){if(!active||!active.pdf_path)throw Error("This book has no PDF file yet.");const {data,error}=await db.storage.from("book-files").createSignedUrl(active.pdf_path,600);if(error)throw error;return data.signedUrl}

function save(){if(!pdf)return;const percent=Math.round(page/pdf.numPages*100);store.set("vellora.progress."+active.id,{page:page,total:pdf.numPages,updatedAt:Date.now()});$("#readerProgress").innerHTML='<div class="progress-copy"><span>Reading progress</span><b>'+percent+'%</b></div><div class="progress-track"><i style="width:'+percent+'%"></i></div><small>Page '+page+' of '+pdf.numPages+'</small>';const prev=store.get("vellora.progress."+active.id,{});$("#readerProgress").setAttribute("aria-label","Reading progress "+percent+" percent");}
async function draw(n,dir){
 if(!pdf||!active)return;
 const version=++drawVersion;
 if(renderTask){try{renderTask.cancel()}catch(_){}renderTask=null}
 page=Math.max(1,Math.min(pdf.numPages,n));
 const frame=$("#pageFrame"),currentPdf=pdf,currentBook=active;
 frame.classList.remove("turn-next","turn-prev");
 frame.classList.add(dir==="prev"?"turn-prev":"turn-next");
 await new Promise(r=>setTimeout(r,100));
 if(version!==drawVersion||pdf!==currentPdf)return;
 const p=await currentPdf.getPage(page);
 if(version!==drawVersion||pdf!==currentPdf)return;
 const v=p.getViewport({scale:1});
 const stage=$("#pageStage");
 const compact=window.matchMedia("(max-width:650px)").matches;
 const availableWidth=Math.max(1,Math.min(stage.clientWidth-(compact?24:112),compact?560:440));
 const availableHeight=Math.max(1,Math.min(stage.clientHeight-(compact?22:24),compact?560:640));
 const scale=Math.max(.1,Math.min(availableWidth/v.width,availableHeight/v.height,2));
 const dpr=Math.max(1,Math.min(window.devicePixelRatio||1,3));
 const vp=p.getViewport({scale:scale*dpr}),c=$("#pdfCanvas");
 const displayWidth=vp.width/dpr,displayHeight=vp.height/dpr;
 frame.style.width=displayWidth+"px";frame.style.height=displayHeight+"px";
 c.width=Math.ceil(vp.width);c.height=Math.ceil(vp.height);
 c.style.width=displayWidth+"px";c.style.height=displayHeight+"px";
 const task=p.render({canvasContext:c.getContext("2d"),viewport:vp});
 renderTask=task;
 try{await task.promise}catch(err){if(err&&err.name==="RenderingCancelledException")return;throw err}
 if(version!==drawVersion||pdf!==currentPdf)return;
 renderTask=null;
 $("#pageLabel").textContent="Page "+page+" of "+currentPdf.numPages;
 $("#pageRange").max=currentPdf.numPages;$("#pageRange").value=page;
 const marks=store.get("vellora.bookmarks."+currentBook.id,[]);
 $("#bookmarkPage").setAttribute("aria-pressed",String(marks.includes(page)));
 $("#bookmarkPage").textContent=marks.includes(page)?"◆ Saved":"Bookmark";
 const bm=$("#bookmarkSelect");
 if(bm){bm.innerHTML='<option value="">Saved bookmarks ('+marks.length+')</option>'+marks.map(n=>'<option value="'+(+n||0)+'">Page '+(+n||0)+'</option>').join("");bm.value=""}
 $("#prevPage").disabled=page<=1;$("#nextPage").disabled=page>=currentPdf.numPages;
 const atEnd=page>=currentPdf.numPages;$("#openBookReview").hidden=!atEnd;if(!atEnd)$("#bookReviewPanel").hidden=true;
 frame.classList.remove("turn-next","turn-prev");save();window.dispatchEvent(new CustomEvent("vellora:quality-context",{detail:{bookId:currentBook.id,bookTitle:currentBook.title,pageNumber:page}}));
 if(sound){try{const AC=window.AudioContext||window.webkitAudioContext;if(AC){const ac=new AC(),o=ac.createOscillator(),g=ac.createGain();o.connect(g);g.connect(ac.destination);g.gain.value=.02;o.frequency.value=500;o.start();o.stop(ac.currentTime+.07);o.onended=()=>ac.close()}}catch(_){}}
}
async function start(){try{endReviewBookId="";prepareBookReviewForm(active.id);$("#openBookReview").hidden=true;$("#bookReviewPanel").hidden=true;$("#dlg").close();$("#reader").hidden=false;$("#readerTitle").textContent=active.title;$("#soundToggle").textContent="Sound "+(sound?"on":"off");$("#readerTheme").value=document.documentElement.dataset.theme||"manuscript";await window.loadPdfJs();pdfjsLib.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";let source;if(active.pdf_path){try{source={url:await signed()}}catch(e){if(!String(active.manuscript_content||"").trim())throw e;source={data:new Uint8Array(await generatedBookPdf(active).arrayBuffer())}}}else source={data:new Uint8Array(await generatedBookPdf(active).arrayBuffer())};pdf=await pdfjsLib.getDocument(source).promise;const saved=store.get("vellora.progress."+active.id,null);page=saved?Math.max(1,Math.min(pdf.numPages,Number(saved.page)||1)):1;outline=await pdf.getOutline()||[];const sel=$("#chapterSelect");sel.innerHTML='<option value="">Page navigation</option>';async function add(items){for(const x of items){let d=x.dest;if(typeof d==="string")d=await pdf.getDestination(d);if(d){const i=await pdf.getPageIndex(d[0]),o=document.createElement("option");o.value=i+1;o.textContent=x.title;sel.append(o)}if(x.items?.length)await add(x.items)}}await add(outline);await draw(page)}catch(e){$("#reader").hidden=true;alert("Could not open this book: "+e.message)}}
$("#openBookReview").onclick=()=>{$("#bookReviewPanel").hidden=false;$("#closeBookReview").focus()};$("#closeBookReview").onclick=()=>{$("#bookReviewPanel").hidden=true;$("#openBookReview").focus()};
function reviewIdentity(){let id=store.get("vellora.reviewIdentity",null);if(!id){id=crypto.randomUUID?crypto.randomUUID():"xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==="x"?r:(r&3|8)).toString(16)});store.set("vellora.reviewIdentity",id)}return id}
function prepareBookReviewForm(bookId){const form=$("#bookReviewForm"),status=$("#bookReviewStatus"),button=$("#submitBookReview"),panel=$("#bookReviewPanel"),open=$("#openBookReview");if(!form)return;form.reset();form.hidden=false;if(button){button.disabled=false;button.textContent="Submit review"}const alreadySubmitted=!!store.get("vellora.reviewed."+bookId,false);form.hidden=alreadySubmitted;if(status)status.textContent=alreadySubmitted?"A review has already been submitted from this device for this book. You can still review other books.":"";if(panel)panel.hidden=true;if(open)open.hidden=true}

async function loadPublicBookReviews(bookId){const host=$("#publicBookReviews");if(!host||!db)return;host.innerHTML='<p class="review-muted">Loading reader reviews…</p>';try{const [{data:reviewRows,error:reviewsError},{data:summaryRows,error:summaryError}]=await Promise.all([db.rpc("get_public_book_reviews",{p_book_id:bookId,p_limit:30}),db.rpc("get_public_book_review_summaries")]);if(reviewsError)throw reviewsError;if(summaryError)throw summaryError;reviewSummaries={};(summaryRows||[]).forEach(row=>{reviewSummaries[String(row.book_id)]=row});renderBookRatingSummary(bookId);const summary=reviewSummaries[String(bookId)],counts=summary?[summary.five_star_count,summary.four_star_count,summary.three_star_count,summary.two_star_count,summary.one_star_count]:[0,0,0,0,0],total=Number(summary?.review_count)||0;const bars=counts.map((count,i)=>'<div class="review-distribution-row"><span>'+(5-i)+' ★</span><i><b style="width:'+(total?Math.round(Number(count)/total*100):0)+'%"></b></i><small>'+Number(count||0)+'</small></div>').join("");const rows=reviewRows||[];host.innerHTML=(total?'<div class="public-review-overview"><div class="public-review-average"><strong>'+Number(summary.average_rating).toFixed(1)+'</strong><span>★★★★★</span><small>'+total+' '+(total===1?"review":"reviews")+'</small></div><div class="public-review-bars">'+bars+'</div></div>':'<p class="review-muted">No approved reviews yet. Be the first to share your thoughts.</p>')+(rows.length?'<h3>Reader reviews</h3>'+rows.map(r=>'<article class="approved-review"><div class="approved-review-head"><strong>'+esc(r.display_name||"Reader")+'</strong><span aria-label="'+Number(r.rating)+' out of 5 stars">'+("★".repeat(Math.max(0,Math.min(5,Number(r.rating)|0))))+("☆".repeat(5-Math.max(0,Math.min(5,Number(r.rating)|0))))+'</span></div><p>'+esc(r.review_text)+'</p></article>').join(""):'');}catch(e){host.innerHTML='<p class="review-muted">Reader reviews are temporarily unavailable.</p>';console.warn("VELLORA public reviews:",e)}}
$("#bookReviewForm").addEventListener("submit",async e=>{e.preventDefault();if(!active||!db)return;const form=e.currentTarget,button=$("#submitBookReview"),statusEl=$("#bookReviewStatus"),fd=new FormData(form),rating=Number(fd.get("rating")),reviewText=String(fd.get("review_text")||"").trim(),displayName=String(fd.get("display_name")||"").trim()||"Reader",reflection=String(fd.get("reflection")||"").trim(),favourite=String(fd.get("favourite_character")||"").trim(),moment=String(fd.get("memorable_moment")||"").trim();if(!Number.isInteger(rating)||rating<1||rating>5||reviewText.length<10){statusEl.textContent="Please choose a star rating and write at least 10 characters.";return}if(store.get("vellora.reviewed."+active.id,false)){form.hidden=true;statusEl.textContent="A review has already been submitted from this device.";return}button.disabled=true;button.textContent="Submitting…";statusEl.textContent="Sending your review to VELLORA…";try{const {error}=await db.from("book_reviews").insert({book_id:active.id,reviewer_key:reviewIdentity(),display_name:displayName,rating,review_text:reviewText,reflection,favourite_character:favourite,memorable_moment:moment,status:"pending"});if(error)throw error;store.set("vellora.reviewed."+active.id,true);form.hidden=true;statusEl.textContent="Thank you! Your review is awaiting VELLORA admin approval. Once approved, only your name, star rating and written review will be public; your other answers stay admin-only."}catch(err){statusEl.textContent=err.code==="23505"?"A review has already been submitted from this device for this book.":"We couldn't submit your review right now. Please try again.";console.error("VELLORA review submission:",err)}finally{button.disabled=false;button.textContent="Submit review"}});
function menu(view){let h="";if(view==="menu")h='<button class="mi" data-go="library">Library</button><button class="mi" data-go="diary">My Reading Diary</button><button class="mi" data-v="settings">Settings</button><button class="mi" data-v="recent">Recently Read</button>';else{h='<button class="back" data-v="menu">Back</button>';if(view==="settings")h+='<h2>Reading theme</h2><div class="themes">'+themes.map(t=>'<button class="th" data-theme-pick="'+t[0]+'" aria-pressed="'+(document.documentElement.dataset.theme===t[0])+'"><span class="sw" style="background:'+t[3]+'"></span><span><b>'+t[1]+'</b><small>'+t[2]+'</small></span></button>').join("")+'</div><button class="mi" data-v="intro">Replay opening</button><h2 class="settings-subhead">Reading preferences</h2><button class="setting-row" data-sound-setting aria-pressed="'+sound+'"><span><b>Page-turn sound</b><small>Play a subtle sound when turning pages</small></span><strong>'+(sound?"On":"Off")+'</strong></button><h2 class="settings-subhead">Manage your reading data</h2><button class="setting-row" data-clear-recent><span><b>Clear recently read</b><small>Remove your reading history from this device</small></span><strong>Clear</strong></button><button class="setting-row" data-clear-bookmarks><span><b>Clear all bookmarks</b><small>Remove saved page bookmarks from this device</small></span><strong>Clear</strong></button>';if(view==="recent"){const r=recent();h+='<h2>Recently read</h2>'+(r.length?r.map(b=>'<button class="recent-row" data-id="'+esc(b.id)+'">'+esc(b.title)+'</button>').join(""):'<p class="empty">Books you open will appear here.</p>')}}$("#panel").innerHTML=h}
function toggle(v,view){$("#panel").classList.toggle("show",v);if($("#fab"))$("#fab").setAttribute("aria-expanded",String(v));if($("#gear"))$("#gear").setAttribute("aria-expanded",String(v&&view==="settings"));if($("#recentBtn"))$("#recentBtn").setAttribute("aria-expanded",String(v&&view==="recent"));if(v)menu(view||"menu")}
$("#manageRecent").onclick=()=>{setShelfManage("recent",!shelfManage.recent);drawRecent()};$("#manageContinue").onclick=()=>{setShelfManage("continue",!shelfManage.continue);drawRecent()};$("#manageOffline").onclick=()=>{setShelfManage("offline",!shelfManage.offline);renderOfflineShelf()};document.addEventListener("click",async e=>{const b=e.target.closest("[data-shelf-remove]");if(!b)return;e.preventDefault();e.stopPropagation();const id=String(b.dataset.shelfId),kind=b.dataset.shelfKind;if(kind==="continue"||kind==="recent"){const label=kind==="recent"?"Recently Read":"Continue Reading";if(!confirm("Remove this book from "+label+"? Your saved page progress will remain."))return;store.set("vellora.recent",store.get("vellora.recent",[]).filter(x=>String(x)!==id));drawRecent();return}if(kind==="offline"){if(!confirm("Delete this downloaded book from this device?"))return;try{await offlineDelete(id);await renderOfflineShelf()}catch(err){alert("Could not remove the offline book: "+(err.message||"Storage unavailable."))}}});$("#shareBook").addEventListener("click",shareActiveBook);$("#openPublicReviews").addEventListener("click",async()=>{if(!active)return;const panel=$("#publicReviewSection");panel.hidden=false;await loadPublicBookReviews(active.id);$("#publicReviewSection").scrollIntoView({behavior:"smooth",block:"nearest"})});$("#dClose").onclick=()=>$("#dlg").close();$("#readBook").onclick=()=>{if(!active)return;musicPause();store.set("vellora.music.playing",false);try{sessionStorage.setItem("vellora.reader.startMusic","1")}catch(_){}location.href="reader.html?id="+encodeURIComponent(active.id)};$("#offlineBook").onclick=saveActiveOffline;function closeReader(){$("#reader").hidden=true;$("#openBookReview").hidden=true;$("#bookReviewPanel").hidden=true;endReviewBookId="";drawVersion++;if(renderTask){try{renderTask.cancel()}catch(_){}renderTask=null}pdf=null}
$("#closeReader").onclick=closeReader;$("#prevPage").onclick=()=>draw(page-1,"prev");$("#nextPage").onclick=()=>draw(page+1,"next");$("#pageRange").oninput=e=>draw(+e.target.value,+e.target.value>page?"next":"prev");$("#chapterSelect").onchange=e=>e.target.value&&draw(+e.target.value,"next");$("#bookmarkSelect").onchange=e=>e.target.value&&draw(+e.target.value,+e.target.value>page?"next":"prev");$("#bookmarkPage").onclick=()=>{let marks=store.get("vellora.bookmarks."+active.id,[]);marks=marks.includes(page)?marks.filter(x=>x!==page):[...marks,page].sort((x,y)=>x-y);store.set("vellora.bookmarks."+active.id,marks);$("#bookmarkPage").setAttribute("aria-pressed",String(marks.includes(page)));$("#bookmarkPage").textContent=marks.includes(page)?"◆ Saved":"Bookmark";const bm=$("#bookmarkSelect");if(bm){bm.innerHTML='<option value="">Saved bookmarks (' +marks.length+')</option>'+marks.map(n=>'<option value="'+(+n||0)+'">Page '+(+n||0)+'</option>').join("");bm.value=""}};$("#soundToggle").onclick=()=>{sound=!sound;store.set("vellora.sound",sound);$("#soundToggle").textContent="Sound "+(sound?"on":"off")};$("#readerTheme").onchange=e=>theme(e.target.value);$("#search").oninput=()=>{libraryVisibleCount=8;drawGrid()};document.addEventListener("click",e=>{if(e.target.closest("button,a,select"))libraryClickSound()});if($("#ft"))$("#ft").onchange=()=>{libraryVisibleCount=8;drawGrid()};if($("#fl"))$("#fl").onchange=()=>{libraryVisibleCount=8;drawGrid()};if($("#fa"))$("#fa").onchange=()=>{libraryVisibleCount=8;drawGrid()};if($("#fs"))$("#fs").onchange=()=>{libraryVisibleCount=8;drawGrid()};if($("#qx"))$("#qx").onclick=()=>{$("#search").value="";drawGrid();$("#search").focus()};if($("#adv"))$("#adv").onclick=()=>{const hidden=$("#advp").hidden;$("#advp").hidden=!hidden;$("#adv").setAttribute("aria-expanded",String(hidden))};if($("#reset"))$("#reset").onclick=()=>{libraryVisibleCount=8;genre="All";showFavorites=false;$("#search").value="";$("#ft").value="";$("#fl").value="";$("#fa").value="";$("#fs").value="";drawGrid()};document.addEventListener("keydown",e=>{if(e.key==="/"&&!/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)){e.preventDefault();$("#search").focus()}});$("#libraryPagination").onclick=e=>{if(e.target.closest("[data-library-more]")){libraryVisibleCount+=8;drawGrid()}else if(e.target.closest("[data-library-less]")){libraryVisibleCount=8;drawGrid()}};$("#chips").onclick=e=>{const more=e.target.closest("[data-more-genres]");if(more){genreFiltersExpanded=!genreFiltersExpanded;drawGrid();return}const saved=e.target.closest("[data-favs]");if(saved){showFavorites=!showFavorites;libraryVisibleCount=8;drawGrid();return}const chip=e.target.closest("[data-g]");if(chip){genre=chip.dataset.g;libraryVisibleCount=8;drawGrid()}};document.addEventListener("click",e=>{const b=e.target.closest("[data-genre-tile]");if(b){genre=b.dataset.genreTile;$("#library").scrollIntoView({behavior:"smooth"});drawGrid()}});document.addEventListener("click",e=>{const b=e.target.closest("[data-fav-id]");if(!b)return;const id=String(b.dataset.favId),ids=new Set(favoriteIds());if(ids.has(id))ids.delete(id);else ids.add(id);store.set("vellora.favorites",[...ids]);drawGrid();drawRecent();drawDiscovery();if(active&&String(active.id)===id){const modal=$("#favoriteBook"),saved=ids.has(id);if(modal){modal.textContent=saved?"♥ Saved":"♡ Save";modal.setAttribute("aria-pressed",String(saved))}}});document.addEventListener("click",e=>{const b=e.target.closest("[data-id]");if(b)openBook(b.dataset.id)});if($("#fab"))$("#fab").onclick=()=>toggle(!$("#panel").classList.contains("show"),"menu");if($("#gear"))$("#gear").onclick=()=>toggle(!$("#panel").classList.contains("show"),"settings");if($("#recentBtn"))$("#recentBtn").onclick=()=>toggle(!$("#panel").classList.contains("show"),"recent");$("#panel").onclick=e=>{const b=e.target.closest("button");if(!b)return;if(b.dataset.v==="intro"){toggle(false);showLanding();return}if(b.dataset.v){menu(b.dataset.v);return}if(b.dataset.go){toggle(false);$(b.dataset.go==="diary"?"#readingDiary":"#library").scrollIntoView({behavior:"smooth"});return}if(b.dataset.themePick){theme(b.dataset.themePick);menu("settings");return}if(b.hasAttribute("data-sound-setting")){sound=!sound;store.set("vellora.sound",sound);menu("settings");return}if(b.hasAttribute("data-clear-recent")){if(confirm("Clear your recently read list on this device?")){store.set("vellora.recent",[]);drawRecent();menu("settings")}return}if(b.hasAttribute("data-clear-bookmarks")){if(confirm("Clear all saved bookmarks on this device?")){for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k&&k.startsWith("vellora.bookmarks."))localStorage.removeItem(k)}if(active&&pdf)draw(page);menu("settings")}return}if(b.dataset.id)toggle(false)};document.addEventListener("click",e=>{if(!e.target.closest("#panel,#fab,#gear,#recentBtn"))toggle(false)});document.addEventListener("keydown",e=>{if(!$("#reader").hidden){if(e.key==="ArrowRight")draw(page+1,"next");if(e.key==="ArrowLeft")draw(page-1,"prev");if(e.key==="Escape")closeReader()}else if(e.key==="Escape")toggle(false)});let x=0,y=0;$("#pageStage").addEventListener("touchstart",e=>{x=e.changedTouches[0].screenX;y=e.changedTouches[0].screenY},{passive:true});$("#pageStage").addEventListener("touchend",e=>{const dx=e.changedTouches[0].screenX-x,dy=e.changedTouches[0].screenY-y;if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.2)draw(page+(dx<0?1:-1),dx<0?"next":"prev")},{passive:true});
 load();
})();
/* Series view: loaded here so the page markup stays untouched. */
(function(){if(!document.getElementById("dlg"))return;var s=document.createElement("script");s.src="vellora-series.js?v=20261229-series1";s.defer=true;document.head.appendChild(s)})();
