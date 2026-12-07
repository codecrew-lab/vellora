import { createClient } from "npm:@supabase/supabase-js@2";

const ORIGIN = "https://codecrew-lab.github.io";
const cors = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "content-type, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
});

function clean(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  return v ? v.slice(0, max) : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const origin = req.headers.get("origin");
  if (origin !== ORIGIN) return json({ error: "Origin not allowed" }, 403);
  if (!(req.headers.get("content-type") || "").toLowerCase().includes("application/json")) {
    return json({ error: "JSON required" }, 415);
  }
  const length = Number(req.headers.get("content-length") || 0);
  if (length > 4096) return json({ error: "Payload too large" }, 413);

  const apiKey = req.headers.get("apikey");
  if (!apiKey) return json({ error: "API key required" }, 401);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Invalid event" }, 400);

  const visitorKey = clean(body.visitor_key, 128);
  if (!visitorKey || visitorKey.length < 16) return json({ error: "Invalid visitor key" }, 400);

  const eventType = clean(body.event_type, 32);
  const allowedTypes = new Set(["page_view", "book_open", "reading_session", "reading_complete"]);
  if (!eventType || !allowedTypes.has(eventType)) return json({ error: "Unsupported event type" }, 400);
  const sessionKey = clean(body.session_key, 128);
  if (body.session_key != null && (!sessionKey || sessionKey.length < 16)) return json({ error: "Invalid session key" }, 400);

  const clientEventId = clean(body.client_event_id, 128);
  if (eventType !== "page_view" && (!clientEventId || clientEventId.length < 16)) {
    return json({ error: "A valid client event ID is required" }, 400);
  }
  const occurredAtRaw = clean(body.occurred_at, 64);
  const occurredAt = occurredAtRaw ? new Date(occurredAtRaw) : null;
  if (occurredAtRaw && (!occurredAt || !Number.isFinite(occurredAt.getTime()))) {
    return json({ error: "Invalid event timestamp" }, 400);
  }

  let sessionStartedAt: Date | null = null;
  let sessionEndedAt: Date | null = null;
  let durationMs: number | null = null;
  if (eventType === "reading_session") {
    const startRaw = clean(body.session_started_at, 64);
    const endRaw = clean(body.session_ended_at, 64);
    sessionStartedAt = startRaw ? new Date(startRaw) : null;
    sessionEndedAt = endRaw ? new Date(endRaw) : null;
    durationMs = body.duration_ms == null ? null : Number(body.duration_ms);
    if (!sessionStartedAt || !sessionEndedAt ||
      !Number.isFinite(sessionStartedAt.getTime()) || !Number.isFinite(sessionEndedAt.getTime()) ||
      sessionEndedAt.getTime() < sessionStartedAt.getTime() ||
      !Number.isInteger(durationMs) || durationMs! < 1 || durationMs! > 86400000) {
      return json({ error: "Invalid exact reading session" }, 400);
    }
  }

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json({ error: "Analytics service unavailable" }, 503);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const event = {
    event_type: eventType,
    client_event_id: clientEventId,
    ...(occurredAt || sessionEndedAt ? { occurred_at: (sessionEndedAt || occurredAt)!.toISOString() } : {}),
    ...(sessionStartedAt && sessionEndedAt ? {
      session_started_at: sessionStartedAt.toISOString(),
      session_ended_at: sessionEndedAt.toISOString(),
      duration_ms: durationMs,
    } : {}),
    visitor_key: visitorKey,
    session_key: sessionKey,
    page_path: clean(body.page_path, 300),
    page_title: clean(body.page_title, 200),
    referrer_host: clean(body.referrer_host, 200),
    device_type: ["mobile", "tablet", "desktop", "unknown"].includes(String(body.device_type)) ? body.device_type : null,
    browser: clean(body.browser, 80),
    book_id: clean(body.book_id, 100),
    book_title: clean(body.book_title, 200),
    category: clean(body.category, 100),
    duration_seconds: eventType === "reading_session" ? Math.max(1, Math.round((durationMs || 0) / 1000)) : null,
  };

  // Keep the existing, database-enforced page-view rate limit.
  if (eventType === "page_view") {
    const { data, error } = await admin.rpc("analytics_ingest_event", { p_event: event });
    if (error) return json({ error: "Could not record event" }, 500);
    if (data?.reason === "rate_limited") return json({ accepted: false, reason: "rate_limited" }, 429);
    return json({ accepted: true });
  }

  // Apply the same per-visitor hourly ceiling to book and reading events.
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  let countQuery = admin
    .from("analytics_events")
    .select("id", { count: "exact", head: true })
    .eq("visitor_key", visitorKey)
    .gt("occurred_at", since);
  if (clientEventId) countQuery = countQuery.neq("client_event_id", clientEventId);
  const { count, error: countError } = await countQuery;
  if (countError) return json({ error: "Could not check analytics rate limit" }, 503);
  if ((count || 0) >= 120) return json({ accepted: false, reason: "rate_limited" }, 429);

  const { error } = clientEventId\n    ? await admin.from("analytics_events").upsert(event, { onConflict: "client_event_id" })\n    : await admin.from("analytics_events").insert(event);
  if (error) return json({ error: "Could not record event" }, 500);
  return json({ accepted: true });
});
