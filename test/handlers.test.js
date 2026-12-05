const { test, describe } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const LaunchRequestHandler = require('../src/handlers/LaunchRequestHandler');
const VincularIntentHandler = require('../src/handlers/VincularIntentHandler');
const ProximaConsultaHandler = require('../src/handlers/ProximaConsultaHandler');
const ConsultasHojeHandler = require('../src/handlers/ConsultasHojeHandler');
const AlertaAnamneseHandler = require('../src/handlers/AlertaAnamneseHandler');
const { HelpIntentHandler, CancelAndStopIntentHandler } = require('../src/handlers/StandardHandlers');
const luminaApiClient = require('../src/services/luminaApiClient');
const resumoDiarioClient = require('../src/services/resumoDiarioClient');
const { ResumoDiarioClient } = require('../src/services/resumoDiarioClient');

function createMockHandlerInput(intentName = 'ConsultasHojeIntent') {
  let spoken = null;
  let reprompted = null;
  const responseBuilder = {
    speak(text) {
      spoken = text;
      return this;
    },
    reprompt(text) {
      reprompted = text;
      return this;
    },
    getResponse() {
      return { spoken, reprompted };
    }
  };

  return {
    requestEnvelope: {
      request: {
        type: 'IntentRequest',
        requestId: 'amzn1.echo-api.request.test-123',
        intent: { name: intentName }
      },
      context: {
        System: {
          user: { userId: 'amzn1.ask.account.TEST' }
        }
      }
    },
    responseBuilder
  };
}

