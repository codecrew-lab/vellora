import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.1";
import webpush from "npm:web-push@3.6.7";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type, x-vellora-admin-session", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Max-Age": "86400" };
const encoder = new TextEncoder();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const equal = (a: string, b: string) => { let diff = a.length ^ b.length; const n = Math.max(a.length,b.length); for(let i=0;i<n;i++) diff |= (a.charCodeAt(i)||0) ^ (b.charCodeAt(i)||0); return diff===0; };
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
async function hmac(secret:string,data:string){const key=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return new Uint8Array(await crypto.subtle.sign("HMAC",key,encoder.encode(data)));}
const SESSION_MS=7*24*60*60*1000;
async function loginFingerprint(req:Request,secret:string){
 const ip=(req.headers.get("cf-connecting-ip")||req.headers.get("x-forwarded-for")||"unknown").split(",")[0].trim().slice(0,128);
 const agent=(req.headers.get("user-agent")||"").slice(0,256);
 const digest=await crypto.subtle.digest("SHA-256",encoder.encode(secret+"|"+ip+"|"+agent));
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
}
async function adminLoginGate(db:any,fingerprint:string,result:"check"|"fail"|"success"){
 return await db.rpc("vellora_admin_login_gate",{p_fingerprint:fingerprint,p_result:result});
}
const signingKey=(secret:string,serviceKey:string)=>secret+":"+serviceKey;
async function issueToken(secret:string,serviceKey:string){const exp=Date.now()+SESSION_MS;const payload=b64url(encoder.encode(JSON.stringify({exp,scope:"vellora-admin"})));return {token:payload+"."+b64url(await hmac(signingKey(secret,serviceKey),payload)),expiresAt:exp};}
async function validToken(token:string,secret:string,serviceKey:string){try{const [payload,sig]=token.split(".");if(!payload||!sig)return false;const expected=await hmac(signingKey(secret,serviceKey),payload);if(!equal(b64url(expected),sig))return false;const data=JSON.parse(new TextDecoder().decode(fromB64url(payload)));return data.scope==="vellora-admin"&&Number(data.exp)>Date.now();}catch{return false;}}
async function sha(value:string){return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(value))));}

