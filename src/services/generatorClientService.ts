import { env } from '../config/env';
import { Errors } from '../utils/errors';

export interface GenerationRequestPayload {
  article_id: string;
  snapshot_id: string;
  slug: string;
  content_snapshot: Record<string, unknown>;
  checksum_sha256: string;
  idempotency_key: string;
}

export interface GenerationTriggerResult {
  ok: boolean;
  generation_id?: string;
  job_id?: string;
  status?: string;
  error_code?: string;
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export const generatorClientService = {
  async requestGeneration(payload: GenerationRequestPayload): Promise<GenerationTriggerResult> {
    if (!env.generatorApiUrl) {
      return { ok: false, error_code: 'GENERATOR_NOT_CONFIGURED' };
    }

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Idempotency-Key': payload.idempotency_key,
      };
      if (env.generatorApiKey) {
        headers['X-Service-Key'] = env.generatorApiKey;
      }

      const response = await fetchWithTimeout(`${env.generatorApiUrl}/api/v1/generations`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          article_id: payload.article_id,
          snapshot_id: payload.snapshot_id,
          slug: payload.slug,
          content_snapshot: payload.content_snapshot,
          checksum_sha256: payload.checksum_sha256,
        }),
      });

      if (!response.ok) {
        return { ok: false, error_code: `GENERATOR_HTTP_${response.status}` };
      }

      const data = (await response.json()) as {
        generation_id?: string;
        job_id?: string;
        status?: string;
      };
      return {
        ok: true,
        generation_id: data.generation_id,
        job_id: data.job_id,
        status: data.status || 'queued',
      };
    } catch {
      return { ok: false, error_code: 'GENERATOR_UNREACHABLE' };
    }
  },

  async listGenerations(params: { article_id?: string; status?: string; limit?: number }) {
    if (!env.generatorApiUrl) {
      return { items: [], configured: false };
    }

    const qs = new URLSearchParams();
    if (params.article_id) qs.set('article_id', params.article_id);
    if (params.status) qs.set('status', params.status);
    if (params.limit) qs.set('limit', String(params.limit));

    const headers: Record<string, string> = {};
    if (env.generatorApiKey) {
      headers['X-Service-Key'] = env.generatorApiKey;
    }

    const response = await fetchWithTimeout(
      `${env.generatorApiUrl}/api/v1/generations?${qs.toString()}`,
      { method: 'GET', headers }
    );

    if (!response.ok) {
      throw Errors.serviceUnavailable('No se pudo consultar el historial de generación');
    }

    return response.json();
  },

  async getGeneration(generationId: string) {
    if (!env.generatorApiUrl) {
      throw Errors.serviceUnavailable('API Generadora no configurada');
    }

    const headers: Record<string, string> = {};
    if (env.generatorApiKey) {
      headers['X-Service-Key'] = env.generatorApiKey;
    }

    const response = await fetchWithTimeout(
      `${env.generatorApiUrl}/api/v1/generations/${encodeURIComponent(generationId)}`,
      { method: 'GET', headers }
    );

    if (response.status === 404) {
      throw Errors.notFound('Solicitud de generación no encontrada');
    }
    if (!response.ok) {
      throw Errors.serviceUnavailable('Error al consultar la API Generadora');
    }

    return response.json();
  },

  async retryGeneration(generationId: string, reason?: string, idempotencyKey?: string) {
    if (!env.generatorApiUrl) {
      throw Errors.serviceUnavailable('API Generadora no configurada');
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (env.generatorApiKey) {
      headers['X-Service-Key'] = env.generatorApiKey;
    }
    if (idempotencyKey) {
      headers['Idempotency-Key'] = idempotencyKey;
    }

    const response = await fetchWithTimeout(
      `${env.generatorApiUrl}/api/v1/generations/${encodeURIComponent(generationId)}/retry`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ reason }),
      }
    );

    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { statusCode: response.status, body };
    }
    return { statusCode: response.status, body };
  },
};
