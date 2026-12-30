"use strict";
const CACHE="vellora-app-shell-v89",BASE="/vellora/";
const SHELL=[BASE,BASE+"index.html",BASE+"reader.html",BASE+"submit.html",BASE+"manifest.webmanifest",BASE+"styles.css",BASE+"vellora-string.css",BASE+"vellora-string.js",BASE+"config.js",BASE+"app.js",BASE+"reading-diary.js",BASE+"reading-diary.css",BASE+"author-letters.js",BASE+"author-letters.css",BASE+"analytics-queue.js",BASE+"reading-analytics.js",BASE+"book-quality.js",BASE+"book-quality.css",BASE+"icons/vellora-192.png",BASE+"icons/vellora-64.png",BASE+"icons/vellora-mark-64.png",BASE+"icons/vellora-mark-128.png",BASE+"vellora-covers.css",BASE+"vellora-ecosystem.css",BASE+"vellora-ecosystem.js",BASE+"vellora-pdf.js",BASE+"vellora-pdf.css",BASE+"vellora-liquid.css",BASE+"vellora-liquid.js",BASE+"vellora-intro.css",BASE+"vellora-intro.js",BASE+"vellora-organise.css",BASE+"vellora-organise.js",BASE+"vellora-studio.css",BASE+"vellora-home.js",BASE+"reader-studio.css",BASE+"reader-moods.css",BASE+"reader-focus.css",BASE+"author-studio.css",BASE+"author-studio.js",BASE+"suggest-title.css",BASE+"suggest-title.js",BASE+"vellora-series.js",BASE+"vellora-design2.css",BASE+"vellora-grand.js",BASE+"vellora-safety.js",BASE+"vellora-badges.js",BASE+"vellora-spotlight.js",BASE+"vellora-spotlight.css"];
const STATIC_ORIGINS=new Set(["https://cdn.jsdelivr.net","https://cdnjs.cloudflare.com","https://fonts.googleapis.com","https://fonts.gstatic.com","https://sfxmint.com"]);
self.addEventListener("install",e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await Promise.allSettled(SHELL.map(u=>c.add(u)));await self.skipWaiting()})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{const k=await caches.keys();await Promise.all(k.filter(x=>x.startsWith("vellora-app-shell-")&&x!==CACHE).map(x=>caches.delete(x)));await self.clients.claim()})()));
async function netFirst(req,fb){const c=await caches.open(CACHE);try{const r=await fetch(req);if(r&&r.ok)c.put(req,r.clone());return r}catch(_){return(await c.match(req,{ignoreSearch:true}))||(fb?await c.match(fb):null)||Response.error()}}
async function cacheFirst(req){const c=await caches.open(CACHE),h=await c.match(req);if(h)return h;const r=await fetch(req);if(r&&r.ok)c.put(req,r.clone());return r}
self.addEventListener("fetch",e=>{const q=e.request;if(q.method!=="GET")return;const u=new URL(q.url);if(u.origin!==self.location.origin){if(STATIC_ORIGINS.has(u.origin))e.respondWith(netFirst(q).catch(()=>Response.error()));return}if(!u.pathname.startsWith(BASE)||u.pathname.startsWith(BASE+"admin-app/"))return;if(q.mode==="navigate"){const fb=u.pathname.endsWith("/reader.html")?BASE+"reader.html":u.pathname.endsWith("/submit.html")?BASE+"submit.html":BASE+"index.html";e.respondWith(netFirst(q,fb));return}if(/\.(css|js|svg|png|webp|jpe?g|woff2?|webmanifest)$/i.test(u.pathname))e.respondWith(netFirst(q).catch(()=>Response.error()))});

self.addEventListener("push",event=>{
 let payload={};try{payload=event.data?event.data.json():{}}catch(_){}
 const title=String(payload.title||"Your new book is ready! 📚");
 const options={body:String(payload.body||"A new story has arrived in the VELLORA Library. Tap here to start reading!"),icon:"/vellora/icons/vellora-192.png",badge:"/vellora/icons/vellora-64.png",tag:payload.kind==="test"?"vellora-test":"vellora-book-"+String(payload.bookId||Date.now()),renotify:true,vibrate:[120,60,120],timestamp:Date.now(),data:{url:String(payload.url||"/vellora/")},actions:payload.kind==="test"?[]:[{action:"read",title:"Read now"},{action:"later",title:"Later"}]};
 /* a cover picture, only when the server sends a secure image address */
 if(typeof payload.image==="string"&&/^https:\/\//.test(payload.image))options.image=payload.image;
 if(payload.kind==="test"){event.waitUntil(self.registration.showNotification(title,options));return}
 // Keep a copy in this device's in-app inbox (the bell), then tell any open VELLORA tab.
 const item={id:"push-"+String(payload.bookId||"")+"-"+Date.now(),kind:"push",title:title.slice(0,140),body:options.body.slice(0,300),url:options.data.url,bookId:payload.bookId?String(payload.bookId):"",at:Date.now()};
 event.waitUntil(Promise.all([
  self.registration.showNotification(title,options),
  inboxAdd(item).then(()=>self.clients.matchAll({type:"window",includeUncontrolled:true})).then(list=>list.forEach(c=>c.postMessage({type:"vellora:inbox",item}))).catch(()=>{})
 ]));
});

/* Device-local inbox for received pushes (IndexedDB, read by vellora-ecosystem.js). */
function inboxDb(){return new Promise((ok,fail)=>{const r=indexedDB.open("vellora-inbox",1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains("items"))r.result.createObjectStore("items",{keyPath:"id"})};r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)})}
function inboxAdd(item){return inboxDb().then(db=>new Promise((ok,fail)=>{const tx=db.transaction("items","readwrite"),st=tx.objectStore("items");st.put(item);
 // keep the newest 60
 const all=st.getAll();all.onsuccess=()=>{const rows=(all.result||[]).sort((a,b)=>b.at-a.at);rows.slice(60).forEach(r=>st.delete(r.id))};
 tx.oncomplete=()=>{db.close();ok()};tx.onerror=()=>{db.close();fail(tx.error)}}))}

