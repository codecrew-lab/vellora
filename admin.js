(function(){
"use strict";
const API="https://egyrlxgpgkflcejtgvvc.supabase.co/functions/v1/vellora-admin-", $=s=>document.querySelector(s), SESSION_KEY="vellora.admin.session.v1";
let sessionToken="",editingId=null,editingSubmissionId=null,bookCache=[],submissionCache=[],bookReviewCache=[],seriesCache=[];
/* Never leave the Admin Hub as an empty manuscript shell after a startup error. */
function recoverAdminScreen(message){
 const login=$("#loginPanel"),dashboard=$("#dashboard");
 if(login&&dashboard){
  login.classList.remove("admin-hidden");dashboard.classList.add("admin-hidden");
  const statusBox=$("#loginStatus");
  if(statusBox)status(statusBox,message||"The Admin Hub could not finish loading. Please sign in again.","error");
 }
}
window.addEventListener("error",event=>{
 if(event.filename&&/admin\.js|vellora-motion\.js/.test(event.filename))recoverAdminScreen("The Admin Hub encountered a loading error. Please refresh and sign in again.");
});
window.addEventListener("unhandledrejection",event=>{console.error("VELLORA Admin Hub startup:",event.reason)});

const THOUGHT_BREAK="[[VELLORA_THOUGHT_PAGE_BREAK]]";
let activeCreationMode="normal";
const thoughtMode=()=>activeCreationMode==="thought";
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
for(const raw of String(manuscript).replaceAll("\r","").split("\n\n")){let b=raw.trim();const writerMarker=b.match(/^\[\[VELLORA_THOUGHT_PAGE_WRITER:.*?\]\]\n?/);if(writerMarker)b=b.slice(writerMarker[0].length).trim();if(!b)continue;if(b===THOUGHT_BREAK){if(body.trim())pages.push(footer(body,n++));body="";y=785;continue;}let ch=b.startsWith("# "),sec=b.startsWith("## "),txt=b.replace(/^#{1,2}\s*/,""),sz=ch?34:sec?28:22,lh=ch?44:sec?36:30,ls=wrap(txt,ch?25:sec?32:42),gap=ch?26:sec?20:18;if(ch){y-=10;if(y<100)next();body+="0.65 0.52 0.34 RG 0.7 w 65 "+y+" m 530 "+y+" l S\n"}const font=ch||sec?"/F2":"/F1";body+="BT "+font+" "+sz+" Tf 0.06 0.05 0.04 rg\n";for(const line of ls){if(y<65+lh){body+="ET\n";next();body+="BT "+font+" "+sz+" Tf 0.06 0.05 0.04 rg\n"}body+="1 0 0 1 65 "+y+" Tm ("+esc(line)+") Tj\n";y-=lh}body+="ET\n";y-=gap}
if(body.trim())pages.push(footer(body,n));
let o=[];o[1]="<< /Type /Catalog /Pages 2 0 R >>";o[3]="<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";o[4]="<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>";o[5]="<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Oblique >>";let kids=[];
pages.forEach((s,i)=>{let p=6+i*2,q=p+1;kids.push(p+" 0 R");o[p]="<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents "+q+" 0 R >>";o[q]="<< /Length "+s.length+" >>\nstream\n"+s+"\nendstream"});
o[2]="<< /Type /Pages /Kids ["+kids.join(" ")+"] /Count "+pages.length+" >>";let out="%PDF-1.4\n",off=[0];for(let i=1;i<o.length;i++){off[i]=out.length;out+=i+" 0 obj\n"+o[i]+"\nendobj\n"}let x=out.length;out+="xref\n0 "+o.length+"\n0000000000 65535 f \n";for(let i=1;i<o.length;i++)out+=String(off[i]).padStart(10,"0")+" 00000 n \n";out+="trailer\n<< /Size "+o.length+" /Root 1 0 R /Info << /Title ("+esc(title)+") /Author ("+esc(author)+") /Creator (VELLORA Editions) >> >>\nstartxref\n"+x+"\n%%EOF";return new Blob([out],{type:"application/pdf"});
}
function status(el,msg,kind){el.textContent=msg;el.className="admin-status"+(kind?" "+kind:"")}
function lock(){sessionToken="";try{localStorage.removeItem(SESSION_KEY)}catch(_){}$("#loginPanel").classList.remove("admin-hidden");$("#dashboard").classList.add("admin-hidden");$("#loginForm").reset()}
function unlock(token){sessionToken=token;$("#loginPanel").classList.add("admin-hidden");$("#dashboard").classList.remove("admin-hidden");status($("#adminStatus"),"Private publishing workspace unlocked. Session valid for 7 days.","success");loadSeries().then(loadBooks);loadSubmissions();loadBookReviews();loadQualityReports();loadSuggestions()}
async function callApi(body,token){const headers={};if(token)headers["X-Vellora-Admin-Session"]=token;const isForm=body instanceof FormData;if(!isForm)headers["Content-Type"]="application/json";const response=await fetch(API,{method:"POST",headers,body:isForm?body:JSON.stringify(body)});let data={};try{data=await response.json()}catch(_){}if(!response.ok){const err=new Error(data.error||"The request could not be completed.");err.status=response.status;throw err}return data}
async function restore(){let s;try{s=JSON.parse(localStorage.getItem(SESSION_KEY)||"null")}catch(_){}if(!s||!s.token||!s.expiresAt||s.expiresAt<=Date.now()){lock();return}unlock(s.token);try{const renewed=await callApi({action:"verify"},s.token);const saved={token:renewed.token||s.token,expiresAt:Number(renewed.expiresAt)||s.expiresAt};sessionToken=saved.token;localStorage.setItem(SESSION_KEY,JSON.stringify(saved));status($("#adminStatus"),"Admin Hub unlocked on this device. Your 7-day sign-in is renewed while you use it.","success")}catch(err){if(err.status===401||err.status===403){lock();return}status($("#adminStatus"),"Your saved sign-in is kept on this device. Reconnecting to the admin service…","error")}}
function expireAdminSession(message){lock();status($("#loginStatus"),message||"Your admin session is invalid or expired. Please sign in again.","error")}
$("#loginForm").addEventListener("submit",async e=>{
 e.preventDefault();
 const form=e.currentTarget,f=new FormData(form),loginStatus=$("#loginStatus"),submit=form.querySelector('button[type="submit"]');
 if(submit)submit.disabled=true;
 status(loginStatus,"Verifying access…");
 try{
  const r=await callApi({action:"login",loginCode:String(f.get("loginCode")||""),secretCode:String(f.get("secretCode")||"")});
  const expiresAt=Number(r&&r.expiresAt);
  if(!r||typeof r.token!=="string"||!r.token.trim()||!Number.isFinite(expiresAt)||expiresAt<=Date.now())throw new Error("The server did not return a valid admin session. Please try again.");
  await callApi({action:"verify"},r.token);
  localStorage.setItem(SESSION_KEY,JSON.stringify({token:r.token,expiresAt}));
  unlock(r.token);
  form.reset();
 }catch(err){
  status(loginStatus,err&&err.message?err.message:"Unable to sign in. Please try again.","error");
 }finally{
  if(submit)submit.disabled=false;
 }
});
$("#signOut").addEventListener("click",lock);

/* Structured chapter and part editor. Stored as the existing markdown manuscript format. */
let studioParts=[],studioThoughts=[];
const defaultStudio=()=>[{title:"Part I",chapters:[{title:"Chapter 1",content:""}]}];
const defaultThoughts=()=>[{content:""}];
function countStudioWords(){const entries=thoughtMode()?studioThoughts:studioParts.flatMap(p=>p.chapters);return entries.reduce((n,item)=>n+((item.content.trim().match(/\S+/g)||[]).length),0)}
function updateStudioStats(){const words=countStudioWords();if(thoughtMode()){$("#studioStats").textContent=studioThoughts.length+" page"+(studioThoughts.length===1?"":"s")+" · "+words.toLocaleString()+" words";return}const parts=studioParts.length,chapters=studioParts.reduce((n,p)=>n+p.chapters.length,0);$("#studioStats").textContent=parts+" part"+(parts===1?"":"s")+" · "+chapters+" chapter"+(chapters===1?"":"s")+" · "+words.toLocaleString()+" words"}
function renderStudio(){
const host=$("#studioParts");
if(thoughtMode()){
 $("#bookStudioHeading").textContent="Write your thoughts, page by page";
 const intro=$(".studio-heading p");if(intro)intro.textContent="Each entry becomes one separate reader page. No chapters or parts.";
 $("#addBookPart").hidden=true;
 host.innerHTML=studioThoughts.map((thought,i)=>'<article class="studio-chapter thought-editor-card"><div class="studio-chapter-head"><label><span>PAGE '+(i+1)+'</span></label><div class="studio-actions"><button type="button" data-thought-up="'+i+'" '+(i===0?'disabled':'')+'>↑</button><button type="button" data-thought-down="'+i+'" '+(i===studioThoughts.length-1?'disabled':'')+'>↓</button><button type="button" class="studio-remove" data-thought-remove="'+i+'" '+(studioThoughts.length===1?'disabled':'')+'>Remove page</button></div></div><label class="thought-writer-field">Writer name for this page (optional)<input type="text" data-thought-writer="'+i+'" maxlength="160" value="'+escapeHtml(thought.writer||"")+'" placeholder="Enter writer name"></label><textarea data-thought-content="'+i+'" rows="10" maxlength="1500000" placeholder="Write one thought or moment for this page…">'+escapeHtml(thought.content)+'</textarea><div class="studio-chapter-foot"><span>'+((thought.content.trim().match(/\S+/g)||[]).length).toLocaleString()+' words</span><span>One thought · One page</span></div></article>').join("")+'<button type="button" class="studio-add-chapter" id="addThoughtPage">＋ Add another thought page</button>';
 updateStudioStats();return;
}
 $("#addBookPart").hidden=false;
 $("#bookStudioHeading").textContent="Build your manuscript";
 const intro=$(".studio-heading p");if(intro)intro.textContent="Write one chapter at a time. Each chapter has its own spacious editor, and you can organise chapters into parts.";
host.innerHTML=studioParts.map((part,pi)=>'<section class="studio-part" data-part-index="'+pi+'"><header class="studio-part-head"><div class="studio-part-title"><span class="studio-index">PART '+String(pi+1).padStart(2,"0")+'</span><input type="text" maxlength="100" aria-label="Part '+(pi+1)+' title" data-part-title="'+pi+'" value="'+escapeHtml(part.title)+'" placeholder="Part title"></div><div class="studio-actions"><button type="button" data-part-up="'+pi+'" aria-label="Move part up" '+(pi===0?'disabled':'')+'>↑</button><button type="button" data-part-down="'+pi+'" aria-label="Move part down" '+(pi===studioParts.length-1?'disabled':'')+'>↓</button><button type="button" data-part-remove="'+pi+'" class="studio-remove" '+(studioParts.length===1?'disabled':'')+'>Remove part</button></div></header><div class="studio-chapters">'+part.chapters.map((ch,ci)=>'<article class="studio-chapter" data-chapter-index="'+ci+'"><div class="studio-chapter-head"><label><span>CHAPTER '+(ci+1)+'</span><input type="text" maxlength="160" data-chapter-title="'+pi+':'+ci+'" value="'+escapeHtml(ch.title)+'" placeholder="Enter chapter title"></label><div class="studio-actions"><button type="button" data-chapter-up="'+pi+':'+ci+'" aria-label="Move chapter up" '+(ci===0?'disabled':'')+'>↑</button><button type="button" data-chapter-down="'+pi+':'+ci+'" aria-label="Move chapter down" '+(ci===part.chapters.length-1?'disabled':'')+'>↓</button><button type="button" data-chapter-remove="'+pi+':'+ci+'" class="studio-remove" '+(part.chapters.length===1?'disabled':'')+'>Remove</button></div></div><textarea data-chapter-content="'+pi+':'+ci+'" rows="18" maxlength="1500000" placeholder="Start writing this chapter here…&#10;&#10;Use blank lines to separate paragraphs. You can use ## for a section heading.">'+escapeHtml(ch.content)+'</textarea><div class="studio-chapter-foot"><span>'+((ch.content.trim().match(/\S+/g)||[]).length).toLocaleString()+' words</span><span>Large writing area · Auto-counted</span></div></article>').join("")+'</div><button type="button" class="studio-add-chapter" data-add-chapter="'+pi+'">＋ Add chapter to '+escapeHtml(part.title||("Part "+(pi+1)))+'</button></section>').join("");
updateStudioStats();
}
function captureStudio(){
if(thoughtMode()){
 $("#studioParts").querySelectorAll("[data-thought-content]").forEach(el=>{const i=Number(el.dataset.thoughtContent);if(studioThoughts[i])studioThoughts[i].content=el.value});$("#studioParts").querySelectorAll("[data-thought-writer]").forEach(el=>{const i=Number(el.dataset.thoughtWriter);if(studioThoughts[i])studioThoughts[i].writer=el.value});
 return;
}
$("#studioParts").querySelectorAll("[data-part-title]").forEach(el=>{const p=Number(el.dataset.partTitle);if(studioParts[p])studioParts[p].title=el.value});
$("#studioParts").querySelectorAll("[data-chapter-title]").forEach(el=>{const [p,c]=el.dataset.chapterTitle.split(":").map(Number);if(studioParts[p]?.chapters[c])studioParts[p].chapters[c].title=el.value});
$("#studioParts").querySelectorAll("[data-chapter-content]").forEach(el=>{const [p,c]=el.dataset.chapterContent.split(":").map(Number);if(studioParts[p]?.chapters[c])studioParts[p].chapters[c].content=el.value});
}
function serializeStudio(){
captureStudio();
if(thoughtMode())return THOUGHT_BREAK+"\n\n"+studioThoughts.map(item=>{const content=item.content.trim();if(!content)return "";const writer=String(item.writer||"").trim();const marker=writer?"[[VELLORA_THOUGHT_PAGE_WRITER:"+encodeURIComponent(writer)+"]]\n":"";return marker+content}).filter(Boolean).join("\n\n"+THOUGHT_BREAK+"\n\n");
return studioParts.flatMap((part,pi)=>[
"## "+(part.title.trim()||("Part "+(pi+1))),
...part.chapters.map((ch,ci)=>"# "+(ch.title.trim()||("Chapter "+(ci+1)))+"\n\n"+ch.content.trim()+(thoughtMode()?"\n\n[[VELLORA_THOUGHT_PAGE_BREAK]]":""))
]).filter(s=>s.trim().length>0).join("\n\n");
}
function syncStudioToManuscript(){const value=serializeStudio();$("#manuscriptContentStore").value=value;return value}
function resetBookStudio(){activeCreationMode="normal";studioParts=defaultStudio();studioThoughts=defaultThoughts();renderStudio();$("#manuscriptContentStore").value="";$("#bookForm").hidden=true;}
function loadManuscriptIntoStudio(source){
const text=String(source||"").replace(/\r\n?/g,"\n").trim();
activeCreationMode=text.includes(THOUGHT_BREAK)?"thought":"normal";
if(!text){studioParts=defaultStudio();studioThoughts=defaultThoughts();renderStudio();$("#manuscriptContentStore").value="";return}
if(thoughtMode()){
 studioThoughts=text.split(THOUGHT_BREAK).map(block=>{const marker=block.match(/^\s*\[\[VELLORA_THOUGHT_PAGE_WRITER:(.*?)\]\]\s*\n/);let writer="";if(marker){try{writer=decodeURIComponent(marker[1])}catch(_){writer=""};block=block.slice(marker[0].length)}const lines=block.split("\n");const content=lines.filter(line=>!/^##\s+Part\s+/i.test(line.trim())&&!/^#\s+Thought\s+/i.test(line.trim())).join("\n").trim();return content?{content,writer}:{content:"",writer}}).filter(item=>item.content);
 if(!studioThoughts.length)studioThoughts=defaultThoughts();
 renderStudio();syncStudioToManuscript();return;
}
const parts=[];let currentPart=null,currentChapter=null;
const flushChapter=()=>{if(currentChapter&&currentPart)currentPart.chapters.push(currentChapter);currentChapter=null};
const ensurePart=title=>{if(!currentPart||currentPart.title!==title){currentPart={title,chapters:[]};parts.push(currentPart)}};
for(const line of text.split("\n")){
if(line.trim()===THOUGHT_BREAK)continue;
const partMatch=line.match(/^##\s+(Part\s+.+)$/i);
const chapterMatch=line.match(/^#\s+(.+)$/);
if(partMatch){flushChapter();ensurePart(partMatch[1].trim());continue}
if(chapterMatch){
flushChapter();
const heading=chapterMatch[1].trim(),combined=heading.match(/^(Part\s+.+?)\s+[—-]\s+(.+)$/i);
if(combined){ensurePart(combined[1].trim());currentChapter={title:combined[2].trim(),lines:[]}}
else{if(!currentPart)ensurePart("Part I");currentChapter={title:heading,lines:[]}}
}else if(currentChapter)currentChapter.lines.push(line);
else if(line.trim()){if(!currentPart)ensurePart("Part I");currentChapter={title:"Chapter 1",lines:[line]}}
}
flushChapter();
studioParts=parts.length?parts:defaultStudio();
studioParts.forEach(p=>{if(!p.chapters.length)p.chapters.push({title:"Chapter 1",lines:[]})});
studioParts=studioParts.map(p=>({...p,chapters:p.chapters.map(c=>({title:c.title,content:(c.lines||[]).join("\n").trim()}))}));
renderStudio();syncStudioToManuscript();
}
document.querySelectorAll("[data-open-creation]").forEach(button=>button.addEventListener("click",()=>{activeCreationMode=button.dataset.openCreation;studioThoughts=defaultThoughts();studioParts=defaultStudio();$("#bookForm").hidden=false;$("#bookFormHeading").textContent=activeCreationMode==="thought"?"Create a Thought Collection Book":"Create a Normal Book";renderStudio();$("#bookForm").scrollIntoView({behavior:"smooth",block:"start"});}));
$("#studioParts").addEventListener("input",e=>{
const el=e.target;
if(el.matches("[data-thought-writer]")){const i=Number(el.dataset.thoughtWriter);if(studioThoughts[i])studioThoughts[i].writer=el.value;return}if(el.matches("[data-thought-content]")){const i=Number(el.dataset.thoughtContent);if(studioThoughts[i])studioThoughts[i].content=el.value;const card=el.closest(".studio-chapter");card.querySelector(".studio-chapter-foot span").textContent=((el.value.trim().match(/\S+/g)||[]).length).toLocaleString()+" words";updateStudioStats();return}
if(el.matches("[data-part-title]")){const p=Number(el.dataset.partTitle);if(studioParts[p])studioParts[p].title=el.value}
if(el.matches("[data-chapter-title]")){const [p,c]=el.dataset.chapterTitle.split(":").map(Number);if(studioParts[p]?.chapters[c])studioParts[p].chapters[c].title=el.value}
if(el.matches("[data-chapter-content]")){const [p,c]=el.dataset.chapterContent.split(":").map(Number);if(studioParts[p]?.chapters[c])studioParts[p].chapters[c].content=el.value;const card=el.closest(".studio-chapter");const words=(el.value.trim().match(/\S+/g)||[]).length;card.querySelector(".studio-chapter-foot span").textContent=words.toLocaleString()+" words"}
updateStudioStats();
});
$("#studioParts").addEventListener("click",e=>{
const b=e.target.closest("button");if(!b)return;
if(b.id==="addThoughtPage"){captureStudio();studioThoughts.push({content:""});renderStudio();$("#studioParts .thought-editor-card:last-of-type textarea").focus();return}
if(b.dataset.thoughtUp!==undefined||b.dataset.thoughtDown!==undefined||b.dataset.thoughtRemove!==undefined){captureStudio();const i=Number(b.dataset.thoughtUp??b.dataset.thoughtDown??b.dataset.thoughtRemove);if(b.dataset.thoughtUp!==undefined&&i>0)[studioThoughts[i-1],studioThoughts[i]]=[studioThoughts[i],studioThoughts[i-1]];else if(b.dataset.thoughtDown!==undefined&&i<studioThoughts.length-1)[studioThoughts[i+1],studioThoughts[i]]=[studioThoughts[i],studioThoughts[i+1]];else if(b.dataset.thoughtRemove!==undefined&&studioThoughts.length>1)studioThoughts.splice(i,1);renderStudio();return}
captureStudio();
const move=(arr,from,to)=>{if(to<0||to>=arr.length)return;const [item]=arr.splice(from,1);arr.splice(to,0,item)};
if(b.dataset.addChapter!==undefined){const p=Number(b.dataset.addChapter);studioParts[p].chapters.push({title:(thoughtMode()?"Thought ":"Chapter ")+(studioParts[p].chapters.length+1),content:""})}
else if(b.dataset.partUp!==undefined)move(studioParts,Number(b.dataset.partUp),Number(b.dataset.partUp)-1);
else if(b.dataset.partDown!==undefined)move(studioParts,Number(b.dataset.partDown),Number(b.dataset.partDown)+1);
else if(b.dataset.partRemove!==undefined){const p=Number(b.dataset.partRemove);if(studioParts.length>1&&confirm("Remove this part and all its chapters?"))studioParts.splice(p,1)}
else if(b.dataset.chapterUp!==undefined){const [p,c]=b.dataset.chapterUp.split(":").map(Number);move(studioParts[p].chapters,c,c-1)}
else if(b.dataset.chapterDown!==undefined){const [p,c]=b.dataset.chapterDown.split(":").map(Number);move(studioParts[p].chapters,c,c+1)}
else if(b.dataset.chapterRemove!==undefined){const [p,c]=b.dataset.chapterRemove.split(":").map(Number);if(studioParts[p].chapters.length>1&&confirm("Remove this chapter and its writing?"))studioParts[p].chapters.splice(c,1)}
else return;
renderStudio();
});
$("#addBookPart").addEventListener("click",()=>{if(thoughtMode())return;captureStudio();studioParts.push({title:"Part "+["I","II","III","IV","V","VI","VII","VIII","IX","X"][studioParts.length]||("Part "+(studioParts.length+1)),chapters:[{title:"Chapter 1",content:""}]});renderStudio();$("#studioParts .studio-part:last-child").scrollIntoView({behavior:"smooth",block:"center"})});
resetBookStudio();
let previewObjectUrl="";
function closeBookPreview(){const dialog=$("#bookPreviewDialog");if(dialog.open)dialog.close();$("#bookPreviewFrame").src="about:blank";if(previewObjectUrl){URL.revokeObjectURL(previewObjectUrl);previewObjectUrl="";}}
let readerPreviewWindow=null;
window.addEventListener("message",event=>{
if(event.origin!==location.origin||event.source!==readerPreviewWindow||event.data?.type!=="vellora-reader-preview-ready")return;
const form=$("#bookForm"),manuscript=syncStudioToManuscript(),f=new FormData(form);
readerPreviewWindow.postMessage({type:"vellora-reader-preview-data",payload:{title:String(f.get("title")||"Untitled story"),author:String(f.get("author")||"VELLORA Editions"),genre:String(f.get("genre")||"VELLORA EDITIONS"),manuscript}},location.origin);
});
$("#previewReader").addEventListener("click",()=>{
const form=$("#bookForm"),manuscript=syncStudioToManuscript();
if(!form.reportValidity())return;
if(readerPreviewWindow&&!readerPreviewWindow.closed)readerPreviewWindow.close();
readerPreviewWindow=window.open("reader.html?preview=1","_blank");
if(!readerPreviewWindow){status($("#adminStatus"),"Your browser blocked the preview window. Allow pop-ups for VELLORA and try again.","error");return}
status($("#adminStatus"),"Opening the real VELLORA reader with your current draft. Nothing has been saved or published.","success");
});


$("#bookForm").addEventListener("submit",async e=>{e.preventDefault();const form=e.currentTarget;if(!sessionToken){lock();return}const manuscript=syncStudioToManuscript();const f=new FormData(form);const publish=editingSubmissionId?true:e.submitter?.dataset.publish==="yes";const invalidWriting=thoughtMode()?studioThoughts.some(item=>item.content.trim().length<20):studioParts.some(p=>p.chapters.some(ch=>ch.content.trim().length<20));if(publish&&(!manuscript||invalidWriting)){status($("#adminStatus"),thoughtMode()?"Every thought page needs at least 20 characters of writing before publishing.":"Every chapter needs at least 20 characters of writing before publishing.","error");return}if(!f.get("cover_style")){status($("#adminStatus"),"Choose a signature cover.","error");return}f.set("action",editingSubmissionId?"approve-submission":publish?(editingId?"update-book":"add-book"):(editingId?"update-draft":"add-draft"));f.set("is_published",publish?"on":"off");if(editingId)f.set("id",editingId);if(editingSubmissionId)f.set("submission_id",editingSubmissionId);status($("#adminStatus"),editingSubmissionId?"Preparing the verified submission as a VELLORA edition…":publish?"Preparing your book for the public Library…":"Preparing your private VELLORA draft…");try{const blob=makeBookPdf(String(f.get("title")),String(f.get("author")),String(f.get("genre")),String(f.get("cover_style")),String(f.get("manuscript_content")));const safe=String(f.get("title")).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"vellora-book";f.set("pdf",new File([blob],safe+".pdf",{type:"application/pdf"}));status($("#adminStatus"),"Uploading your finished VELLORA edition…");const publishResult=await callApi(f,sessionToken);form.reset();resetBookStudio();editingId=null;editingSubmissionId=null;$("#cancelSubmissionReview").hidden=true;(document.querySelector('input[name="cover_style"][value="nocturne"]')||{}).checked=true;setReviewPdf(null);$("#bookForm").querySelector('button[data-publish="no"]').hidden=false;$("#bookForm").querySelector('button[data-publish="no"]').textContent="Save as draft";$("#bookForm").querySelector('button[data-publish="yes"]').textContent="Publish to VELLORA";$("#bookFormHeading").textContent="Add a book";const pushResult=publishResult.notification;const pushNote=publish&&pushResult?.enabled?(pushResult.error?(" Notification status: "+pushResult.error):(pushResult.configured?(pushResult.sent+" reader device(s) notified; "+(pushResult.failed||0)+" failed."):"Push notifications need VAPID secrets configured before delivery.")):"";status($("#adminStatus"),publish?"Book published successfully. It is now available in the public Library. "+pushNote:"Draft saved successfully. It is private and will not appear in the public Library.","success");await loadBooks();await loadSeries();await loadSubmissions()}catch(err){if(/session|access code|expired/i.test(err.message))lock();status($("#adminStatus"),err.message,"error")}});

function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
async function loadBooks(){if(!sessionToken)return;const box=$("#bookList");box.textContent="Loading books…";try{const r=await callApi({action:"list-books"},sessionToken);bookCache=r.books||[];renderBooks()}catch(err){box.textContent=err.message;if(/session|expired|invalid/i.test(err.message))expireAdminSession(err.message)}}
async function loadSeries(){if(!sessionToken)return;const box=$("#seriesList");if(box)box.textContent="Loading series…";try{const r=await callApi({action:"list-series"},sessionToken);seriesCache=r.series||[];renderSeries()}catch(err){if(box)box.textContent=err.message;if(/session|expired|invalid/i.test(err.message))expireAdminSession(err.message)}}
function renderSeries(){const select=$("#bookSeries"),list=$("#seriesList"),current=select?.value||"";if(select)select.innerHTML='<option value="">Standalone book</option>'+seriesCache.map(s=>'<option value="'+escapeHtml(s.id)+'">'+escapeHtml(s.title)+'</option>').join("");if(select&&seriesCache.some(s=>s.id===current))select.value=current;if(list)list.innerHTML=seriesCache.length?seriesCache.map(s=>{const books=[...(s.books||[])].sort((a,b)=>(a.position??999999)-(b.position??999999)||String(a.title).localeCompare(String(b.title)));return '<article class="submission-row"><div class="submission-copy"><strong>'+escapeHtml(s.title)+'</strong><small>'+escapeHtml(s.slug)+' · '+books.length+' book'+(books.length===1?'':'s')+'</small><p>'+escapeHtml(s.description||"No description yet.")+'</p>'+(books.length?'<ol class="series-book-order">'+books.map(b=>'<li>'+escapeHtml(b.title)+' <span>· #'+escapeHtml(b.position??'—')+'</span></li>').join('')+'</ol>':'<small class="admin-note">No books assigned yet.</small>')+'</div><div class="submission-actions"><button type="button" data-edit-series="'+escapeHtml(s.id)+'">Edit</button><button type="button" class="danger-btn" data-delete-series="'+escapeHtml(s.id)+'">Delete series</button></div></article>'}).join(""):'<p class="admin-note">No series yet. Create one above, then assign books to it.</p>';}
function clearSeriesForm(){const f=$("#seriesManagerForm");if(!f)return;f.reset();$("#seriesId").value="";}
$("#seriesManagerForm")?.addEventListener("submit",async e=>{e.preventDefault();const f=new FormData(e.currentTarget),payload={action:"save-series",id:String(f.get("id")||""),title:String(f.get("title")||"").trim(),slug:String(f.get("slug")||"").trim().toLowerCase(),description:String(f.get("description")||"").trim()};try{await callApi(payload,sessionToken);status($("#adminStatus"),"Series saved. You can now assign books to it.","success");clearSeriesForm();await loadSeries()}catch(err){status($("#adminStatus"),err.message,"error")}});
$("#seriesList")?.addEventListener("click",async e=>{const del=e.target.closest("[data-delete-series]");if(del){const s=seriesCache.find(x=>x.id===del.dataset.deleteSeries);if(!s)return;const count=(s.books||[]).length;if(!confirm('Delete the series "'+s.title+'"? '+count+' assigned book(s) will remain in VELLORA as standalone books.'))return;del.disabled=true;try{await callApi({action:"delete-series",id:s.id},sessionToken);status($("#adminStatus"),"Series deleted. Its books were preserved as standalone books.","success");await Promise.all([loadSeries(),loadBooks()])}catch(err){status($("#adminStatus"),err.message,"error");del.disabled=false}return}const b=e.target.closest("[data-edit-series]");if(!b)return;const s=seriesCache.find(x=>x.id===b.dataset.editSeries);if(!s)return;$("#seriesId").value=s.id;$("#seriesTitle").value=s.title||"";$("#seriesSlug").value=s.slug||"";$("#seriesDescription").value=s.description||"";$("#seriesManagerForm").scrollIntoView({behavior:"smooth",block:"center"});});
$("#resetSeriesForm")?.addEventListener("click",clearSeriesForm);
$("#refreshSeries")?.addEventListener("click",loadSeries);
$("#seriesTitle")?.addEventListener("input",e=>{if($("#seriesId").value)return;$("#seriesSlug").value=e.target.value.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");});

async function loadSubmissions(){if(!sessionToken)return;const box=$("#submissionList");box.textContent="Loading reader submissions…";try{const r=await callApi({action:"list-submissions"},sessionToken);submissionCache=r.submissions||[];renderSubmissions()}catch(err){box.textContent=err.message;if(/session|expired|invalid/i.test(err.message))expireAdminSession(err.message)}}
function renderSubmissions(){const box=$("#submissionList"),count=$("#submissionCount");if(count)count.textContent=submissionCache.length+" pending submission"+(submissionCache.length===1?"":"s");if(!submissionCache.length){box.innerHTML='<p class="admin-note">No pending submissions. New reader manuscripts will appear here.</p>';return}box.innerHTML=submissionCache.map(s=>'<article class="submission-row"><div class="submission-copy"><div class="submission-meta"><strong>'+escapeHtml(s.title)+'</strong><span>'+escapeHtml(s.author)+' · '+escapeHtml(s.genre)+' · '+escapeHtml(s.language||"English")+'</span><small>Submitted '+new Date(s.submitted_at).toLocaleString()+'</small></div><p>'+escapeHtml(s.description||"No description provided.")+'</p><small class="admin-note">'+(s.has_pdf?"Submitted as a PDF · view it, then write it as a VELLORA book before publishing":"Reader manuscript · review and format it as a VELLORA edition before publishing")+'</small></div><div class="submission-actions">'+(s.has_pdf?'<button type="button" data-view-submission-pdf="'+escapeHtml(s.id)+'">View PDF</button><button type="button" data-review-submission="'+escapeHtml(s.id)+'">Write as a book</button>':'<button type="button" data-review-submission="'+escapeHtml(s.id)+'">Review manuscript</button>')+'<button type="button" class="danger-btn" data-reject-submission="'+escapeHtml(s.id)+'">Reject</button></div></article>').join("")}
function setReviewPdf(id){let b=$("#reviewViewPdf");if(!b){b=document.createElement("button");b.type="button";b.id="reviewViewPdf";b.textContent="View submitted PDF";b.addEventListener("click",()=>{if(b.dataset.id)viewSubmissionPdf(b.dataset.id,b)});const c=$("#cancelSubmissionReview");c.parentNode.insertBefore(b,c)}b.dataset.id=id||"";b.hidden=!id}
async function viewSubmissionPdf(id,btn){const label=btn?btn.textContent:"";const tab=window.open("","_blank");if(btn){btn.disabled=true;btn.textContent="Opening…"}try{const r=await callApi({action:"get-submission-pdf",id},sessionToken);if(!r.url)throw new Error("The PDF link was not returned.");if(tab){tab.opener=null;tab.location.href=r.url}else{location.href=r.url}status($("#adminStatus"),"The submitted PDF opened in a new tab. The private link works for 10 minutes.","success")}catch(err){if(tab)tab.close();status($("#adminStatus"),err.message,"error")}finally{if(btn){btn.disabled=false;btn.textContent=label||"View PDF"}}}
async function reviewSubmission(id){try{const result=await callApi({action:"get-submission",id},sessionToken),s=result.submission;if(!s)throw new Error("The reader manuscript was not returned.");const form=$("#bookForm");form.reset();resetBookStudio();editingId=null;editingSubmissionId=id;form.hidden=false;for(const key of ["title","author","genre","language","description"]){const field=form.elements.namedItem(key);if(field)field.value=s[key]??""}loadManuscriptIntoStudio(s.manuscript_content||"");const cover=form.querySelector('input[name="cover_style"][value="'+(s.cover_style||"nocturne")+'"]')||form.querySelector('input[name="cover_style"][value="nocturne"]');if(cover)cover.checked=true;form.elements.namedItem("notify_subscribers").checked=false;$("#cancelSubmissionReview").hidden=false;setReviewPdf((submissionCache.find(x=>x.id===id)||{}).has_pdf?id:null);$("#bookFormHeading").textContent="Review reader submission";form.querySelector('button[data-publish="no"]').hidden=true;form.querySelector('button[data-publish="yes"]').textContent="Publish approved submission";status($("#adminStatus"),"Reviewing "+(s.title||"reader submission")+((submissionCache.find(x=>x.id===id)||{}).has_pdf?". Open the submitted PDF, write it here as a thought book or a story book, then publish.":". Check the manuscript, then publish it as a VELLORA edition."),"success");form.scrollIntoView({behavior:"smooth",block:"start"})}catch(err){status($("#adminStatus"),err.message,"error")}}
async function approvePdfSubmission(id){if(!confirm("Approve this original PDF and publish it to the VELLORA Library?"))return;try{await callApi({action:"approve-pdf-submission",id},sessionToken);status($("#adminStatus"),"Original PDF approved and published to VELLORA.","success");await loadBooks();await loadSeries();await loadSubmissions()}catch(err){status($("#adminStatus"),err.message,"error")}}

$("#cancelSubmissionReview").addEventListener("click",()=>{editingSubmissionId=null;$("#bookForm").reset();resetBookStudio();$("#cancelSubmissionReview").hidden=true;$("#bookFormHeading").textContent="Add a book";setReviewPdf(null);$("#bookForm").querySelector('button[data-publish="no"]').hidden=false;$("#bookForm").querySelector('button[data-publish="no"]').textContent="Save as draft";$("#bookForm").querySelector('button[data-publish="yes"]').textContent="Publish to VELLORA";(document.querySelector('input[name="cover_style"][value="nocturne"]')||{}).checked=true;status($("#adminStatus"),"Submission review cancelled. No changes were published.");});
async function loadBookReviews(){if(!sessionToken)return;const box=$("#bookReviewList");box.textContent="Loading book reviews…";try{const r=await callApi({action:"list-book-reviews"},sessionToken);bookReviewCache=r.reviews||[];renderBookReviews()}catch(err){box.textContent=err.message;if(/session|expired|invalid/i.test(err.message))expireAdminSession(err.message)}}
function renderBookReviews(){
 const box=$("#bookReviewList"),count=$("#bookReviewCount"),filter=$("#bookReviewStatusFilter")?.value||"all";
 const counts={pending:0,approved:0,rejected:0};bookReviewCache.forEach(r=>{if(counts[r.status]!==undefined)counts[r.status]++});
 if(count)count.textContent=counts.pending+" pending · "+counts.approved+" approved · "+counts.rejected+" rejected";
 const rows=bookReviewCache.filter(r=>filter==="all"||r.status===filter);
 if(!rows.length){box.innerHTML='<p class="admin-note">'+(filter==="all"?"No reviews have been submitted yet.":'No '+escapeHtml(filter)+' reviews in history.')+'</p>';return}
 const rowHtml=r=>{
  const state=String(r.status||"pending");
  const actions=state==="pending"?'<button type="button" data-approve-book-review="'+escapeHtml(r.id)+'">Approve & publish</button><button type="button" class="danger-btn" data-reject-book-review="'+escapeHtml(r.id)+'">Reject</button>':state==="rejected"?'<button type="button" data-approve-book-review="'+escapeHtml(r.id)+'">Approve & publish</button>':'<button type="button" class="danger-btn" data-reject-book-review="'+escapeHtml(r.id)+'">Move to rejected</button>';
  return '<article class="submission-row book-review-row"><div class="submission-copy"><div class="submission-meta"><strong>'+escapeHtml(r.book_title||"Untitled book")+'</strong><span>'+escapeHtml(r.display_name||"Reader")+' · '+("★".repeat(Math.max(0,Math.min(5,Number(r.rating)|0))))+' · '+escapeHtml(r.rating+"/5")+'</span><small>Received '+new Date(r.submitted_at).toLocaleString()+' · <span class="review-status review-status-'+escapeHtml(state)+'">'+escapeHtml(state)+'</span>'+(r.reviewed_at?' · Moderated '+new Date(r.reviewed_at).toLocaleString():'')+'</small></div><p>'+escapeHtml(r.review_text||"No written review.")+'</p>'+(r.reflection?'<p><b>Reflection:</b> '+escapeHtml(r.reflection)+'</p>':'')+(r.favourite_character?'<p><b>Favourite character:</b> '+escapeHtml(r.favourite_character)+'</p>':'')+(r.memorable_moment?'<p><b>Memorable moment:</b> '+escapeHtml(r.memorable_moment)+'</p>':'')+'</div><div class="submission-actions">'+actions+'<button type="button" class="danger-btn" data-delete-book-review="'+escapeHtml(r.id)+'">Delete permanently</button></div></article>';
 };
 if(filter!=="all"){box.innerHTML=rows.map(rowHtml).join("");return}
 const groupOf=r=>{const st=String(r.status||"pending");return st==="approved"||st==="rejected"?st:"pending"};
 const groups=[["pending","Waiting for your decision","Not visible to readers yet"],["approved","Approved","Visible to readers on the book’s page"],["rejected","Rejected history","Hidden from readers"]];
 box.innerHTML=groups.map(g=>{const list=rows.filter(r=>groupOf(r)===g[0]);return '<section class="review-group review-group-'+g[0]+'"><header class="review-group-head"><h3>'+g[1]+' <span>'+list.length+'</span></h3><small>'+g[2]+'</small></header>'+(list.length?list.map(rowHtml).join(""):'<p class="admin-note">Nothing here.</p>')+'</section>'}).join("");
}
$("#refreshBookReviews").addEventListener("click",loadBookReviews);
$("#bookReviewStatusFilter").addEventListener("change",renderBookReviews);
$("#bookReviewList").addEventListener("click",async e=>{
 const approve=e.target.closest("[data-approve-book-review]"),reject=e.target.closest("[data-reject-book-review]"),remove=e.target.closest("[data-delete-book-review]");
 const target=approve||reject||remove;if(!target)return;
 const id=target.dataset.approveBookReview||target.dataset.rejectBookReview||target.dataset.deleteBookReview,row=bookReviewCache.find(x=>x.id===id);
 if(remove&&!confirm('Permanently delete this review from "'+(row?.book_title||"this book")+'"? This cannot be undone.'))return;
 if(reject&&!confirm('Move this review to rejected history? It will remain saved and can be approved later.'))return;
 try{if(remove)await callApi({action:"delete-book-review",id},sessionToken);else await callApi({action:"moderate-book-review",id,status:approve?"approved":"rejected"},sessionToken);
 status($("#adminStatus"),remove?"Review permanently deleted.":approve?"Review approved and published.":"Review moved to rejected history. It remains saved and can be restored anytime.","success");await loadBookReviews();
 }catch(err){status($("#adminStatus"),err.message,"error")}
});
$("#refreshSubmissions").addEventListener("click",loadSubmissions);
$("#submissionList").addEventListener("click",async e=>{const review=e.target.closest("[data-review-submission]"),approve=e.target.closest("[data-approve-pdf-submission]"),reject=e.target.closest("[data-reject-submission]"),view=e.target.closest("[data-view-submission-pdf]");if(view){await viewSubmissionPdf(view.dataset.viewSubmissionPdf,view);return}if(review){await reviewSubmission(review.dataset.reviewSubmission);return}if(approve){await approvePdfSubmission(approve.dataset.approvePdfSubmission);return}if(reject){const s=submissionCache.find(x=>x.id===reject.dataset.rejectSubmission);if(!confirm('Reject "'+(s?.title||"this submission")+'"?'))return;try{await callApi({action:"reject-submission",id:reject.dataset.rejectSubmission},sessionToken);status($("#adminStatus"),"Submission rejected. It will not appear in the public Library.","success");await loadSubmissions()}catch(err){status($("#adminStatus"),err.message,"error")}}});
function renderBooks(){
 const box=$("#bookList"),term=($("#bookFilter")?.value||"").toLowerCase(),filter=$("#bookStatusFilter")?.value||"all";
 const total=bookCache.length,published=bookCache.filter(b=>!!b.is_published).length;
 $("#statTotal").textContent=total;$("#statPublished").textContent=published;$("#statDrafts").textContent=total-published;
 $("#statFeatured").textContent=bookCache.filter(b=>!!b.is_featured).length;$("#statRecommended").textContent=bookCache.filter(b=>!!b.is_recommended).length;
 const seriesOrder={"the-black-envelopes":0,"the-backwards-clock":1};
 const seriesRank=b=>seriesOrder[b.slug]??({"the black envelopes":0,"the backwards clock":1}[String(b.title||"").trim().toLowerCase()]??99);
 const matches=bookCache.filter(b=>[b.title,b.author,b.genre].some(v=>String(v||"").toLowerCase().includes(term)))
  .filter(b=>filter==="featured"?!!b.is_featured:filter==="recommended"?!!b.is_recommended:true);
 const sortDrafts=(x,y)=>new Date(y.updated_at||y.created_at||0).getTime()-new Date(x.updated_at||x.created_at||0).getTime()||String(x.title||"").localeCompare(String(y.title||""));
 const sortPublished=(x,y)=>new Date(y.published_at||y.updated_at||y.created_at||0).getTime()-new Date(x.published_at||x.updated_at||x.created_at||0).getTime()||seriesRank(x)-seriesRank(y);
 const drafts=matches.filter(b=>!b.is_published).sort(sortDrafts);
 const publishedBooks=matches.filter(b=>!!b.is_published).sort(sortPublished);
 const coverKey=b=>{const k=String(b.cover_url||"").replace("vellora-cover://","");return /^(nocturne|botanical|gilded|midnight|terracotta|manuscript)$/.test(k)?k:"nocturne"};
 const renderRows=items=>items.map(b=>'<article class="book-row"><span class="book-row-cover cover-art cover-'+coverKey(b)+'" aria-hidden="true"><b>'+escapeHtml(b.title||"Untitled")+'</b></span><div class="book-row-copy"><strong>'+escapeHtml(b.title||"Untitled book")+'</strong><span>'+escapeHtml(b.author||"Unknown author")+' · '+escapeHtml(b.genre||"Uncategorised")+'</span><small class="'+(b.is_published?"published":"draft")+'">'+(b.is_published?"Published":"Draft")+'</small>'+(b.slug==="the-clockmakers-last-letter"&&!b.pdf_path?'<small class="sample-note">VELLORA original story · Published. Edit and save to store its formatted PDF.</small>':"")+'</div><div class="book-row-actions"><button type="button" data-edit="'+escapeHtml(b.id)+'">Edit</button><button type="button" data-preview-book="'+escapeHtml(b.id)+'" data-published="'+(b.is_published?"1":"0")+'">Preview</button><button type="button" data-toggle="'+escapeHtml(b.id)+'">'+(b.is_published?"Unpublish":"Publish")+'</button><button type="button" class="danger-btn" data-delete="'+escapeHtml(b.id)+'">Delete</button></div></article>').join("");
 const group=(title,items,empty)=>'<section class="admin-book-group"><div class="admin-book-group-head"><h3>'+title+'</h3><span>'+items.length+' '+(items.length===1?"book":"books")+'</span></div>'+(items.length?renderRows(items):'<p class="admin-note admin-book-empty">'+empty+'</p>')+'</section>';
 if(!drafts.length&&!publishedBooks.length){box.innerHTML='<p class="admin-note">No books match your search or selected filter.</p>';return}
 box.innerHTML=(filter==="published"?"":group("Draft Books",drafts,"No draft books yet."))+(filter==="draft"?"":group("Published Books",publishedBooks,"No published books yet."));
}
function editBook(id){const b=bookCache.find(x=>x.id===id);if(!b)return;editingSubmissionId=null;$("#cancelSubmissionReview").hidden=true;editingId=id;const f=$("#bookForm");f.hidden=false;for(const k of ["title","author","genre","language","description","manuscript_content","reading_time_minutes","series_id","series_position"]){const el=f.elements.namedItem(k);if(el)el.value=b[k]??""}loadManuscriptIntoStudio(b.manuscript_content);const style=String(b.cover_url||"").replace("vellora-cover://","");const seriesSelect=f.elements.namedItem("series_id");if(seriesSelect)seriesSelect.value=b.series_id||"";const radio=f.querySelector('input[name="cover_style"][value="'+style+'"]');if(radio)radio.checked=true;else f.querySelectorAll('input[name="cover_style"]').forEach(r=>{r.checked=false});for(const k of ["is_featured","is_recommended"])f.elements.namedItem(k).checked=!!b[k];f.elements.namedItem("notify_subscribers").checked=false;setReviewPdf(null);f.querySelector('button[data-publish="no"]').hidden=false;f.querySelector('button[data-publish="no"]').textContent="Save changes as draft";f.querySelector('button[data-publish="yes"]').textContent="Save changes & publish";$("#bookFormHeading").textContent="Edit book";status($("#adminStatus"),"Editing "+(b.title||"Untitled book")+".");f.scrollIntoView({behavior:"smooth",block:"start"})}
$("#refreshBooks").addEventListener("click",loadBooks);$("#bookFilter").addEventListener("input",renderBooks);$("#bookStatusFilter").addEventListener("change",renderBooks);
$("#bookList").addEventListener("click",async e=>{const edit=e.target.closest("[data-edit]"),del=e.target.closest("[data-delete]"),tog=e.target.closest("[data-toggle]");if(edit){editBook(edit.dataset.edit);return}if(del){const b=bookCache.find(x=>x.id===del.dataset.delete);if(!confirm('Permanently delete "'+(b?.title||"this book")+'"?'))return;try{const r=await callApi({action:"delete-book",id:del.dataset.delete},sessionToken);status($("#adminStatus"),"Book deleted.","success");await loadBooks()}catch(err){status($("#adminStatus"),err.message,"error")}return}if(tog){const b=bookCache.find(x=>x.id===tog.dataset.toggle);if(!b)return;try{const notifyReaders=!b.is_published&&confirm("Also notify readers who enabled VELLORA push notifications about this new book?");const toggleResult=await callApi({action:"set-published",id:b.id,published:!b.is_published,notify_subscribers:notifyReaders},sessionToken);const sent=toggleResult.notification?.sent||0;const pushNote=notifyReaders?(toggleResult.notification?.error?(" "+toggleResult.notification.error):(toggleResult.notification?.configured?(" "+sent+" reader device(s) notified; "+(toggleResult.notification?.failed||0)+" failed."):" Push notifications need VAPID secrets configured before delivery.")):"";status($("#adminStatus"),b.is_published?"Book unpublished.":("Book published."+pushNote),"success");await loadBooks()}catch(err){status($("#adminStatus"),err.message,"error")}}});
$("#deleteAllBooks").addEventListener("click",async()=>{if(!bookCache.length){alert("There are no books to delete.");return}if(!confirm("Delete ALL "+bookCache.length+" books? This cannot be undone."))return;if(!confirm("Final confirmation: permanently erase every book from VELLORA?"))return;try{const r=await callApi({action:"delete-all-books"},sessionToken);status($("#adminStatus"),r.deleted+" books deleted.","success");await loadBooks()}catch(err){status($("#adminStatus"),err.message,"error")}});

let qualityReportCache=[];
async function loadQualityReports(){if(!sessionToken)return;const box=$("#qualityReportList");if(!box)return;box.textContent="Loading book quality reports…";try{const r=await callApi({action:"list-quality-reports"},sessionToken);qualityReportCache=r.reports||[];renderQualityReports()}catch(err){box.textContent=err.message;if(/session|expired|invalid/i.test(err.message))expireAdminSession(err.message)}}
function renderQualityReports(){const box=$("#qualityReportList"),count=$("#qualityReportCount"),filter=$("#qualityReportFilter")?.value||"all";if(!box)return;const rows=qualityReportCache.filter(r=>filter==="all"||r.status===filter);if(count)count.textContent=rows.length+" report"+(rows.length===1?"":"s")+(filter==="all"?" in total":" · "+filter.replace("_"," "));if(!rows.length){box.innerHTML='<p class="vq-admin-empty">No reports in this view. New reader reports will appear here.</p>';return}const labels={typo:"Typographical error",missing_chapter:"Missing chapter or content",formatting:"Formatting or layout",broken_download:"PDF or download",incorrect_metadata:"Incorrect book details",other:"Other issue"};box.innerHTML=rows.map(r=>'<article class="vq-admin-card" data-quality-report-id="'+escapeHtml(r.id)+'"><div class="vq-admin-top"><div><strong>'+escapeHtml(r.book_title||"Untitled book")+'</strong><div class="vq-admin-meta">'+escapeHtml(labels[r.category]||r.category)+' · '+new Date(r.submitted_at).toLocaleString()+'</div></div><span class="vq-admin-meta">'+escapeHtml(r.status.replace("_"," "))+'</span></div><div class="vq-admin-meta">'+(r.chapter_label?'Chapter/section: '+escapeHtml(r.chapter_label)+' · ':'')+(r.page_number?'Page '+escapeHtml(r.page_number)+' · ':'')+'Report ID: '+escapeHtml(r.id.slice(0,8))+'</div><p class="vq-admin-details">'+escapeHtml(r.details)+'</p><div class="vq-admin-controls"><select data-quality-status aria-label="Report status"><option value="pending" '+(r.status==="pending"?"selected":"")+'>Pending</option><option value="in_review" '+(r.status==="in_review"?"selected":"")+'>In review</option><option value="fixed" '+(r.status==="fixed"?"selected":"")+'>Fixed</option><option value="rejected" '+(r.status==="rejected"?"selected":"")+'>Rejected</option></select><input data-quality-note maxlength="1000" value="'+escapeHtml(r.admin_note||"")+'" placeholder="Private admin note (optional)" aria-label="Private admin note"><button type="button" data-save-quality-report>Save</button><button type="button" data-delete-quality-report>Delete</button></div></article>').join("")}
$("#refreshQualityReports")?.addEventListener("click",loadQualityReports);
$("#qualityReportFilter")?.addEventListener("change",renderQualityReports);
$("#qualityReportList")?.addEventListener("click",async e=>{const del=e.target.closest("[data-delete-quality-report]");if(del){const card=del.closest("[data-quality-report-id]");if(!card)return;if(!confirm("Permanently delete this reader report? This cannot be undone."))return;del.disabled=true;del.textContent="Deleting…";try{await callApi({action:"delete-quality-report",id:card.dataset.qualityReportId},sessionToken);status($("#adminStatus"),"Book quality report deleted.","success");await loadQualityReports()}catch(err){status($("#adminStatus"),err.message,"error");del.disabled=false;del.textContent="Delete"}return}const button=e.target.closest("[data-save-quality-report]");if(!button)return;const card=button.closest("[data-quality-report-id]");if(!card)return;const id=card.dataset.qualityReportId,statusValue=card.querySelector("[data-quality-status]")?.value,note=card.querySelector("[data-quality-note]")?.value||"";button.disabled=true;button.textContent="Saving…";try{await callApi({action:"update-quality-report",id,status:statusValue,admin_note:note},sessionToken);status($("#adminStatus"),"Book quality report updated successfully.","success");await loadQualityReports()}catch(err){status($("#adminStatus"),err.message,"error");button.disabled=false;button.textContent="Save"}});

/* Story title ideas: private suggestions sent from submit.html#suggest. */
let suggestionCache=[];
const SUGGESTION_STATES=[["new","New"],["planned","Planned"],["written","Written"],["declined","Declined"]];
async function loadSuggestions(){
 if(!sessionToken)return;const box=$("#suggestionList");if(!box)return;box.textContent="Loading title ideas…";
 try{const r=await callApi({action:"list-story-suggestions"},sessionToken);suggestionCache=r.suggestions||[];renderSuggestions()}
 catch(err){box.textContent=err.message;$("#suggestionCount").textContent="Ideas could not be loaded";if(err.status===401)expireAdminSession(err.message)}
}
function renderSuggestions(){
 const box=$("#suggestionList"),filter=$("#suggestionFilter").value,q=$("#suggestionSearch").value.trim().toLowerCase();
 const n=s=>suggestionCache.filter(x=>x.status===s).length;
 $("#suggestionCount").textContent=n("new")+" new · "+n("planned")+" planned · "+n("written")+" written · "+n("declined")+" declined";
 const rows=suggestionCache.filter(s=>(filter==="all"||s.status===filter)&&(!q||[s.title,s.idea,s.suggested_by,s.genre].join(" ").toLowerCase().includes(q)));
 if(!rows.length){box.innerHTML='<p class="vq-admin-empty">'+(suggestionCache.length?"No ideas match this view.":"No title ideas yet. New suggestions from readers will appear here.")+'</p>';return}
 box.innerHTML=rows.map(s=>'<article class="vq-admin-card" data-suggestion-id="'+escapeHtml(s.id)+'"><div class="vq-admin-top"><div><strong>'+escapeHtml(s.title)+'</strong><div class="vq-admin-meta">'+escapeHtml(s.genre||"Any genre")+' · '+(s.suggested_by?'Suggested by '+escapeHtml(s.suggested_by):'No name given')+' · '+new Date(s.submitted_at).toLocaleString()+'</div></div></div>'+(s.idea?'<p class="vq-admin-details">'+escapeHtml(s.idea)+'</p>':'')+'<div class="vq-admin-controls"><select data-suggestion-status aria-label="Status of this idea">'+SUGGESTION_STATES.map(o=>'<option value="'+o[0]+'"'+(s.status===o[0]?' selected':'')+'>'+o[1]+'</option>').join("")+'</select><input data-suggestion-note maxlength="1000" value="'+escapeHtml(s.admin_note||"")+'" placeholder="Private note (optional)" aria-label="Private note"><button type="button" data-save-suggestion>Save</button><button type="button" data-write-suggestion>Write this book</button><button type="button" data-delete-suggestion>Delete</button></div></article>').join("");
}
/* Opens a brand-new book with the suggested title and genre filled in. */
function writeSuggestion(s){
 const form=$("#bookForm");
 if(!form.hidden&&!confirm("A book is already open in the studio. Start a new one and lose any unsaved changes?"))return;
 $("#cancelSubmissionReview").click();editingId=null;
 document.querySelector('[data-open-creation="normal"]').click();
 form.elements.namedItem("title").value=s.title;if(s.genre)form.elements.namedItem("genre").value=s.genre;
 form.dispatchEvent(new Event("input"));
 status($("#adminStatus"),'New book started from the idea "'+s.title+'".',"success");
}
$("#refreshSuggestions").addEventListener("click",loadSuggestions);
$("#suggestionFilter").addEventListener("change",renderSuggestions);
$("#suggestionSearch").addEventListener("input",renderSuggestions);
$("#suggestionList").addEventListener("click",async e=>{
 const button=e.target.closest("button"),card=e.target.closest("[data-suggestion-id]");if(!button||!card)return;
 const id=card.dataset.suggestionId,row=suggestionCache.find(x=>x.id===id);if(!row)return;
 if(button.matches("[data-write-suggestion]")){writeSuggestion(row);return}
 const remove=button.matches("[data-delete-suggestion]");
 if(remove&&!confirm('Permanently delete the idea "'+row.title+'"? This cannot be undone.'))return;
 button.disabled=true;
 try{
  await callApi(remove?{action:"delete-story-suggestion",id}:{action:"update-story-suggestion",id,status:card.querySelector("[data-suggestion-status]").value,admin_note:card.querySelector("[data-suggestion-note]").value},sessionToken);
  status($("#adminStatus"),(remove?"Title idea deleted: ":"Title idea saved: ")+row.title,"success");await loadSuggestions();
 }catch(err){status($("#adminStatus"),err.message,"error");button.disabled=false}
});

restore();
setTimeout(()=>{
 const login=$("#loginPanel"),dashboard=$("#dashboard");
 if(login&&dashboard&&login.classList.contains("admin-hidden")&&dashboard.classList.contains("admin-hidden"))recoverAdminScreen("Your Admin Hub session could not be restored. Please sign in again.");
},1800);
})();