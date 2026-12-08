import { createClient } from "npm:@supabase/supabase-js@2";

const ORIGIN = "https://codecrew-lab.github.io";
const cors = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Vary": "Origin",
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);
  const origin = req.headers.get("origin");
  if (origin && origin !== ORIGIN) return json({ error: "Origin not allowed" }, 403);

  const authHeader = req.headers.get("authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return json({ error: "Sign in required" }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json({ error: "Analytics service is not configured" }, 503);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData.user?.email) return json({ error: "Please sign in again" }, 401);

  const email = userData.user.email.toLowerCase();
  const { data: allowed, error: allowError } = await admin.from("analytics_admins").select("email").eq("email", email).maybeSingle();
  if (allowError) return json({ error: "Could not verify dashboard access" }, 503);
  if (!allowed) return json({ error: "You are not authorised to view VELLORA Analytics" }, 403);

  const params = new URL(req.url).searchParams;
  const section = params.get("section") || "";
  const validSections = new Set(["overview", "traffic", "reading", "audience", "activity"]);
  if (!validSections.has(section)) return json({ error: "Unknown analytics section" }, 400);

  if (section === "activity") {
    const { data, error } = await admin.from("analytics_events")
      .select("occurred_at,event_type,page_path,page_title,book_id,book_title,started_at,ended_at,duration_seconds,duration_ms")
      .order("occurred_at", { ascending: false }).limit(50);
    if (error) return json({ error: "Could not load analytics activity" }, 500);
    const activity = (data || []).map((e) => ({
      at: e.occurred_at,
      type: e.event_type,
      label: e.event_type === "page_view" ? (e.page_title || e.page_path || "Page view")
        : e.event_type === "book_open" ? (e.book_title || "Book opened")
        : e.event_type === "reading_complete" ? (e.book_title || "Reading completed")
        : (e.book_title || "Reading session"),
      detail: e.page_path || e.book_id || "",
      startedAt: e.started_at,
      endedAt: e.ended_at,
      durationSeconds: e.duration_seconds,\n      durationMs: e.duration_ms ?? (e.duration_seconds == null ? null : Number(e.duration_seconds) * 1000),
    }));
    return json(activity);
  }

  const from = params.get("from");
  const to = params.get("to");
  const day = /^\d{4}-\d{2}-\d{2}$/;
  if (!from || !to || !day.test(from) || !day.test(to) || from > to) return json({ error: "A valid from/to date range is required" }, 400);
  const start = new Date(from + "T00:00:00Z");
  const end = new Date(to + "T00:00:00Z");
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || (end.getTime() - start.getTime()) / 86400000 > 365) {
    return json({ error: "Date range must be no longer than 366 days" }, 400);
  }
  const { data, error } = await admin.rpc("analytics_dashboard_data", {
    p_from: from, p_to: to, p_section: section,
  });
  if (error) return json({ error: "Could not load analytics data" }, 500);
  return json(data ?? {});
});
