'use strict';

const MIN_CHARS = 15;
const MAX_CHARS = 700;

/**
 * Sanitiza o texto gerado pelo LLM para reprodução segura em voz na Amazon Alexa.
 * Remove formatação markdown, escapa/remove caracteres reservados de SSML (<, >, &)
 * e valida os limites mínimo e máximo de tamanho.
 *
 * @param {string} rawText
 * @returns {{ valid: boolean, text: string | null, reason: string | null }}
 */
function sanitizeVoiceText(rawText) {
  if (typeof rawText !== 'string') {
    return { valid: false, text: null, reason: 'EMPTY_RESPONSE' };
  }

  let text = rawText;

  // Converte links markdown [texto](url) para apenas texto
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1');

  // Remove tags XML/HTML completas se houver, depois remove qualquer < ou > residual
  text = text.replace(/<[^>]*>/g, ' ');
  text = text.replace(/[<>]/g, ' ');

  // Substitui '&' por ' e ' (caractere reservado de SSML)
  text = text.replace(/&/g, ' e ');

  // Remove marcadores de títulos e listas no início das linhas
  text = text.replace(/^\s{0,3}#{1,6}\s+/gm, '');
  text = text.replace(/^\s*[-*•+]\s+/gm, '');
  text = text.replace(/^\s*\d+[.)]\s+/gm, '');

  // Remove formatação markdown inline (negrito, itálico, código, tachado)
  text = text.replace(/```[\s\S]*?```/g, (block) => block.replace(/```/g, ''));
  text = text.replace(/[*_`~#]/g, '');

  // Normaliza quebras de linha e espaços múltiplos
  text = text.replace(/[\r\n]+/g, ' ');
  text = text.replace(/\s{2,}/g, ' ').trim();

  if (text.length < MIN_CHARS) {
    return { valid: false, text: null, reason: 'TEXT_TOO_SHORT' };
  }

  if (text.length > MAX_CHARS) {
    const sliced = text.slice(0, MAX_CHARS);
    const lastPunctuation = Math.max(
      sliced.lastIndexOf('.'),
      sliced.lastIndexOf('!'),
      sliced.lastIndexOf('?')
    );

    if (lastPunctuation >= MIN_CHARS) {
      text = sliced.slice(0, lastPunctuation + 1).trim();
    } else {
      const lastSpace = sliced.lastIndexOf(' ');
      text = (lastSpace >= MIN_CHARS ? sliced.slice(0, lastSpace) : sliced).trim();
    }
  }

  if (text.length < MIN_CHARS || text.length > MAX_CHARS) {
    return { valid: false, text: null, reason: 'TEXT_OUT_OF_BOUNDS' };
  }

  return { valid: true, text, reason: null };
}

module.exports = {
  sanitizeVoiceText,
  MIN_CHARS,
  MAX_CHARS
};
