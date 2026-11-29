(function(){
"use strict";
const cfg=window.VELLORA_CONFIG||{},API=String(cfg.url||"").replace(/\\/$/,"")+"/functions/v1/vellora-admin-", $=s=>document.querySelector(s);
let dialog,form,statusEl,submitButton,pendingReportId="";
function uuid(){if(window.crypto&&crypto.randomUUID)return crypto.randomUUID();const bytes=new Uint8Array(16);crypto.getRandomValues(bytes);bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;const h=Array.from(bytes,x=>x.toString(16).padStart(2,"0")).join("");return h.slice(0,8)+"-"+h.slice(8,12)+"-"+h.slice(12,16)+"-"+h.slice(16,20)+"-"+h.slice(20)}
function ensureDialog(){
 if(dialog)return;
 dialog=document.createElement("dialog");dialog.id="velloraQualityDialog";dialog.className="vq-dialog";
 dialog.setAttribute("aria-labelledby","vqTitle");
 dialog.innerHTML='<div class="vq-head"><div><span class="vq-kicker">VELLORA BOOK QUALITY</span><h2 id="vqTitle">Report a book problem</h2><p>Help us keep every story beautifully readable. Reports go privately to the VELLORA admin team.</p></div><button type="button" class="vq-close" id="vqClose" aria-label="Close report">×</button></div><form class="vq-form" id="vqForm"><input type="hidden" name="book_id"><input type="hidden" name="book_title"><label>What went wrong?<select name="issue_type" required><option value="">Choose a problem</option><option value="missing_chapter">A chapter is missing</option><option value="text_error">Typo or text error</option><option value="formatting">Formatting or layout problem</option><option value="pdf_download">PDF or download problem</option><option value="incorrect_details">Incorrect book details</option><option value="other">Other problem</option></select></label><div class="vq-two"><label>Chapter (optional)<input name="chapter" maxlength="120" placeholder="e.g. Chapter 4"></label><label>Page number (optional)<input name="page_number" type="number" min="1" max="1000000" step="1" inputmode="numeric" placeholder="e.g. 18"></label></div><label>Describe the problem<textarea name="description" minlength="15" maxlength="1200" required placeholder="Tell us what happened and where you noticed it…"></textarea></label><p class="vq-status" id="vqStatus" role="status" aria-live="polite"></p><div class="vq-actions"><button type="button" id="vqCancel">Cancel</button><button type="submit" class="vq-submit" id="vqSubmit">Send report</button></div></form>';
 document.body.appendChild(dialog);form=$("#vqForm");statusEl=$("#vqStatus");submitButton=$("#vqSubmit");
 $("#vqClose").addEventListener("click",closeDialog);$("#vqCancel").addEventListener("click",closeDialog);
 dialog.addEventListener("click",e=>{if(e.target===dialog)closeDialog()});
 form.addEventListener("submit",submitReport);
}
function currentPage(){const text=$("#pl")?.textContent||"";const match=text.match(/(?:page\\s*)?(\\d+)\\s*(?:of|\\/)\\s*\\d+/i);return match?match[1]:""}
function openDialog(bookId,title){
 ensureDialog();
 if(!bookId){statusEl.textContent="This book could not be identified. Return to the Library and try again.";statusEl.dataset.kind="error";dialog.showModal();return}
 form.reset();pendingReportId=uuid();form.elements.book_id.value=bookId;form.elements.book_title.value=title||document.title.replace(/\\s*[–-]\\s*VELLORA.*$/i,"");
 const page=currentPage();if(page)form.elements.page_number.value=page;
 statusEl.textContent="";delete statusEl.dataset.kind;submitButton.disabled=false;submitButton.textContent="Send report";
 dialog.showModal();form.elements.issue_type.focus();
}
function closeDialog(){if(dialog?.open)dialog.close()}
async function submitReport(event){
 event.preventDefault();if(!form.reportValidity())return;
 if(!cfg.url||!cfg.publishableKey){statusEl.textContent="The report service is not configured. Please try again later.";statusEl.dataset.kind="error";return}
 const f=new FormData(form),payload={action:"submit-quality-report",client_report_id:pendingReportId,book_id:String(f.get("book_id")||""),issue_type:String(f.get("issue_type")||""),chapter:String(f.get("chapter")||"").trim(),page_number:String(f.get("page_number")||"").trim()||null,description:String(f.get("description")||"").trim()};
 submitButton.disabled=true;submitButton.textContent="Sending…";statusEl.textContent="Sending your report securely…";delete statusEl.dataset.kind;
 try{
  const response=await fetch(API,{method:"POST",headers:{"Content-Type":"application/json","apikey":cfg.publishableKey},body:JSON.stringify(payload)});
  let result={};try{result=await response.json()}catch(_){}
  if(!response.ok)throw new Error(result.error||"Your report could not be sent. Please try again.");
  statusEl.textContent="Thank you. Your report has been sent privately to the VELLORA team.";statusEl.dataset.kind="success";pendingReportId="";
  form.reset();submitButton.textContent="Report sent";setTimeout(closeDialog,1300);
 }catch(error){statusEl.textContent=error.message||"Your report could not be sent. Please check your connection and try again.";statusEl.dataset.kind="error";submitButton.disabled=false;submitButton.textContent="Try again"}
}
document.addEventListener("click",event=>{
 const libraryButton=event.target.closest("#reportBookProblem");
 if(libraryButton){event.preventDefault();openDialog(libraryButton.dataset.bookId,libraryButton.dataset.bookTitle);return}
 const readerButton=event.target.closest("#readerReportProblem");
 if(readerButton){event.preventDefault();const id=new URLSearchParams(location.search).get("id");openDialog(id,document.title.replace(/\\s*[–-]\\s*VELLORA.*$/i,""))}
});
})();