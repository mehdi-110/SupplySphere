// Ollama client — self-hosted AI for SupplySphere.
//
// The backend talks to a local Ollama server (see docs/AI.md). There is
// no paid AI API and no API key anywhere: Ollama runs on the same VPS
// (or on localhost in development) and serves a small open model.
//
// Configuration (server/.env):
//   OLLAMA_URL   — base URL of the Ollama server, default http://localhost:11434
//   OLLAMA_MODEL — model name, default llama3.2:3b (small, fits the VPS disk)
//
// Design rule: Ollama is optional. Every function here fails soft —
// it returns null / false instead of throwing — so the app keeps
// working with rule-based answers when Ollama is down or the model
// has not been pulled yet. Nothing in the request path may crash
// because the AI service is unavailable.

const OLLAMA_URL = (process.env.OLLAMA_URL || "http://localhost:11434").replace(
  /\/$/,
  ""
);
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || "llama3.2:3b";
const TIMEOUT_MS = Number(process.env.OLLAMA_TIMEOUT_MS || 30000);

// Cached availability check, so a down Ollama server costs one short
// failed request per minute instead of one per chat message.
let availableCache = { value: null, checkedAt: 0 };
const AVAILABILITY_CACHE_MS = 60 * 1000;

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs || TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// True when the Ollama server answers its version endpoint.
// Never throws.
async function isAvailable() {
  const now = Date.now();
  if (availableCache.value !== null && now - availableCache.checkedAt < AVAILABILITY_CACHE_MS) {
    return availableCache.value;
  }
  let ok = false;
  try {
    const res = await fetchWithTimeout(`${OLLAMA_URL}/api/version`, {}, 5000);
    ok = res.ok;
  } catch (err) {
    ok = false;
  }
  availableCache = { value: ok, checkedAt: now };
  return ok;
}

// Ask the model one question. `system` sets the assistant's role and
// the facts it may use; `prompt` is the user message. Returns the
// reply text, or null when Ollama is unreachable, times out, or
// returns an unusable response. Callers must have a fallback.
async function generate(system, prompt, opts) {
  if (!system || !prompt) {
    return null;
  }
  const o = opts || {};
  try {
    const res = await fetchWithTimeout(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        stream: false,
        keep_alive: -1,
        ...(o.json ? { format: "json" } : {}),
        options: {
          num_predict: o.numPredict || 160,
          temperature: o.temperature != null ? o.temperature : 0.2,
        },
        messages: [
          { role: "system", content: system },
          { role: "user", content: prompt },
        ],
      }),
    }, o.timeoutMs || TIMEOUT_MS);
    if (!res.ok) {
      return null;
    }
    const data = await res.json();
    const text =
      data && data.message && typeof data.message.content === "string"
        ? data.message.content.trim()
        : "";
    return text || null;
  } catch (err) {
    return null;
  }
}

// Model used for replies, for the health/status display.
function modelName() {
  return OLLAMA_MODEL;
}

module.exports = { isAvailable, generate, modelName, OLLAMA_URL };
