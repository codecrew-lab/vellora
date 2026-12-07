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

  const duration = body.duration_seconds == null ? null : Number(body.duration_seconds);
  const durationMs = body.duration_ms == null
    ? (duration == null ? null : Math.round(duration * 1000))
    : Number(body.duration_ms);
  if (eventType === "reading_session" && (!Number.isInteger(durationMs) || durationMs! < 1 || durationMs! > 86400000)) {
    return json({ error: "Invalid reading duration" }, 400);
  }
  const clientEventId = clean(body.client_event_id, 80) || crypto.randomUUID();
  if (clientEventId.length < 16) return json({ error: "Invalid event ID" }, 400);
  const occurredAtValue = body.occurred_at == null ? new Date().toISOString() : String(body.occurred_at);
  const occurredAtMs = Date.parse(occurredAtValue);
  if (!Number.isFinite(occurredAtMs)) return json({ error: "Invalid event timestamp" }, 400);
  const startedAtValue = body.started_at == null ? null : String(body.started_at);
  const endedAtValue = body.ended_at == null ? null : String(body.ended_at);
  if ((startedAtValue === null) !== (endedAtValue === null)) return json({ error: "Both session timestamps are required" }, 400);
  if (eventType === "reading_session" && startedAtValue && endedAtValue) {
    const startMs = Date.parse(startedAtValue), endMs = Date.parse(endedAtValue);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs ||
        Math.abs((endMs - startMs) - Number(durationMs)) > 2000) {
      return json({ error: "Invalid exact reading-session timestamps" }, 400);
    }
  } else if (eventType !== "reading_session" && (startedAtValue || endedAtValue)) {
    return json({ error: "Session timestamps are only valid for reading sessions" }, 400);
  }

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json({ error: "Analytics service unavailable" }, 503);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const event = {
    event_type: eventType,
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
    client_event_id: clientEventId,
    occurred_at: new Date(occurredAtMs).toISOString(),
    started_at: eventType === "reading_session" && startedAtValue ? new Date(Date.parse(startedAtValue)).toISOString() : null,
    ended_at: eventType === "reading_session" && endedAtValue ? new Date(Date.parse(endedAtValue)).toISOString() : null,
    duration_seconds: eventType === "reading_session" ? Math.max(1, Math.round((durationMs || 0) / 1000)) : null,\n    duration_ms: eventType === "reading_session" ? durationMs : null,
  };

  // Idempotency check comes before rate limiting so retries of an acknowledged
  // event never consume another hourly slot.
  const { data: existing, error: existingError } = await admin.from("analytics_events")
    .select("id").eq("client_event_id", clientEventId).maybeSingle();
  if (existingError) return json({ error: "Could not check event idempotency" }, 503);
  if (existing && eventType !== "reading_session") return json({ accepted: true, duplicate: true });

  // Rate-limit by ingestion time (created_at), not occurred_at, because offline
  // events may be uploaded hours or days after they were recorded.
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count, error: countError } = await admin
    .from("analytics_events")
    .select("id", { count: "exact", head: true })
    .eq("visitor_key", visitorKey)
    .neq("client_event_id", clientEventId)
    .gt("created_at", since);
  if (countError) return json({ error: "Could not check analytics rate limit" }, 503);
  if ((count || 0) >= 120) return json({ accepted: false, reason: "rate_limited" }, 429);

  const { error } = await admin.from("analytics_events")
    .upsert(event, { onConflict: "client_event_id" });
  if (error) return json({ error: "Could not record event" }, 500);
  return json({ accepted: true });
});