/* The browser replaced this device's push address: save the new one, or the next book would never arrive. */
self.addEventListener("pushsubscriptionchange",event=>{
 event.waitUntil((async()=>{
  const old=event.oldSubscription||null,key=old?.options?.applicationServerKey||PUSH_KEY();
  const sub=event.newSubscription||await self.registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
  const send=body=>fetch(PUSH_API,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  await send({action:"subscribe",subscription:sub.toJSON()});
  if(old&&old.endpoint!==sub.endpoint)await send({action:"unsubscribe",endpoint:old.endpoint}).catch(()=>{});
 })());
});
const PUSH_API="https://egyrlxgpgkflcejtgvvc.supabase.co/functions/v1/vellora-push";
function PUSH_KEY(){const k="BMP43Apish_UsJ34CYy2hiTgFx8LwzuDTeOL1_RSH_LSEGPiOkyGF0-BXNzsNwxzYXolJk-LAGCv1_gC-RQ3Ptw",raw=atob((k+"=".repeat((4-k.length%4)%4)).replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from(raw,c=>c.charCodeAt(0))}

self.addEventListener("notificationclick",event=>{
 event.notification.close();
 // "Later": the book stays unread in the bell (it was saved to the inbox when it arrived).
 if(event.action==="later")return;
 const base=new URL(BASE,self.location.origin);
 let target;
 try{target=new URL(String(event.notification.data?.url||BASE),base)}catch(_){target=base}
 // Notifications may only navigate within VELLORA's own installed-app scope.
 if(target.origin!==self.location.origin||!target.pathname.startsWith(BASE))target=base;
 event.waitUntil((async()=>{
  // Prefer the PWA launch route. The manifest's launch_handler uses
  // navigate-existing, so an installed VELLORA app is reused instead of
  // opening a separate Chrome tab whenever the browser supports it.
  try{
   const opened=await self.clients.openWindow(target.href);
   if(opened){await opened.focus();return}
  }catch(_){}
  // Graceful fallback for browsers that cannot open a window from a
  // notification action: navigate and focus an existing VELLORA window.
  const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
  const existing=windows.find(client=>{
   try{const url=new URL(client.url);return url.origin===self.location.origin&&url.pathname.startsWith(BASE)}catch(_){return false}
  });
  if(existing){await existing.navigate(target.href);return existing.focus()}
 })());
});

/* Best-effort Background Sync for the durable analytics outbox.
   Page-side online/visibility retries remain the compatibility fallback. */
self.addEventListener("sync",event=>{
 if(event.tag==="vellora-analytics-sync")event.waitUntil(flushVelloraAnalytics());
});
function openVelloraAnalyticsDb(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open("vellora-analytics-outbox",1);
  req.onupgradeneeded=()=>{const d=req.result;if(!d.objectStoreNames.contains("events")){const s=d.createObjectStore("events",{keyPath:"id"});s.createIndex("createdAt","createdAt")}};
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
}
async function flushVelloraAnalytics(){
 const d=await openVelloraAnalyticsDb();
 async function removeIfUnchanged(item){
  await new Promise((resolve,reject)=>{
   const tx=d.transaction("events","readwrite"),store=tx.objectStore("events"),req=store.get(item.id);
   req.onsuccess=()=>{const current=req.result;if(current&&current.updatedAt===item.updatedAt)store.delete(item.id)};
   tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
  });
 }
 async function retryIfUnchanged(item,status){
  await new Promise((resolve,reject)=>{
   const tx=d.transaction("events","readwrite"),store=tx.objectStore("events"),req=store.get(item.id);
   req.onsuccess=()=>{
    const current=req.result;
    if(!current||current.updatedAt!==item.updatedAt)return;
    current.attempts=(current.attempts||0)+1;
    if(status!=null)current.lastStatus=status;
    current.nextAttemptAt=Date.now()+Math.min(status===429||status>=500?86400000:3600000,2000*Math.pow(2,Math.min(current.attempts,15)));
    current.updatedAt=Date.now();
    store.put(current);
   };
   tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
  });
 }
 try{
  const rows=await new Promise((resolve,reject)=>{const r=d.transaction("events","readonly").objectStore("events").getAll();r.onsuccess=()=>resolve(r.result||[]);r.onerror=()=>reject(r.error)});
  for(const item of rows.sort((a,b)=>a.createdAt-b.createdAt)){
   if(item.nextAttemptAt>Date.now())continue;
   try{
    const res=await fetch(item.endpoint,{method:"POST",headers:{"Content-Type":"application/json",apikey:item.key},body:JSON.stringify(item.payload),credentials:"omit",referrerPolicy:"no-referrer"});
    let body={};try{body=await res.json()}catch(_){}
    if(res.ok&&body.accepted!==false)await removeIfUnchanged(item);
    else await retryIfUnchanged(item,res.status);
    if(res.status===429||res.status>=500)break;
   }catch(error){
    await retryIfUnchanged(item,null);
    throw error;
   }
  }
 }finally{d.close()}
}