const VELLORA_VAPID_PUBLIC_KEY="BMP43Apish_UsJ34CYy2hiTgFx8LwzuDTeOL1_RSH_LSEGPiOkyGF0-BXNzsNwxzYXolJk-LAGCv1_gC-RQ3Ptw";
async function notifyBookReaders(db:any,book:{id:string,title:string,description?:string}){
 const privateKey=Deno.env.get("VELLORA_VAPID_PRIVATE_KEY")||Deno.env.get("VAPID_PRIVATE_KEY")||"";
 const publicKey=Deno.env.get("VELLORA_VAPID_PUBLIC_KEY")||VELLORA_VAPID_PUBLIC_KEY;
 const subject=Deno.env.get("VELLORA_VAPID_SUBJECT")||Deno.env.get("VAPID_SUBJECT")||"mailto:admin@vellora.app";
 if(!privateKey)return {enabled:true,configured:false,sent:0,failed:0,error:"VAPID private key is missing. Add VELLORA_VAPID_PRIVATE_KEY in Supabase Function Secrets."};
 try{webpush.setVapidDetails(subject,publicKey,privateKey)}catch(error){return {enabled:true,configured:false,sent:0,failed:0,error:"VAPID configuration is invalid: "+String(error)}}
 const {data:rows,error}=await db.from("vellora_push_subscriptions").select("endpoint,subscription");
 if(error){console.error("VELLORA push subscription lookup:",error);return {enabled:true,configured:true,sent:0,failed:0,error:"Could not load reader subscriptions."}}
 const payload=JSON.stringify({title:"Your new book is ready! 📚",body:(String(book.title||"A new story")+" is now available in the VELLORA Library. Tap to start reading."),bookId:String(book.id),url:"/vellora/?book="+encodeURIComponent(String(book.id))});
 // Urgency "high" makes a sleeping phone show it straight away; without it phones hold it back to save battery.
 // Topic: if a phone was off and the same book is sent again, it only shows once.
 const options={TTL:60*60*24,urgency:"high" as const,topic:String(book.id).replace(/[^A-Za-z0-9_-]/g,"").replace(/-/g,"").slice(0,32),timeout:8000};
 const deliver=async(row:any):Promise<"sent"|"failed"|"expired">=>{
  const sub=typeof row.subscription==="string"?JSON.parse(row.subscription):row.subscription;
  if(!sub||sub.endpoint!==row.endpoint)throw new Error("Stored push subscription is invalid.");
  for(let attempt=1;;attempt++){
   try{await webpush.sendNotification(sub,payload,options);return "sent"}
   catch(error){
    const status=Number((error as any)?.statusCode||0);
    if(status===404||status===410){
     const {error:removeError}=await db.from("vellora_push_subscriptions").delete().eq("endpoint",row.endpoint);
     if(removeError)console.error("VELLORA expired subscription cleanup:",removeError);
     return "expired";
    }
    // a busy or unreachable push service gets one more try
    if(attempt===1&&(status===0||status===429||status>=500)){await new Promise(r=>setTimeout(r,600));continue}
    console.error("VELLORA push delivery failed:",new URL(row.endpoint).hostname,status,String((error as any)?.body||error).slice(0,300));return "failed";
   }
  }
 };
 // Every device is sent to at the same time (50 at once), so one slow device never holds up the others.
 let sent=0,failed=0,expired=0;const list=rows||[];
 for(let i=0;i<list.length;i+=50){
  const results=await Promise.allSettled(list.slice(i,i+50).map(deliver));
  for(const r of results){if(r.status==="rejected"){failed++;console.error("VELLORA push delivery failed:",String(r.reason))}else if(r.value==="sent")sent++;else if(r.value==="expired")expired++;else failed++}
 }
 return {enabled:true,configured:true,sent,failed,expired};
}

Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Method not allowed."},405);
 const url=Deno.env.get("SUPABASE_URL")!, serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
 const secret=Deno.env.get("VELLORA_ADMIN_SECRET_CODE")||"";
 const db=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const authHeader=req.headers.get("authorization")||"";
 const bearer=req.headers.get("x-vellora-admin-session")||"";
 const contentType=req.headers.get("content-type")||"";
 let action="", actionBody:any={};
 if(contentType.includes("application/json")){
   try{actionBody=await req.json()}catch{return json({error:"Invalid request."},400)}
   action=String(actionBody.action||"");
   if(action==="login"){
     if(!secret||secret.length<6||secret.length>128||/\s/.test(secret))return json({error:"Admin access is not configured. Set VELLORA_ADMIN_SECRET_CODE to 6–128 characters with no spaces in Supabase Function Secrets."},503);
     // Enforce a database-backed lockout before checking credentials.
     const fingerprint=await loginFingerprint(req,secret);
     const gate=await adminLoginGate(db,fingerprint,"check");
     if(gate.error)return json({error:"Admin sign-in protection is temporarily unavailable. Please try again shortly."},503);
     const gateRow=Array.isArray(gate.data)?gate.data[0]:gate.data;
     if(!gateRow?.allowed)return json({error:"Too many unsuccessful attempts. Please wait before trying again.",retryAfterSeconds:Number(gateRow?.retry_after||60)},429);
     const loginCode=String(actionBody.loginCode||"").trim();
     const secretCode=String(actionBody.secretCode||"").trim();
     const ok=equal(loginCode,"123098")&&equal(secretCode,secret);
     if(!ok){
       const failed=await adminLoginGate(db,fingerprint,"fail");
       if(failed.error)return json({error:"Admin sign-in protection is temporarily unavailable. Please try again shortly."},503);
       return json({error:"The login code or secret access code is incorrect. Check both codes and try again."},401);
     }
     const reset=await adminLoginGate(db,fingerprint,"success");
     if(reset.error)return json({error:"Admin sign-in protection is temporarily unavailable. Please try again shortly."},503);
     const issued=await issueToken(secret,serviceKey);
     return json({...issued,expiresIn:7*24*60*60});
   }
 }
 if(action==="list-reader-quality-reports"||action==="delete-reader-quality-report"){
   const reporterKey=String(actionBody.reporter_key||""),id=String(actionBody.id||"");
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(reporterKey))return json({error:"This device's report identity is invalid. Submit a new report to continue."},400);
   if(action==="list-reader-quality-reports"){const {data,error}=await db.from("book_quality_reports").select("id,book_title,category,details,status,submitted_at").eq("reporter_key",reporterKey).order("submitted_at",{ascending:false}).limit(100);if(error)return json({error:"Could not load your reports: "+error.message},400);return json({reports:data||[]});}
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return json({error:"A valid report ID is required."},400);
   const {data,error}=await db.from("book_quality_reports").delete().eq("id",id).eq("reporter_key",reporterKey).select("id").maybeSingle();if(error)return json({error:"Could not delete your report: "+error.message},400);if(!data)return json({error:"This report was not found for this device."},404);return json({ok:true});
 }
 if(!secret||secret.length<6||secret.length>128||/\s/.test(secret))return json({error:"Admin access is not configured. Set VELLORA_ADMIN_SECRET_CODE to 6–128 characters with no spaces in Supabase Function Secrets."},503);
 if(action==="verify"){if(!await validToken(bearer,secret,serviceKey))return json({error:"Admin session is invalid or expired. Please unlock the Admin Hub again."},401);return json({ok:true});}
 if(!await validToken(bearer,secret,serviceKey))return json({error:"Admin session is invalid or expired. Please unlock the Admin Hub again."},401);

 if(contentType.includes("application/json") && action!=="login"){
   if(!await validToken(bearer,secret,serviceKey))return json({error:"Admin session is invalid or expired. Please unlock the Admin Hub again."},401);
   if(action==="list-story-suggestions"){const {data,error}=await db.from("story_suggestions").select("id,title,genre,idea,suggested_by,status,admin_note,submitted_at,updated_at").order("submitted_at",{ascending:false}).limit(500);if(error)return json({error:"Could not load title ideas: "+error.message},400);return json({suggestions:data||[]});}
   if(action==="update-story-suggestion"||action==="delete-story-suggestion"){
     const id=String(actionBody.id||"");if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return json({error:"A valid title idea ID is required."},400);
     const status=String(actionBody.status||""),note=String(actionBody.admin_note||"").trim(),remove=action==="delete-story-suggestion";
     if(!remove&&(!["new","planned","written","declined"].includes(status)||note.length>1000))return json({error:"Choose a valid status and keep the note under 1,000 characters."},400);
     const {data,error}=await (remove?db.from("story_suggestions").delete():db.from("story_suggestions").update({status,admin_note:note||null,updated_at:new Date().toISOString()})).eq("id",id).select("id").maybeSingle();
     if(error)return json({error:"Could not "+(remove?"delete":"update")+" this title idea: "+error.message},400);
     if(!data)return json({error:"This title idea could not be found. Refresh and try again."},404);
     return json({ok:true});
   }
   if(action==="list-quality-reports"){const {data,error}=await db.from("book_quality_reports").select("id,book_id,book_title,category,details,chapter_label,page_number,status,admin_note,submitted_at,updated_at").order("submitted_at",{ascending:false}).limit(200);if(error)return json({error:"Could not load book quality reports: "+error.message},400);return json({reports:data||[]});}
   if(action==="delete-quality-report"){const id=String(actionBody.id||"");if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return json({error:"A valid report ID is required."},400);const {data,error}=await db.from("book_quality_reports").delete().eq("id",id).select("id").maybeSingle();if(error)return json({error:"Could not delete book quality report: "+error.message},400);if(!data)return json({error:"This report could not be found. Refresh the queue and try again."},404);return json({ok:true});}
   if(action==="update-quality-report"){const id=String(actionBody.id||""),status=String(actionBody.status||""),note=String(actionBody.admin_note||"").trim();if(!id||!["pending","in_review","fixed","rejected"].includes(status))return json({error:"A report ID and valid status are required."},400);if(note.length>1000)return json({error:"Admin notes must be 1,000 characters or fewer."},400);const now=new Date().toISOString();const {data,error}=await db.from("book_quality_reports").update({status,admin_note:note||null,updated_at:now,resolved_at:status==="fixed"||status==="rejected"?now:null}).eq("id",id).select("id").maybeSingle();if(error)return json({error:"Could not update book quality report: "+error.message},400);if(!data)return json({error:"This report could not be found. Refresh the queue and try again."},404);return json({ok:true});}
   if(action==="list-books"){const {data,error}=await db.from("books").select("id,title,author,genre,description,manuscript_content,cover_url,pdf_path,language,reading_time_minutes,is_featured,is_recommended,is_published,created_at,updated_at,published_at,series_id,series_position").order("published_at",{ascending:false,nullsFirst:false}).order("created_at",{ascending:false});if(error)return json({error:"Could not load books: "+error.message},400);return json({books:data||[]});}
   if(action==="list-series"){const {data,error}=await db.from("series").select("id,title,slug,description,created_at").order("title",{ascending:true});if(error)return json({error:"Could not load series: "+error.message},400);const {data:assigned,error:assignedError}=await db.from("books").select("id,title,series_id,series_position").not("series_id","is",null).order("series_position",{ascending:true,nullsFirst:false});if(assignedError)return json({error:"Could not load series assignments: "+assignedError.message},400);const bySeries=new Map<string,any[]>();for(const book of assigned||[]){const rows=bySeries.get(book.series_id)||[];rows.push({id:book.id,title:book.title,position:book.series_position});bySeries.set(book.series_id,rows);}return json({series:(data||[]).map((s:any)=>({...s,books:bySeries.get(s.id)||[]}))});}
   if(action==="save-series"){const id=String(actionBody.id||"").trim(),title=String(actionBody.title||"").trim(),slug=String(actionBody.slug||"").trim().toLowerCase(),description=String(actionBody.description||"").trim();if(!title||title.length>180||!slug||slug.length>180||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||description.length>3000)return json({error:"Enter a valid series title, URL slug and description."},400);const row={title,slug,description:description||null};const saved=id?await db.from("series").update(row).eq("id",id).select("id").maybeSingle():await db.from("series").insert(row).select("id").maybeSingle();if(saved.error)return json({error:"Could not save series: "+saved.error.message},400);if(!saved.data)return json({error:"The series could not be found. Refresh and try again."},404);return json({ok:true,id:saved.data.id});}
   if(action==="delete-series"){const id=String(actionBody.id||"").trim();if(!id)return json({error:"A series ID is required."},400);const {data:found,error:findError}=await db.from("series").select("id").eq("id",id).maybeSingle();if(findError)return json({error:"Could not find series: "+findError.message},400);if(!found)return json({error:"This series no longer exists. Refresh the list."},404);const {data,error}=await db.rpc("vellora_delete_series",{p_series_id:id});if(error)return json({error:"Could not delete series safely: "+error.message},400);return json({ok:true,booksDetached:true});}
   if(action==="list-book-reviews"){const {data,error}=await db.from("book_reviews").select("id,book_id,display_name,rating,review_text,reflection,favourite_character,memorable_moment,status,submitted_at,reviewed_at,books(title)").order("submitted_at",{ascending:false});if(error)return json({error:"Could not load book reviews: "+error.message},400);return json({reviews:(data||[]).map((r:any)=>({...r,book_title:r.books?.title||"Untitled book"}))});}
   if(action==="moderate-book-review"){const id=String(actionBody.id||""),status=String(actionBody.status||"");if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)||!["approved","rejected"].includes(status))return json({error:"A valid review ID and moderation status are required."},400);const {data,error}=await db.from("book_reviews").update({status,reviewed_at:new Date().toISOString()}).eq("id",id).in("status",["pending","approved","rejected"]).select("id").maybeSingle();if(error)return json({error:"Could not update book review: "+error.message},400);if(!data)return json({error:"This review could not be found. Refresh the history and try again."},404);return json({ok:true});}if(action==="delete-book-review"){const id=String(actionBody.id||"");if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))return json({error:"A valid review ID is required."},400);const {data,error}=await db.from("book_reviews").delete().eq("id",id).select("id").maybeSingle();if(error)return json({error:"Could not permanently delete book review: "+error.message},400);if(!data)return json({error:"This review could not be found. Refresh the history and try again."},404);return json({ok:true});}
   if(action==="list-submissions"){const {data,error}=await db.from("book_submissions").select("id,title,author,genre,language,description,cover_style,submitted_at,pdf_path").eq("status","pending").order("submitted_at",{ascending:true});if(error)return json({error:"Could not load reader submissions: "+error.message},400);return json({submissions:(data||[]).map((s:any)=>({id:s.id,title:s.title,author:s.author,genre:s.genre,language:s.language,description:s.description,cover_style:s.cover_style,submitted_at:s.submitted_at,has_pdf:!!s.pdf_path}))});}
   if(action==="get-submission-pdf"){const id=String(actionBody.id||"");if(!id)return json({error:"A submission ID is required."},400);const {data:s,error}=await db.from("book_submissions").select("id,pdf_path").eq("id",id).maybeSingle();if(error)return json({error:"Could not load this submission: "+error.message},400);if(!s)return json({error:"This submission could not be found. Refresh the list."},404);if(!s.pdf_path)return json({error:"This submission has no uploaded PDF."},409);const signed=await db.storage.from("submission-files").createSignedUrl(s.pdf_path,600);if(signed.error||!signed.data?.signedUrl)return json({error:"Could not open the submitted PDF."},400);return json({url:signed.data.signedUrl,expires_in:600});}
   if(action==="get-submission"){const id=String(actionBody.id||"");if(!id)return json({error:"A submission ID is required."},400);const {data,error}=await db.from("book_submissions").select("id,title,author,genre,language,description,manuscript_content,cover_style").eq("id",id).eq("status","pending").maybeSingle();if(error)return json({error:"Could not load this manuscript: "+error.message},400);if(!data)return json({error:"This submission is no longer pending."},404);return json({submission:data});}
   if(action==="approve-pdf-submission"){
     const id=String(actionBody.id||"");
     const {data:s,error}=await db.from("book_submissions").select("*").eq("id",id).eq("status","pending").maybeSingle();
     if(error||!s)return json({error:"This PDF submission is no longer pending."},404);
     if(!s.pdf_path)return json({error:"This submission has no uploaded PDF."},409);
     const {data:file,error:downloadError}=await db.storage.from("submission-files").download(s.pdf_path);
     if(downloadError||!file)return json({error:"Could not retrieve the original submitted PDF."},400);
     const idBook=crypto.randomUUID(),base=idBook+"-"+String(s.title).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,100);
     const pdfPath=base+"-"+crypto.randomUUID().slice(0,8)+".pdf";
     const upload=await db.storage.from("book-files").upload(pdfPath,new Uint8Array(await file.arrayBuffer()),{upsert:false,contentType:"application/pdf"});
     if(upload.error)return json({error:"Could not copy the submitted PDF into the published book library: "+upload.error.message},400);
     const now=new Date().toISOString(),requestedCover=String(actionBody.cover_style||s.cover_style||"nocturne"),cover=requestedCover==="manuscript"?"nocturne":requestedCover;
     if(!["nocturne","botanical","gilded","midnight","terracotta"].includes(cover)){await db.storage.from("book-files").remove([pdfPath]);return json({error:"Invalid cover selection."},400);}
     const row={id:idBook,title:s.title,author:s.author,slug:base+"-"+idBook.slice(0,8),description:s.description||"",genre:s.genre,cover_url:"vellora-cover://"+cover,pdf_path:pdfPath,language:s.language||"English",manuscript_content:null,is_published:true,published_at:now,updated_at:now,is_featured:false,is_recommended:false,created_by:null};
     const saved=await db.from("books").insert(row);
     if(saved.error){await db.storage.from("book-files").remove([pdfPath]);return json({error:"Could not publish the submitted PDF: "+saved.error.message},400);}
     const reviewed=await db.from("book_submissions").update({status:"approved",reviewed_at:now,review_note:"Original PDF approved and published."}).eq("id",id).eq("status","pending").select("id").maybeSingle();
     if(reviewed.error||!reviewed.data){await db.from("books").delete().eq("id",idBook);await db.storage.from("book-files").remove([pdfPath]);return json({error:"Approval status could not be saved. The published book was rolled back."},409);}
     return json({ok:true,id:idBook});
   }
   if(action==="reject-submission"){const id=String(actionBody.id||"");if(!id)return json({error:"A submission ID is required."},400);const {data,error}=await db.from("book_submissions").update({status:"rejected",reviewed_at:new Date().toISOString(),review_note:String(actionBody.note||"").slice(0,1000)}).eq("id",id).eq("status","pending").select("id").maybeSingle();if(error)return json({error:"Could not reject submission: "+error.message},400);if(!data)return json({error:"This submission is no longer pending."},409);return json({ok:true});}
   if(action==="set-published"){const id=String(actionBody.id||"");const {error}=await db.from("books").update({is_published:!!actionBody.published,published_at:!!actionBody.published?new Date().toISOString():null,updated_at:new Date().toISOString()}).eq("id",id);if(error)return json({error:"Could not update publication status: "+error.message},400);let notification:any={enabled:!!actionBody.notify_subscribers,configured:true,sent:0,failed:0};if(actionBody.published&&actionBody.notify_subscribers){const {data:book,error:bookError}=await db.from("books").select("id,title,description").eq("id",id).maybeSingle();if(bookError||!book)return json({ok:true,notification:{...notification,error:"Book published, but its details could not be loaded for notification."}});notification=await notifyBookReaders(db,book);}return json({ok:true,notification});}
   if(action==="delete-book"||action==="delete-all-books"){const id=String(actionBody.id||"");if(action==="delete-book"&&!id)return json({error:"A book ID is required."},400);let q=db.from("books").select("id,pdf_path");if(action==="delete-book")q=q.eq("id",id);const {data:rows,error:readError}=await q;if(readError)return json({error:readError.message},400);if(action==="delete-book"&&!rows?.length)return json({error:"Book not found."},404);const ids=(rows||[]).map((r:any)=>r.id);if(ids.length){const {error}=await db.from("books").delete().in("id",ids);if(error)return json({error:"Delete failed: "+error.message},400);}const paths=(rows||[]).map((r:any)=>r.pdf_path).filter((p:string)=>!!p);if(paths.length){const {error}=await db.storage.from("book-files").remove(paths);if(error)return json({ok:true,deleted:ids.length,warning:"Book records deleted; PDF cleanup warning: "+error.message});}return json({ok:true,deleted:ids.length});}
   return json({error:"Unknown admin action."},400);
 }
 if(!contentType.includes("multipart/form-data"))return json({error:"Invalid upload request."},400);
 let form:FormData;try{form=await req.formData()}catch{return json({error:"Could not read upload form."},400)}
 const formAction=String(form.get("action")||"");if(!["add-book","update-book","add-draft","update-draft","approve-submission"].includes(formAction))return json({error:"Unknown admin action."},400);const editId=String(form.get("id")||"");const submissionId=String(form.get("submission_id")||"");let existing:any=null,submission:any=null;if(formAction==="update-book"||formAction==="update-draft"){if(!editId)return json({error:"Book ID is required."},400);const found=await db.from("books").select("*").eq("id",editId).maybeSingle();if(found.error||!found.data)return json({error:"Book to edit was not found."},404);existing=found.data;}if(formAction==="approve-submission"){if(!submissionId)return json({error:"Submission ID is required."},400);const found=await db.from("book_submissions").select("id,status").eq("id",submissionId).maybeSingle();if(found.error||!found.data||found.data.status!=="pending")return json({error:"This reader submission is no longer pending."},409);submission=found.data;}
 const title=String(form.get("title")||"").trim(),author=String(form.get("author")||"").trim(),genre=String(form.get("genre")||"").trim(),language=String(form.get("language")||"English").trim();
 const coverStyle=String(form.get("cover_style")||"");
 const allowedCovers=new Set(["nocturne","botanical","gilded","midnight","terracotta","manuscript"]);
 const allowedGenres=new Set(["Fantasy","Romance","Mystery","Thriller","Horror","Science Fiction","Adventure","Drama","Historical Fiction","Poetry","Children’s Fiction","Young Adult","Non-fiction","Magical Realism","Cozy Mystery","Gothic Horror","Contemporary Romance","Historical Adventure","Space Opera","Dystopian Fiction","Mythological Retelling","Detective Noir","Survival Fiction","Campus Drama","Literary Fiction","Children’s Fantasy","Animal Fiction","Time-Travel Fiction","Legal Thriller","Sports Fiction","Eco-Fiction","Steampunk Adventure","Western Fiction"]);
 const pdf=form.get("pdf");
 if(!title||title.length>180||!author||author.length>160||!genre||genre.length>80||!language||language.length>80||!allowedCovers.has(coverStyle)||!allowedGenres.has(genre))return json({error:"Complete required book details, choose an available genre and choose a VELLORA cover."},400);
 if(!(pdf instanceof File)||pdf.size===0||pdf.type!=="application/pdf")return json({error:"The generated VELLORA PDF is missing or invalid. Please try publishing again."},400);
 if(pdf.size>50*1024*1024)return json({error:"The generated PDF exceeds VELLORA’s 50 MB storage limit. Shorten the manuscript and publish again."},413);
 const id=formAction==="update-book"||formAction==="update-draft"?editId:crypto.randomUUID(),base=id+"-"+title.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,100);
 const pdfPath=base+"-"+crypto.randomUUID().slice(0,8)+".pdf";
 const bytes=new Uint8Array(await pdf.arrayBuffer());const upload=await db.storage.from("book-files").upload(pdfPath,bytes,{upsert:false,contentType:"application/pdf"});if(upload.error)return json({error:"Generated PDF upload failed: "+upload.error.message},400);
 const reading=form.get("reading_time_minutes");const selectedSeries=String(form.get("series_id")||"").trim();let selectedPosition=String(form.get("series_position")||"").trim();if(selectedSeries){if(!selectedPosition&&existing?.series_id===selectedSeries&&existing?.series_position)selectedPosition=String(existing.series_position);if(!selectedPosition){const {data:positions,error:positionError}=await db.from("books").select("series_position").eq("series_id",selectedSeries).neq("id",id);if(positionError){await db.storage.from("book-files").remove([pdfPath]);return json({error:"Could not determine the next series position: "+positionError.message},400);}selectedPosition=String(Math.max(0,...(positions||[]).map((r:any)=>Number(r.series_position)||0))+1);}const n=Number(selectedPosition);if(!Number.isInteger(n)||n<1||n>10000){await db.storage.from("book-files").remove([pdfPath]);return json({error:"Series position must be a whole number from 1 to 10,000."},400);}}
 const row={title,author,slug:existing?.slug||base+"-"+id.slice(0,8),description:String(form.get("description")||"").slice(0,3000),manuscript_content:String(form.get("manuscript_content")||"").trim(),genre,cover_url:"vellora-cover://"+coverStyle,pdf_path:pdfPath,language,reading_time_minutes:reading?Math.max(1,Math.min(100000,Number(reading)||1)):null,is_featured:form.get("is_featured")==="on",is_recommended:form.get("is_recommended")==="on",series_id:String(form.get("series_id")||"").trim()||null,series_position:(selectedSeries?(Number(selectedPosition)||null):null),is_published:formAction==="add-book"||formAction==="update-book"||formAction==="approve-submission",published_at:(formAction==="add-book"||formAction==="update-book"||formAction==="approve-submission")?(existing?.is_published?(existing.published_at||existing.updated_at||existing.created_at):new Date().toISOString()):null,updated_at:new Date().toISOString()};
 const saved=formAction==="update-book"||formAction==="update-draft"?await db.from("books").update(row).eq("id",id):await db.from("books").insert({...row,id,created_by:null});
 if(saved.error){await db.storage.from("book-files").remove([pdfPath]);return json({error:"Book record could not be saved: "+saved.error.message},400);}
 if(formAction==="approve-submission"){const reviewed=await db.from("book_submissions").update({status:"approved",reviewed_at:new Date().toISOString(),review_note:"Approved and published by VELLORA admin."}).eq("id",submission.id).eq("status","pending").select("id").maybeSingle();if(reviewed.error||!reviewed.data){await db.from("books").delete().eq("id",id);await db.storage.from("book-files").remove([pdfPath]);return json({error:"The submission could not be marked approved. The new book was rolled back; please refresh the queue and try again."},409);}}
 if(existing?.pdf_path)await db.storage.from("book-files").remove([existing.pdf_path]);
 let notification:any={enabled:(formAction==="add-book"||formAction==="update-book"||formAction==="approve-submission")&&form.get("notify_subscribers")==="on",configured:true,sent:0,failed:0};
 if(notification.enabled)notification=await notifyBookReaders(db,{id,title,description:String(form.get("description")||"")});
 return json({ok:true,id,updated:formAction==="update-book"||formAction==="update-draft",approvedSubmission:formAction==="approve-submission",notification});
});