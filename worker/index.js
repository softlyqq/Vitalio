// Каскад моделей від найпотужнішої до найшвидшої (автоматичний фолбек, якщо старша модель недоступна або вперлася в ліміт)
const MODEL_CASCADE = [
  "gemini-3.5-pro",
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
];
const FAST_MODEL_CASCADE = [
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
];
const MAX_BODY_BYTES = 8 * 1024 * 1024; // 8 MB (достатньо для фото тарілки з телефону)

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

async function callGeminiModel(model, apiKey, payload) {
  const upstream = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...(payload.systemInstruction ? { systemInstruction: payload.systemInstruction } : {}),
        contents: payload.contents,
        generationConfig: payload.generationConfig ?? {
          responseMimeType: "application/json",
          temperature: 0.3,
        },
      }),
    },
  );
  const text = await upstream.text();
  return { status: upstream.status, ok: upstream.ok, text };
}

const worker = {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Серверний проксі для Google Gemini — ключ зберігається ТІЛЬКИ в Cloudflare Secrets (env.GEMINI_API_KEY)
    if (url.pathname === "/api/ai/generate") {
      if (request.method !== "POST") {
        return jsonResponse({ error: "Method not allowed" }, 405);
      }

      const rawBinding = env?.GEMINI_API_KEY;
      const apiKey =
        rawBinding && typeof rawBinding === "object" && typeof rawBinding.get === "function"
          ? await rawBinding.get()
          : rawBinding;
      if (!apiKey || typeof apiKey !== "string" || !apiKey.trim()) {
        return jsonResponse(
          {
            error:
              "AI-сервіс ще активується на сервері (додайте секрет GEMINI_API_KEY у Cloudflare).",
          },
          503,
        );
      }

      const contentLength = Number(request.headers.get("content-length") || "0");
      if (contentLength > MAX_BODY_BYTES) {
        return jsonResponse({ error: "Фото занадто велике (максимум 8 МБ)." }, 413);
      }

      let payload;
      try {
        payload = await request.json();
      } catch {
        return jsonResponse({ error: "Некоректний JSON-запит." }, 400);
      }

      if (!payload || !Array.isArray(payload.contents) || payload.contents.length === 0) {
        return jsonResponse({ error: "Порожній запит до AI." }, 400);
      }

      const cleanKey = apiKey.trim();
      const envModel =
        typeof env?.GEMINI_MODEL === "string" && env.GEMINI_MODEL.trim()
          ? env.GEMINI_MODEL.trim()
          : null;

      const baseCascade = payload.tier === "fast" ? FAST_MODEL_CASCADE : MODEL_CASCADE;
      const modelsToTry = envModel
        ? [envModel, ...baseCascade.filter((m) => m !== envModel)]
        : baseCascade;

      try {
        let lastResult = null;
        for (const model of modelsToTry) {
          const result = await callGeminiModel(model, cleanKey, payload);
          lastResult = result;
          if (result.ok) {
            return new Response(result.text, {
              status: result.status,
              headers: {
                "Content-Type": "application/json; charset=utf-8",
                "Cache-Control": "no-store",
                "X-Vitalio-Model": model,
              },
            });
          }
          // Якщо ключ невірний (401/403) — немає сенсу пробувати інші моделі
          if (result.status === 401 || result.status === 403) {
            break;
          }
        }

        return new Response(lastResult?.text ?? JSON.stringify({ error: "AI недоступний" }), {
          status: lastResult?.status ?? 502,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "no-store",
          },
        });
      } catch {
        return jsonResponse(
          { error: "Не вдалося зв'язатися з AI-сервером. Спробуйте ще раз." },
          502,
        );
      }
    }

    // Усі інші маршрути — статичний PWA-додаток Vitalio з папки ./out
    return env.ASSETS.fetch(request);
  },
};

export default worker;
