'use strict';

const { buildPrompt } = require('./promptBuilder');
const { generateSummary } = require('./geminiClient');
const { sanitizeVoiceText } = require('./voiceSanitizer');

function emitStructuredLog(entry) {
  console.log(JSON.stringify({
    event: 'gemini_summary',
    requestId: entry.requestId ?? null,
    ok: Boolean(entry.ok),
    modeloUtilizado: entry.modeloUtilizado ?? null,
    latenciaMs: entry.latenciaMs ?? 0,
    charsGerados: entry.charsGerados ?? 0,
    motivoErro: entry.motivoErro ?? null
  }));
}

function createHandler(deps = {}) {
  const promptBuilderFn = deps.buildPrompt || buildPrompt;
  const geminiGenerateFn = deps.generateSummary || generateSummary;
  const sanitizerFn = deps.sanitizeVoiceText || sanitizeVoiceText;
  const logFn = deps.log || emitStructuredLog;

  return async function handler(event) {
    const startedAt = Date.now();
    const requestId = event?.requestId ?? null;

    try {
      if (!event || typeof event !== 'object' || !event.agenda || typeof event.agenda !== 'object') {
        const latenciaMs = Date.now() - startedAt;
        logFn({
          requestId,
          ok: false,
          modeloUtilizado: null,
          latenciaMs,
          charsGerados: 0,
          motivoErro: 'INVALID_PAYLOAD'
        });
        return {
          ok: false,
          textoVoz: null,
          motivo: 'INVALID_PAYLOAD',
          latenciaMs
        };
      }

      const { systemInstruction, userPrompt } = promptBuilderFn(event.agenda);
      const geminiResult = await geminiGenerateFn({ systemInstruction, userPrompt });

      if (!geminiResult?.ok || !geminiResult.text) {
        const latenciaMs = geminiResult?.latenciaMs ?? (Date.now() - startedAt);
        const motivo = geminiResult?.motivo || 'GEMINI_TIMEOUT_OR_UNAVAILABLE';
        logFn({
          requestId,
          ok: false,
          modeloUtilizado: geminiResult?.modeloUtilizado ?? null,
          latenciaMs,
          charsGerados: 0,
          motivoErro: motivo
        });
        return {
          ok: false,
          textoVoz: null,
          motivo,
          latenciaMs
        };
      }

      const sanitized = sanitizerFn(geminiResult.text);
      const latenciaMs = Date.now() - startedAt;

      if (!sanitized.valid || !sanitized.text) {
        const motivo = sanitized.reason || 'INVALID_VOICE_TEXT';
        logFn({
          requestId,
          ok: false,
          modeloUtilizado: geminiResult.modeloUtilizado,
          latenciaMs,
          charsGerados: 0,
          motivoErro: motivo
        });
        return {
          ok: false,
          textoVoz: null,
          motivo,
          latenciaMs
        };
      }

      logFn({
        requestId,
        ok: true,
        modeloUtilizado: geminiResult.modeloUtilizado,
        latenciaMs,
        charsGerados: sanitized.text.length,
        motivoErro: null
      });

      return {
        ok: true,
        textoVoz: sanitized.text,
        modeloUtilizado: geminiResult.modeloUtilizado,
        latenciaMs
      };
    } catch (error) {
      const latenciaMs = Date.now() - startedAt;
      const motivo = 'UNEXPECTED_ERROR';
      logFn({
        requestId,
        ok: false,
        modeloUtilizado: null,
        latenciaMs,
        charsGerados: 0,
        motivoErro: motivo
      });
      return {
        ok: false,
        textoVoz: null,
        motivo,
        latenciaMs
      };
    }
  };
}

exports.handler = createHandler();
exports.createHandler = createHandler;
