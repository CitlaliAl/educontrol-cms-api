import { env } from '../config/env';
import { Errors } from '../utils/errors';

async function proxyMetricsRequest(pathWithQuery: string): Promise<Response> {
  if (!env.metricsApiUrl || !env.metricsAdminApiKey) {
    throw Errors.serviceUnavailable('API de Métricas no configurada en el CMS');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    return await fetch(`${env.metricsApiUrl}${pathWithQuery}`, {
      method: 'GET',
      headers: {
        'X-Admin-Key': env.metricsAdminApiKey,
      },
      signal: controller.signal,
    });
  } catch {
    throw Errors.serviceUnavailable('No fue posible conectar con la API de Métricas');
  } finally {
    clearTimeout(timer);
  }
}

export const metricsProxyService = {
  async forwardJson(endpoint: string, query: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== '') qs.set(k, v);
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const response = await proxyMetricsRequest(`/api/v1/metrics/${endpoint}${suffix}`);
    const body = await response.json().catch(() => ({}));
    return { statusCode: response.status, body };
  },

  async forwardExport(query: Record<string, string | undefined>) {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== '') qs.set(k, v);
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const response = await proxyMetricsRequest(`/api/v1/metrics/export${suffix}`);
    const contentType = response.headers.get('content-type') || 'application/json';
    const text = await response.text();
    return { statusCode: response.status, contentType, text };
  },
};
