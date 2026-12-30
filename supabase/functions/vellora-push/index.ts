import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.1";
import webpush from "npm:web-push@3.6.7";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400"
};
const VELLORA_VAPID_PUBLIC_KEY = "BMP43Apish_UsJ34CYy2hiTgFx8LwzuDTeOL1_RSH_LSEGPiOkyGF0-BXNzsNwxzYXolJk-LAGCv1_gC-RQ3Ptw";
const lastTest = new Map<string, number>();
const json = (body: unknown, status = 200)=>new Response(JSON.stringify(body), {
    status,
    headers: {
      ...cors,
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    }
  });
function validEndpoint(value: string) {
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || value.length > 4096) return false;
    const h = u.hostname.toLowerCase();
    return h === "fcm.googleapis.com" || h.endsWith(".push.apple.com") || h === "web.push.apple.com" || h === "updates.push.services.mozilla.com" || h === "push.services.mozilla.com" || h.endsWith(".notify.windows.com");
  } catch  {
    return false;
  }
}
Deno.serve(async (req: Request)=>{
  if (req.method === "OPTIONS") return new Response("ok", {
    headers: cors
  });
  if (req.method !== "POST") return json({
    error: "Method not allowed."
  }, 405);
  let body: any;
  try {
    body = await req.json();
  } catch  {
    return json({
      error: "Invalid JSON body."
    }, 400);
  }
  const action = String(body.action || "");
  const subscription = body.subscription || {};
  const endpoint = String(body.endpoint || subscription.endpoint || "");
  if (!validEndpoint(endpoint)) return json({
    error: "Invalid push subscription endpoint."
  }, 400);
  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const db = createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  });
  if (action === "subscribe") {
    const p256dh = String(subscription.keys?.p256dh || ""), auth = String(subscription.keys?.auth || "");
    if (!p256dh || !auth || p256dh.length > 256 || auth.length > 256) return json({
      error: "The push subscription keys are invalid."
    }, 400);
    const { error } = await db.from("vellora_push_subscriptions").upsert({
      endpoint,
      subscription,
      updated_at: new Date().toISOString()
    }, {
      onConflict: "endpoint"
    });
    if (error) {
      console.error("VELLORA subscription save:", error);
      return json({
        error: "Could not save your notification subscription."
      }, 500);
    }
    return json({
      ok: true
    });
  }
  if (action === "unsubscribe") {
    const { error } = await db.from("vellora_push_subscriptions").delete().eq("endpoint", endpoint);
    if (error) return json({
      error: "Could not remove your notification subscription."
    }, 500);
    return json({
      ok: true
    });
  }
  // "Send a test": goes only to the device that asks, and only if it is already saved here.
  if (action === "test") {
    const now = Date.now();
    if (now - (lastTest.get(endpoint) || 0) < 5000) return json({ error: "Please wait a few seconds before the next test." }, 429);
    const { data: row, error } = await db.from("vellora_push_subscriptions").select("endpoint,subscription").eq("endpoint", endpoint).maybeSingle();
    if (error) return json({ error: "Could not check this device." }, 500);
    if (!row) return json({ error: "This device is not registered for notifications." }, 404);
    lastTest.set(endpoint, now);
    if (lastTest.size > 500) lastTest.clear();
    try {
      webpush.setVapidDetails(Deno.env.get("VELLORA_VAPID_SUBJECT") || Deno.env.get("VAPID_SUBJECT") || "mailto:admin@vellora.app", Deno.env.get("VELLORA_VAPID_PUBLIC_KEY") || VELLORA_VAPID_PUBLIC_KEY, Deno.env.get("VELLORA_VAPID_PRIVATE_KEY") || Deno.env.get("VAPID_PRIVATE_KEY") || "");
      const sub = typeof row.subscription === "string" ? JSON.parse(row.subscription) : row.subscription;
      await webpush.sendNotification(sub, JSON.stringify({ kind: "test", title: "VELLORA notifications are working", body: "You will hear from us like this when a new book arrives.", url: "/vellora/" }), { TTL: 60, urgency: "high", timeout: 8000 });
      return json({ ok: true });
    } catch (error) {
      const status = Number((error as any)?.statusCode || 0);
      if (status === 404 || status === 410) {
        await db.from("vellora_push_subscriptions").delete().eq("endpoint", endpoint);
        return json({ error: "This device's notification link has expired. Turn notifications off and on again." }, 410);
      }
      console.error("VELLORA test push failed:", new URL(endpoint).hostname, status, String((error as any)?.body || error).slice(0, 300));
      return json({ error: "The notification service did not accept the test. Please try again." }, 502);
    }
  }
  return json({
    error: "Unknown action."
  }, 400);
});
