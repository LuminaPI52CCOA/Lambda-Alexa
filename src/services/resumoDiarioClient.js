'use strict';

const DEFAULT_TIMEOUT_MS = 4200;

function parsePositiveMs(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : fallback;
}

/**
 * Monta o payload estruturado e minimizado (LGPD) conforme o contrato da Lambda Resumo Diário.
 */
function buildResumoPayload({ requestId, agenda }) {
  return {
    requestId: requestId || null,
    agenda: {
      dentistaPrimeiroNome: agenda?.dentistaPrimeiroNome ?? null,
      tipoDia: agenda?.tipoDia ?? 'HOJE',
      dataReferencia: agenda?.dataReferencia ?? null,
      horaAtual: agenda?.horaAtual ?? null,
      periodoDia: agenda?.periodoDia ?? null,
      primeiroHorario: agenda?.primeiroHorario ?? null,
      ultimoHorario: agenda?.ultimoHorario ?? null,
      resumoNumerico: agenda?.resumoNumerico ?? {
        total: agenda?.totalConsultas ?? 0,
        concluidas: 0,
        restantes: Array.isArray(agenda?.consultasRestantes) ? agenda.consultasRestantes.length : 0,
        confirmadas: 0,
        pendentesConfirmacao: 0,
        canceladas: 0
      },
      proximaConsulta: agenda?.proximaConsulta ?? null,
      consultasRestantes: Array.isArray(agenda?.consultasRestantes) ? agenda.consultasRestantes : [],
      maiorJanelaLivre: agenda?.maiorJanelaLivre ?? null
    }
  };
}

class ResumoDiarioClient {
  constructor(options = {}) {
    this._customClient = options.client || null;
    this._customInvokeCommand = options.InvokeCommand || null;
    this._cachedSdkClient = null;
    this._cachedRegion = null;
  }

  _getLambdaSdk() {
    if (this._customClient && this._customInvokeCommand) {
      return {
        client: this._customClient,
        InvokeCommand: this._customInvokeCommand
      };
    }

    const { LambdaClient, InvokeCommand } = require('@aws-sdk/client-lambda');
    const region = process.env.AWS_REGION_LAMBDA || process.env.AWS_REGION || 'us-east-1';

    if (!this._cachedSdkClient || this._cachedRegion !== region) {
      this._cachedSdkClient = new LambdaClient({ region });
      this._cachedRegion = region;
    }

    return {
      client: this._customClient || this._cachedSdkClient,
      InvokeCommand: this._customInvokeCommand || InvokeCommand
    };
  }

  /**
   * Invoca sincronamente a Lambda Resumo Diário (RequestResponse) com teto rígido de latência.
   * Retorna `null` quando RESUMO_LAMBDA_NAME não está configurado (ambiente local / fallback direto).
   */
  async gerarResumo({ requestId, agenda, functionName, timeoutMs } = {}) {
    const targetFunctionName = (functionName ?? process.env.RESUMO_LAMBDA_NAME ?? '').trim();
    if (!targetFunctionName) {
      return null;
    }

    const effectiveTimeoutMs = parsePositiveMs(
      timeoutMs ?? process.env.RESUMO_TIMEOUT_MS,
      DEFAULT_TIMEOUT_MS
    );

    const { client, InvokeCommand } = this._getLambdaSdk();
    const payload = buildResumoPayload({ requestId, agenda });

    const command = new InvokeCommand({
      FunctionName: targetFunctionName,
      InvocationType: 'RequestResponse',
      Payload: Buffer.from(JSON.stringify(payload), 'utf8')
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), effectiveTimeoutMs);

    try {
      const response = await client.send(command, { abortSignal: controller.signal });

      if (response?.FunctionError) {
        return {
          ok: false,
          textoVoz: null,
          motivo: `LAMBDA_FUNCTION_ERROR_${response.FunctionError}`
        };
      }

      if (!response?.Payload) {
        return {
          ok: false,
          textoVoz: null,
          motivo: 'LAMBDA_EMPTY_PAYLOAD'
        };
      }

      const rawString = Buffer.from(response.Payload).toString('utf8');
      const parsed = JSON.parse(rawString);

      if (parsed?.ok === true && typeof parsed.textoVoz === 'string' && parsed.textoVoz.trim().length > 0) {
        return parsed;
      }

      return {
        ok: false,
        textoVoz: null,
        motivo: parsed?.motivo || 'RESUMO_INVALID_RESPONSE'
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

const resumoDiarioClient = new ResumoDiarioClient();

module.exports = resumoDiarioClient;
module.exports.ResumoDiarioClient = ResumoDiarioClient;
module.exports.buildResumoPayload = buildResumoPayload;
module.exports.DEFAULT_TIMEOUT_MS = DEFAULT_TIMEOUT_MS;
