'use strict';

const DEFAULT_MODELS = ['gemini-2.5-flash', 'gemini-2.5-flash-lite'];
const DEFAULT_PER_MODEL_TIMEOUT_MS = 3000;
const DEFAULT_TOTAL_BUDGET_MS = 3900;
const MIN_FALLBACK_BUDGET_MS = 1200;
const GEMINI_API_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

function parseModels(modelsEnv) {
  if (!modelsEnv || typeof modelsEnv !== 'string') {
    return [...DEFAULT_MODELS];
  }
  const parsed = modelsEnv
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  return parsed.length > 0 ? parsed : [...DEFAULT_MODELS];
}

function parsePositiveMs(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : fallback;
}

function extractTextFromGeminiResponse(payload) {
  const candidates = payload?.candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return null;
  }

  const parts = candidates[0]?.content?.parts;
  if (!Array.isArray(parts) || parts.length === 0) {
    return null;
  }

  const text = parts
    .map((part) => (typeof part?.text === 'string' ? part.text : ''))
    .join(' ')
    .trim();

  return text || null;
}

/**
 * Chama a Google Gemini REST API com suporte a thinkingBudget: 0, timeout por tentativa
 * e fallback automático para o modelo secundário dentro do orçamento total de latência.
 */
async function generateSummary({ systemInstruction, userPrompt, config = {}, fetchImpl = globalThis.fetch }) {
  const startedAt = Date.now();

  const apiKey = (config.apiKey ?? process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) {
    return {
      ok: false,
      text: null,
      modeloUtilizado: null,
      motivo: 'GEMINI_API_KEY_MISSING',
      latenciaMs: Date.now() - startedAt
    };
  }

  if (typeof fetchImpl !== 'function') {
    return {
      ok: false,
      text: null,
      modeloUtilizado: null,
      motivo: 'FETCH_UNAVAILABLE',
      latenciaMs: Date.now() - startedAt
    };
  }

  const models = Array.isArray(config.models) && config.models.length > 0
    ? config.models
    : parseModels(process.env.GEMINI_MODELS);

  const perModelTimeoutMs = parsePositiveMs(
    config.timeoutMs ?? process.env.GEMINI_TIMEOUT_MS,
    DEFAULT_PER_MODEL_TIMEOUT_MS
  );
  const totalBudgetMs = parsePositiveMs(
    config.totalBudgetMs ?? process.env.TOTAL_BUDGET_MS,
    DEFAULT_TOTAL_BUDGET_MS
  );
  const minFallbackBudgetMs = parsePositiveMs(
    config.minFallbackBudgetMs,
    MIN_FALLBACK_BUDGET_MS
  );

  const requestBody = JSON.stringify({
    system_instruction: {
      parts: [{ text: systemInstruction }]
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: userPrompt }]
      }
    ],
    generationConfig: {
      temperature: 0.4,
      maxOutputTokens: 220,
      thinkingConfig: {
        thinkingBudget: 0
      }
    }
  });

  let lastReason = 'GEMINI_TIMEOUT_OR_UNAVAILABLE';

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const elapsed = Date.now() - startedAt;
    const remainingBudget = totalBudgetMs - elapsed;

    if (i > 0 && remainingBudget < minFallbackBudgetMs) {
      lastReason = 'BUDGET_EXHAUSTED_BEFORE_FALLBACK';
      break;
    }

    const attemptTimeoutMs = Math.min(perModelTimeoutMs, Math.max(remainingBudget, 1));
    const url = `${GEMINI_API_BASE_URL}/${encodeURIComponent(model)}:generateContent`;

    try {
      const response = await fetchImpl(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: requestBody,
        signal: AbortSignal.timeout(attemptTimeoutMs)
      });

      if (!response.ok) {
        lastReason = `GEMINI_HTTP_${response.status}`;
        continue;
      }

      const data = await response.json();
      const text = extractTextFromGeminiResponse(data);

      if (!text) {
        lastReason = 'GEMINI_EMPTY_CANDIDATE';
        continue;
      }

      return {
        ok: true,
        text,
        modeloUtilizado: model,
        motivo: null,
        latenciaMs: Date.now() - startedAt
      };
    } catch (error) {
      const isTimeout = error?.name === 'TimeoutError' || error?.name === 'AbortError';
      lastReason = isTimeout ? 'GEMINI_TIMEOUT' : 'GEMINI_NETWORK_ERROR';
    }
  }

  return {
    ok: false,
    text: null,
    modeloUtilizado: null,
    motivo: lastReason,
    latenciaMs: Date.now() - startedAt
  };
}

module.exports = {
  generateSummary,
  parseModels,
  extractTextFromGeminiResponse,
  DEFAULT_MODELS,
  DEFAULT_PER_MODEL_TIMEOUT_MS,
  DEFAULT_TOTAL_BUDGET_MS,
  MIN_FALLBACK_BUDGET_MS
};
