import { path, maxBytes } from "../../_campaign-preview/metrics/contract.mjs";
import { readBoundedJson, PayloadTooLarge } from "../../_campaign-preview/bounded-json.mjs";
import { acceptedEvent, incrementSQL, incrementArgs, utcDay } from "./data.mjs";

const jsonType = /^application\/json(?:\s*;\s*charset\s*=\s*(?:"utf-8"|utf-8))?$/i;

export function metricsWorker({ clock = () => new Date() } = {}) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      const origin = request.headers.get("Origin");
      const origins = (env.METRICS_ALLOWED_ORIGINS ?? "").split(",").map(value => value.trim()).filter(Boolean);
      const headers = new Headers({ "Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8",
        "X-Content-Type-Options": "nosniff", Vary: "Origin" });
      function respond(status, code, extra = {}) {
        return new Response(status === 204 ? null : JSON.stringify({ error: code }), {
          status, headers: { ...Object.fromEntries(headers), ...extra },
        });
      }
      if (url.pathname !== path || url.search) return respond(404, "not_found");
      if (!origin || !origins.includes(origin)) return respond(403, "origin_not_allowed");
      headers.set("Access-Control-Allow-Origin", origin);
      headers.set("Access-Control-Expose-Headers", "Retry-After");
      if (request.method === "OPTIONS") {
        headers.set("Vary", "Origin, Access-Control-Request-Method, Access-Control-Request-Headers");
        if (request.headers.get("Access-Control-Request-Method") !== "POST"
          || (request.headers.get("Access-Control-Request-Headers") ?? "").trim().toLowerCase() !== "content-type") {
          return respond(400, "preflight_invalid");
        }
        return respond(204, null, { "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "600" });
      }
      if (request.method !== "POST") return respond(405, "method_not_allowed", { Allow: "POST, OPTIONS" });
      if (!jsonType.test(request.headers.get("Content-Type") ?? "")) return respond(415, "unsupported_media_type");

      const mock = env.METRICS_MODE === "mock" && /^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(origin)
        && url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname);
      const live = env.METRICS_MODE === "live" && env.METRICS_APPROVED === "true"
        && origin.startsWith("https://") && url.protocol === "https:" && typeof env.METRICS_RATE_LIMIT?.limit === "function";
      if ((!mock && !live) || typeof env.METRICS_DB?.prepare !== "function") return respond(503, "metrics_unavailable");

      let event;
      try { event = await readBoundedJson(request, maxBytes); }
      catch (error) { return error instanceof PayloadTooLarge ? respond(413, "payload_too_large") : respond(400, "invalid_event"); }
      if (!acceptedEvent(event)) return respond(400, "invalid_event");

      try {
        if (live) {
          const key = request.headers.get("CF-Connecting-IP");
          if (!key) return respond(503, "metrics_unavailable");
          const { success } = await env.METRICS_RATE_LIMIT.limit({ key });
          if (success !== true) return respond(429, "rate_limited", { "Retry-After": "60" });
        }
        const now = clock();
        const day = utcDay(now);
        const write = await env.METRICS_DB.prepare(incrementSQL).bind(...incrementArgs(day, event)).run();
        if (write.success !== true || ![0, 1].includes(write.meta?.changes)) return respond(503, "metrics_unavailable");
        if (write.meta.changes === 0) {
          const tomorrow = Date.parse(day) + 86400000;
          return respond(429, "quota_exhausted", { "Retry-After": String(Math.ceil((tomorrow - now.getTime()) / 1000)) });
        }
        return respond(204);
      } catch {
        return respond(503, "metrics_unavailable");
      }
    },
  };
}

export default metricsWorker();
