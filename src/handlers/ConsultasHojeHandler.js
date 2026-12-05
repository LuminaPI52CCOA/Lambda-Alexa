const Alexa = require('ask-sdk-core');
const luminaApiClient = require('../services/luminaApiClient');
const resumoDiarioClient = require('../services/resumoDiarioClient');

const SUPPORTED_INTENTS = new Set(['ConsultasHojeIntent', 'ConsultasAmanhaIntent']);

const ConsultasHojeHandler = {
  canHandle(handlerInput) {
    return Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest'
      && SUPPORTED_INTENTS.has(Alexa.getIntentName(handlerInput.requestEnvelope));
  },
  async handle(handlerInput) {
    const alexaUserId = handlerInput.requestEnvelope.context?.System?.user?.userId;
    const requestId = handlerInput.requestEnvelope.request?.requestId || null;
    const intentName = Alexa.getIntentName(handlerInput.requestEnvelope);
    const isAmanha = intentName === 'ConsultasAmanhaIntent';

    try {
      const backStartedAt = Date.now();
      const agenda = isAmanha
        ? await luminaApiClient.getConsultasAmanha(alexaUserId)
        : await luminaApiClient.getConsultasHoje(alexaUserId);
      const latenciaBackMs = Date.now() - backStartedAt;

      const fallbackSpeak = agenda.mensagemVoz
        || (isAmanha
          ? 'Não encontrei consultas agendadas para amanhã.'
          : 'Não encontrei consultas agendadas para hoje.');

      let speakOutput = fallbackSpeak;
      let fonte = 'FALLBACK';
      let latenciaIaMs = 0;

      const iaStartedAt = Date.now();
      try {
        const resumoIA = await resumoDiarioClient.gerarResumo({
          requestId,
          agenda
        });
        latenciaIaMs = Date.now() - iaStartedAt;

        if (resumoIA?.ok && resumoIA.textoVoz) {
          speakOutput = resumoIA.textoVoz;
          fonte = 'GEMINI';
        }
      } catch (iaError) {
        latenciaIaMs = Date.now() - iaStartedAt;
        console.warn(`[${intentName}] Fallback determinístico acionado:`, iaError.message);
      }

      const totalConsultas = agenda.resumoNumerico?.total ?? agenda.totalConsultas ?? 0;

      console.log(JSON.stringify({
        event: 'resumo_diario_result',
        requestId,
        tipoDia: agenda.tipoDia || (isAmanha ? 'AMANHA' : 'HOJE'),
        fonte,
        latenciaBackMs,
        latenciaIaMs,
        totalConsultas
      }));

      const builder = handlerInput.responseBuilder.speak(speakOutput);

      if (!isAmanha && (agenda.proximaConsulta || (totalConsultas > 0 && agenda.proximoPaciente))) {
        builder.reprompt('Deseja consultar os alertas médicos detalhados do próximo paciente?');
      }

      return builder.getResponse();

    } catch (error) {
      console.error(`[${intentName}] Erro:`, error.response?.data || error.message);

      if (error.response?.status === 404 && error.response?.data?.message?.includes('não vinculado')) {
        const speakOutput = 'Este dispositivo ainda não está vinculado a uma conta Lumina. Por favor, acesse o painel web, gere um código e diga: vincular código, seguido dos números.';
        return handlerInput.responseBuilder
          .speak(speakOutput)
          .getResponse();
      }

      const speakOutput = isAmanha
        ? 'Desculpe, não consegui obter a sua agenda de amanhã. Por favor, tente novamente em instantes.'
        : 'Desculpe, não consegui obter a sua agenda de hoje. Por favor, tente novamente em instantes.';
      return handlerInput.responseBuilder
        .speak(speakOutput)
        .getResponse();
    }
  }
};

module.exports = ConsultasHojeHandler;
