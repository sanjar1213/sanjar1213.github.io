// Lojuvard va Hisobchi saytlaridagi chat-bot uchun Cloudflare Worker.
// Brauzer bu yerga yozadi, Worker esa API kalitni yashirgan holda Claude'ga so'rov yuboradi.

import Anthropic from "@anthropic-ai/sdk";
import { SITES } from "./prompts.js";

const MODEL = "claude-opus-5-5";
const MAX_TOKENS = 2048; // chat javoblari qisqa; bu xarajatga ham chek qo'yadi
const MAX_TURNS = 12; // modelga yuboriladigan oxirgi xabarlar soni
const MAX_CHARS = 1000; // bitta xabar uzunligi
const MAX_BODY = 32_000; // so'rov tanasi, baytda
const RATE_LIMIT = 20; // bitta IP uchun daqiqasiga so'rovlar (har bir Worker nusxasida, taxminiy)

const hits = new Map();

function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > RATE_LIMIT;
}

function allowedOrigin(request, env) {
  const origin = request.headers.get("Origin") || "";
  const list = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  return list.includes(origin) ? origin : null;
}

function json(data, status, origin) {
  const headers = { "Content-Type": "application/json; charset=utf-8", Vary: "Origin" };
  if (origin) headers["Access-Control-Allow-Origin"] = origin;
  return new Response(JSON.stringify(data), { status, headers });
}

// Brauzerdan kelgan tarixni tekshiradi: user bilan boshlanib, user bilan tugaydigan, navbatma-navbat xabarlar.
function cleanMessages(raw) {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > 40) return null;
  const msgs = [];
  for (const m of raw) {
    if (!m || (m.role !== "user" && m.role !== "assistant") || typeof m.content !== "string") return null;
    const content = m.content.trim().slice(0, MAX_CHARS * 2);
    if (!content) return null;
    if (m.role === "user" && content.length > MAX_CHARS) return null;
    msgs.push({ role: m.role, content });
  }
  let tail = msgs.slice(-MAX_TURNS);
  while (tail.length && tail[0].role !== "user") tail = tail.slice(1);
  for (let i = 0; i < tail.length; i++) {
    if (tail[i].role !== (i % 2 === 0 ? "user" : "assistant")) return null;
  }
  if (!tail.length || tail[tail.length - 1].role !== "user") return null;
  return tail;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = allowedOrigin(request, env);

    if (request.method === "OPTIONS") {
      if (!origin) return new Response(null, { status: 403 });
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "86400",
          Vary: "Origin",
        },
      });
    }

    if (url.pathname !== "/chat") return json({ error: "Topilmadi" }, 404, origin);
    if (request.method !== "POST") return json({ error: "Faqat POST" }, 405, origin);
    if (!origin) return json({ error: "Bu manzildan ruxsat yo'q" }, 403, null);

    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (rateLimited(ip)) {
      return json({ error: "Juda ko'p so'rov. Bir daqiqadan keyin qayta urinib ko'ring." }, 429, origin);
    }

    const text = await request.text();
    if (text.length > MAX_BODY) return json({ error: "Xabar juda uzun" }, 413, origin);
    let body;
    try {
      body = JSON.parse(text);
    } catch {
      return json({ error: "Noto'g'ri so'rov" }, 400, origin);
    }

    const system = Object.hasOwn(SITES, body?.site) ? SITES[body.site] : null;
    if (!system) return json({ error: "Noma'lum sayt" }, 400, origin);
    const messages = cleanMessages(body.messages);
    if (!messages) return json({ error: `Xabarlar noto'g'ri, bo'sh yoki ${MAX_CHARS} belgidan uzun` }, 400, origin);

    if (!env.ANTHROPIC_API_KEY) {
      return json({ error: "Bot sozlanmagan: ANTHROPIC_API_KEY qo'shilmagan" }, 500, origin);
    }

    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

    try {
      const response = await client.beta.messages.create({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        // Oddiy savol-javob uchun past effort yetarli: tezroq va arzonroq.
        output_config: { effort: "low" },
        // Model so'rovni rad etsa, server avtomatik boshqa modelda qayta urinadi.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        cache_control: { type: "ephemeral" },
        system,
        messages,
      });

      if (response.stop_reason === "refusal") {
        return json({ reply: "Kechirasiz, bu savolga javob bera olmayman. Do'kon yoki xizmat haqida boshqa savolingiz bormi?" }, 200, origin);
      }

      const reply = response.content
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("")
        .trim();

      if (!reply) {
        return json({ error: "Javob olinmadi, qayta urinib ko'ring." }, 502, origin);
      }
      return json({ reply }, 200, origin);
    } catch (error) {
      if (error instanceof Anthropic.RateLimitError) {
        return json({ error: "Bot hozir band. Birozdan keyin qayta yozing." }, 503, origin);
      } else if (error instanceof Anthropic.AuthenticationError) {
        console.error("API kalit noto'g'ri yoki bekor qilingan");
        return json({ error: "Bot vaqtincha ishlamayapti." }, 500, origin);
      } else if (error instanceof Anthropic.BadRequestError) {
        console.error("Noto'g'ri so'rov:", error.message);
        return json({ error: "Bot vaqtincha ishlamayapti." }, 500, origin);
      } else if (error instanceof Anthropic.APIError) {
        console.error(`API xatosi ${error.status}:`, error.message);
        return json({ error: "Bot vaqtincha ishlamayapti." }, 502, origin);
      }
      console.error(error);
      return json({ error: "Bot vaqtincha ishlamayapti." }, 500, origin);
    }
  },
};