describe('Testes da AWS Lambda Lumina Alexa', () => {

  test('Interaction Model pt-BR.json deve ser um JSON válido com todos os Intents', () => {
    const modelPath = path.join(__dirname, '../skill-package/interactionModels/custom/pt-BR.json');
    const content = fs.readFileSync(modelPath, 'utf8');
    const json = JSON.parse(content);

    assert.ok(json.interactionModel);
    assert.strictEqual(json.interactionModel.languageModel.invocationName, 'lumina');

    const intentNames = json.interactionModel.languageModel.intents.map(i => i.name);
    assert.ok(intentNames.includes('ProximaConsultaIntent'));
    assert.ok(intentNames.includes('ConsultasHojeIntent'));
    assert.ok(intentNames.includes('ConsultasAmanhaIntent'));
    assert.ok(intentNames.includes('AlertaAnamneseIntent'));
    assert.ok(intentNames.includes('VincularDispositivoIntent'));
    assert.ok(intentNames.includes('AMAZON.HelpIntent'));
    assert.ok(intentNames.includes('AMAZON.StopIntent'));
  });

  test('LuminaApiClient deve expor os métodos principais', () => {
    assert.strictEqual(typeof luminaApiClient.login, 'function');
    assert.strictEqual(typeof luminaApiClient.vincularPin, 'function');
    assert.strictEqual(typeof luminaApiClient.getProximaConsulta, 'function');
    assert.strictEqual(typeof luminaApiClient.getConsultasHoje, 'function');
    assert.strictEqual(typeof luminaApiClient.getConsultasAmanha, 'function');
    assert.strictEqual(typeof luminaApiClient.getAlertaAnamnese, 'function');
  });

  test('LaunchRequestHandler canHandle deve validar tipo LaunchRequest', () => {
    const inputLaunch = {
      requestEnvelope: {
        request: { type: 'LaunchRequest' }
      }
    };
    const inputIntent = {
      requestEnvelope: {
        request: { type: 'IntentRequest', intent: { name: 'ProximaConsultaIntent' } }
      }
    };

    assert.strictEqual(LaunchRequestHandler.canHandle(inputLaunch), true);
    assert.strictEqual(LaunchRequestHandler.canHandle(inputIntent), false);
  });

  test('VincularIntentHandler canHandle deve validar VincularDispositivoIntent', () => {
    const input = {
      requestEnvelope: {
        request: {
          type: 'IntentRequest',
          intent: { name: 'VincularDispositivoIntent' }
        }
      }
    };

    assert.strictEqual(VincularIntentHandler.canHandle(input), true);
  });

  test('ProximaConsultaHandler canHandle deve validar ProximaConsultaIntent', () => {
    const input = {
      requestEnvelope: {
        request: {
          type: 'IntentRequest',
          intent: { name: 'ProximaConsultaIntent' }
        }
      }
    };

    assert.strictEqual(ProximaConsultaHandler.canHandle(input), true);
  });

  test('ConsultasHojeHandler canHandle deve validar ConsultasHojeIntent e ConsultasAmanhaIntent', () => {
    const inputHoje = {
      requestEnvelope: {
        request: {
          type: 'IntentRequest',
          intent: { name: 'ConsultasHojeIntent' }
        }
      }
    };
    const inputAmanha = {
      requestEnvelope: {
        request: {
          type: 'IntentRequest',
          intent: { name: 'ConsultasAmanhaIntent' }
        }
      }
    };

    assert.strictEqual(ConsultasHojeHandler.canHandle(inputHoje), true);
    assert.strictEqual(ConsultasHojeHandler.canHandle(inputAmanha), true);
  });

  test('AlertaAnamneseHandler canHandle deve validar AlertaAnamneseIntent', () => {
    const input = {
      requestEnvelope: {
        request: {
          type: 'IntentRequest',
          intent: { name: 'AlertaAnamneseIntent' }
        }
      }
    };

    assert.strictEqual(AlertaAnamneseHandler.canHandle(input), true);
  });

  test('StandardHandlers devem responder adequadamente a Help e Stop', () => {
    const inputHelp = {
      requestEnvelope: {
        request: { type: 'IntentRequest', intent: { name: 'AMAZON.HelpIntent' } }
      }
    };
    const inputStop = {
      requestEnvelope: {
        request: { type: 'IntentRequest', intent: { name: 'AMAZON.StopIntent' } }
      }
    };

    assert.strictEqual(HelpIntentHandler.canHandle(inputHelp), true);
    assert.strictEqual(CancelAndStopIntentHandler.canHandle(inputStop), true);
  });

  test('ConsultasHojeHandler deve usar textoVoz da Lambda Resumo Diário no fluxo feliz com reprompt', async () => {
    const originalGetConsultasHoje = luminaApiClient.getConsultasHoje;
    const originalGerarResumo = resumoDiarioClient.gerarResumo;

    try {
      luminaApiClient.getConsultasHoje = async () => ({
        totalConsultas: 4,
        mensagemVoz: 'Fallback determinístico',
        dentistaPrimeiroNome: 'Carlos',
        periodoDia: 'TARDE',
        resumoNumerico: { total: 4, concluidas: 2, restantes: 2, confirmadas: 4, pendentesConfirmacao: 0, canceladas: 0 },
        proximaConsulta: {
          horarioInicio: '14:00',
          horarioFim: '15:00',
          primeiroNomePaciente: 'Maria',
          status: 'CONFIRMADA',
          especialidade: 'Endodontia',
          alertasCriticos: []
        },
        consultasRestantes: []
      });

      resumoDiarioClient.gerarResumo = async () => ({
        ok: true,
        textoVoz: 'Boa tarde, Doutor Carlos! Faltam 2 consultas hoje e a próxima é com Maria às 14 horas.',
        modeloUtilizado: 'gemini-2.5-flash',
        latenciaMs: 950
      });

      const response = await ConsultasHojeHandler.handle(createMockHandlerInput());

      assert.strictEqual(
        response.spoken,
        'Boa tarde, Doutor Carlos! Faltam 2 consultas hoje e a próxima é com Maria às 14 horas.'
      );
      assert.strictEqual(
        response.reprompted,
        'Deseja consultar os alertas médicos detalhados do próximo paciente?'
      );
    } finally {
      luminaApiClient.getConsultasHoje = originalGetConsultasHoje;
      resumoDiarioClient.gerarResumo = originalGerarResumo;
    }
  });

  test('ConsultasHojeHandler deve acionar IA mesmo com totalConsultas == 0 e encerrar sem reprompt', async () => {
    const originalGetConsultasHoje = luminaApiClient.getConsultasHoje;
    const originalGerarResumo = resumoDiarioClient.gerarResumo;
    let iaChamada = false;

    try {
      luminaApiClient.getConsultasHoje = async () => ({
        totalConsultas: 0,
        mensagemVoz: 'Doutor Carlos, você não possui consultas agendadas para hoje.',
        dentistaPrimeiroNome: 'Carlos',
        periodoDia: 'MANHA',
        resumoNumerico: { total: 0, concluidas: 0, restantes: 0, confirmadas: 0, pendentesConfirmacao: 0, canceladas: 0 },
        proximaConsulta: null,
        consultasRestantes: [],
        maiorJanelaLivre: null
      });

      resumoDiarioClient.gerarResumo = async () => {
        iaChamada = true;
        return {
          ok: true,
          textoVoz: 'Bom dia, Doutor Carlos! Sua agenda está totalmente livre hoje, sem consultas agendadas.',
          modeloUtilizado: 'gemini-2.5-flash',
          latenciaMs: 700
        };
      };

      const response = await ConsultasHojeHandler.handle(createMockHandlerInput());

      assert.strictEqual(iaChamada, true);
      assert.strictEqual(
        response.spoken,
        'Bom dia, Doutor Carlos! Sua agenda está totalmente livre hoje, sem consultas agendadas.'
      );
      assert.strictEqual(response.reprompted, null);
    } finally {
      luminaApiClient.getConsultasHoje = originalGetConsultasHoje;
      resumoDiarioClient.gerarResumo = originalGerarResumo;
    }
  });

  test('ConsultasHojeHandler deve acionar fallback determinístico em caso de timeout ou erro do AWS SDK', async () => {
    const originalGetConsultasHoje = luminaApiClient.getConsultasHoje;
    const originalGerarResumo = resumoDiarioClient.gerarResumo;

    try {
      luminaApiClient.getConsultasHoje = async () => ({
        totalConsultas: 3,
        mensagemVoz: 'Doutor Carlos, você tem 3 consultas agendadas hoje. A próxima é às 14 horas e 00 minutos com Maria.',
        proximaConsulta: { primeiroNomePaciente: 'Maria' },
        resumoNumerico: { total: 3, concluidas: 0, restantes: 3, confirmadas: 3, pendentesConfirmacao: 0, canceladas: 0 }
      });

      resumoDiarioClient.gerarResumo = async () => {
        const err = new Error('Request aborted');
        err.name = 'AbortError';
        throw err;
      };

      const response = await ConsultasHojeHandler.handle(createMockHandlerInput());

      assert.strictEqual(
        response.spoken,
        'Doutor Carlos, você tem 3 consultas agendadas hoje. A próxima é às 14 horas e 00 minutos com Maria.'
      );
      assert.strictEqual(
        response.reprompted,
        'Deseja consultar os alertas médicos detalhados do próximo paciente?'
      );
    } finally {
      luminaApiClient.getConsultasHoje = originalGetConsultasHoje;
      resumoDiarioClient.gerarResumo = originalGerarResumo;
    }
  });

  test('ConsultasHojeHandler deve usar agenda.mensagemVoz quando RESUMO_LAMBDA_NAME estiver vazio', async () => {
    const originalGetConsultasHoje = luminaApiClient.getConsultasHoje;
    const originalEnvName = process.env.RESUMO_LAMBDA_NAME;

    try {
      delete process.env.RESUMO_LAMBDA_NAME;
      luminaApiClient.getConsultasHoje = async () => ({
        totalConsultas: 1,
        mensagemVoz: 'Doutor Carlos, você tem 1 consulta agendada hoje.',
        proximaConsulta: { primeiroNomePaciente: 'Ana' },
        resumoNumerico: { total: 1, concluidas: 0, restantes: 1, confirmadas: 1, pendentesConfirmacao: 0, canceladas: 0 }
      });

      const response = await ConsultasHojeHandler.handle(createMockHandlerInput());

      assert.strictEqual(response.spoken, 'Doutor Carlos, você tem 1 consulta agendada hoje.');
    } finally {
      luminaApiClient.getConsultasHoje = originalGetConsultasHoje;
      if (originalEnvName === undefined) {
        delete process.env.RESUMO_LAMBDA_NAME;
      } else {
        process.env.RESUMO_LAMBDA_NAME = originalEnvName;
      }
    }
  });

  test('ResumoDiarioClient deve invocar Lambda via RequestResponse, tratar FunctionError e abortar no timeout', async () => {
    class FakeInvokeCommand {
      constructor(input) {
        this.input = input;
      }
    }

    // 1. Sucesso
    let capturedCommand = null;
    const clientOk = new ResumoDiarioClient({
      InvokeCommand: FakeInvokeCommand,
      client: {
        send: async (cmd) => {
          capturedCommand = cmd;
          return {
            Payload: Buffer.from(JSON.stringify({
              ok: true,
              textoVoz: 'Resumo natural gerado com sucesso.',
              modeloUtilizado: 'gemini-2.5-flash'
            }))
          };
        }
      }
    });

    const okResult = await clientOk.gerarResumo({
      requestId: 'req-1',
      functionName: 'lumina-resumo-diario-dev',
      agenda: { dentistaPrimeiroNome: 'Carlos', periodoDia: 'MANHA', totalConsultas: 2 }
    });

    assert.strictEqual(okResult.ok, true);
    assert.strictEqual(capturedCommand.input.FunctionName, 'lumina-resumo-diario-dev');
    assert.strictEqual(capturedCommand.input.InvocationType, 'RequestResponse');

    // 2. FunctionError
    const clientErr = new ResumoDiarioClient({
      InvokeCommand: FakeInvokeCommand,
      client: {
        send: async () => ({ FunctionError: 'Unhandled', Payload: Buffer.from('{}') })
      }
    });

    const errResult = await clientErr.gerarResumo({
      requestId: 'req-2',
      functionName: 'lumina-resumo-diario-dev',
      agenda: { totalConsultas: 0 }
    });
    assert.strictEqual(errResult.ok, false);
    assert.strictEqual(errResult.motivo, 'LAMBDA_FUNCTION_ERROR_Unhandled');

    // 3. Timeout via AbortController
    const clientSlow = new ResumoDiarioClient({
      InvokeCommand: FakeInvokeCommand,
      client: {
        send: (_cmd, { abortSignal }) => new Promise((_resolve, reject) => {
          abortSignal.addEventListener('abort', () => {
            const abortError = new Error('Timeout exceeded');
            abortError.name = 'AbortError';
            reject(abortError);
          });
        })
      }
    });

    await assert.rejects(
      () => clientSlow.gerarResumo({
        requestId: 'req-3',
        functionName: 'lumina-resumo-diario-dev',
        timeoutMs: 30,
        agenda: { totalConsultas: 1 }
      }),
      { name: 'AbortError' }
    );
  });

  test('ConsultasHojeHandler deve atender ConsultasAmanhaIntent chamando /consultas/amanha sem reprompt de próximo paciente', async () => {
    const originalGetConsultasAmanha = luminaApiClient.getConsultasAmanha;
    const originalGerarResumo = resumoDiarioClient.gerarResumo;
    let payloadEnviado = null;

    try {
      luminaApiClient.getConsultasAmanha = async () => ({
        totalConsultas: 5,
        tipoDia: 'AMANHA',
        mensagemVoz: 'Doutor Carlos, para amanhã você tem 5 consultas agendadas, começando às 09 horas e 00 minutos com Maria.',
        dentistaPrimeiroNome: 'Carlos',
        periodoDia: 'NOITE',
        resumoNumerico: { total: 5, concluidas: 0, restantes: 5, confirmadas: 4, pendentesConfirmacao: 1, canceladas: 0 },
        proximaConsulta: {
          horarioInicio: '09:00',
          horarioFim: '10:00',
          primeiroNomePaciente: 'Maria',
          status: 'CONFIRMADA',
          especialidade: 'Endodontia',
          alertasCriticos: []
        },
        consultasRestantes: []
      });

      resumoDiarioClient.gerarResumo = async (args) => {
        payloadEnviado = args;
        return {
          ok: true,
          textoVoz: 'Boa noite, Doutor Carlos! Para amanhã você tem 5 consultas planejadas, começando às 9 horas com Maria.',
          modeloUtilizado: 'gemini-2.5-flash',
          latenciaMs: 850
        };
      };

      const response = await ConsultasHojeHandler.handle(createMockHandlerInput('ConsultasAmanhaIntent'));

      assert.strictEqual(payloadEnviado.agenda.tipoDia, 'AMANHA');
      assert.strictEqual(
        response.spoken,
        'Boa noite, Doutor Carlos! Para amanhã você tem 5 consultas planejadas, começando às 9 horas com Maria.'
      );
      assert.strictEqual(response.reprompted, null);
    } finally {
      luminaApiClient.getConsultasAmanha = originalGetConsultasAmanha;
      resumoDiarioClient.gerarResumo = originalGerarResumo;
    }
  });

  test('ConsultasHojeHandler deve acionar fallback determinístico em ConsultasAmanhaIntent quando IA falhar', async () => {
    const originalGetConsultasAmanha = luminaApiClient.getConsultasAmanha;
    const originalGerarResumo = resumoDiarioClient.gerarResumo;

    try {
      luminaApiClient.getConsultasAmanha = async () => ({
        totalConsultas: 2,
        tipoDia: 'AMANHA',
        mensagemVoz: 'Doutor Carlos, para amanhã você tem 2 consultas agendadas, começando às 09 horas e 00 minutos com Maria.',
        proximaConsulta: { primeiroNomePaciente: 'Maria' },
        resumoNumerico: { total: 2, concluidas: 0, restantes: 2, confirmadas: 2, pendentesConfirmacao: 0, canceladas: 0 }
      });

      resumoDiarioClient.gerarResumo = async () => {
        throw new Error('Lambda timeout');
      };

      const response = await ConsultasHojeHandler.handle(createMockHandlerInput('ConsultasAmanhaIntent'));

      assert.strictEqual(
        response.spoken,
        'Doutor Carlos, para amanhã você tem 2 consultas agendadas, começando às 09 horas e 00 minutos com Maria.'
      );
      assert.strictEqual(response.reprompted, null);
    } finally {
      luminaApiClient.getConsultasAmanha = originalGetConsultasAmanha;
      resumoDiarioClient.gerarResumo = originalGerarResumo;
    }
  });
});
