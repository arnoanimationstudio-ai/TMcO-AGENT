/**
 * Cloudflare Dual Connection Architecture & API Client
 *
 * Mode A: "rest_api" (DEFAULT)
 * - Direct Cloudflare Workers AI REST API:
 *   POST https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}
 *   (or ${corsProxyPrefix}https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model})
 * - Headers: Authorization: Bearer ${apiToken}, Content-Type: application/json
 * - Body: { messages, stream: false }
 * - Strict parser: reads rawText once, JSON.parse, extracts error from data.errors?.[0]?.message,
 *   extracts reply from data.result?.response ?? data.result?.choices?.[0]?.message?.content.
 * - Detects browser CORS/preflight TypeError and throws actionable CORS_OR_NETWORK_ERROR diagnostic.
 *
 * Mode B: "worker_proxy"
 * - Cloudflare Worker Proxy Endpoint:
 *   GET ${workerBaseUrl}/api/ping
 *   GET ${workerBaseUrl}/api/models
 *   POST ${workerBaseUrl}/api/chat
 * - Headers: Content-Type: application/json, optional Authorization: Bearer ${workerBearerToken}
 * - Body: { model, messages, userId, stream: false }
 *
 * Strict Zero-Mock Policy:
 * - NO fake delays, NO synthetic fallback text, NO offline replies.
 * - Every request uses real fetch() and measures performance.now() round-trip latency.
 * - All calls logged to localStorage["cf_request_logs"] (latest 100 entries).
 */

import { CloudflareConnectionMode, WorkerMonthlyUsage } from '../types/logistics';

export const DEFAULT_CONNECTION_MODE: CloudflareConnectionMode = 'rest_api';
export const DEFAULT_SELECTED_MODEL = '@cf/meta/llama-3.1-8b-instruct';
export const DEFAULT_WORKER_BASE_URL = 'https://panel-ai-worker.arnoanimationstudio.workers.dev';

export const CURATED_CLOUDFLARE_MODELS: string[] = [
  '@cf/meta/llama-3.1-8b-instruct',
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  '@cf/google/gemma-3-12b-it',
  '@cf/mistral/mistral-7b-instruct-v0.1',
];

export interface WorkerTiming {
  upstreamMs?: number | null;
  totalWorkerMs?: number | null;
  colo?: string | null;
  serverTime?: string | null;
}

export interface WorkerUsage {
  used: number;
  limit: number;
  month: string;
}

export interface WorkerChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface RequestLogEntry {
  id: string;
  timestamp: string; // ISO string
  mode: CloudflareConnectionMode;
  method: string;
  path: string;
  url: string;
  model: string;
  status: number | 'NETWORK_ERROR' | 'CORS_OR_NETWORK_ERROR';
  statusText: string;
  clientRttMs: number;
  totalWorkerMs?: number | null;
  upstreamMs?: number | null;
  colo?: string | null;
  requestId?: string | null;
  serverTime?: string | null;
  error?: string | null;
}

export class CloudflareApiError extends Error {
  status: number | 'NETWORK_ERROR' | 'CORS_OR_NETWORK_ERROR';
  url: string;
  method: string;
  mode: CloudflareConnectionMode;
  rawResponse?: string;
  clientRttMs: number;
  isCorsError?: boolean;

  constructor(params: {
    message: string;
    status: number | 'NETWORK_ERROR' | 'CORS_OR_NETWORK_ERROR';
    url: string;
    method: string;
    mode: CloudflareConnectionMode;
    rawResponse?: string;
    clientRttMs: number;
    isCorsError?: boolean;
  }) {
    super(params.message);
    this.name = 'CloudflareApiError';
    this.status = params.status;
    this.url = params.url;
    this.method = params.method;
    this.mode = params.mode;
    this.rawResponse = params.rawResponse;
    this.clientRttMs = params.clientRttMs;
    this.isCorsError = params.isCorsError;
  }
}

// Backwards-compatibility alias
export const WorkerHttpError = CloudflareApiError;

// ==========================================
// Token & String Sanitizers
// ==========================================

export function cleanBearerToken(token: string | undefined | null): string {
  if (!token) return '';
  return token.trim().replace(/^bearer\s+/i, '').trim();
}

export function cleanUrl(url: string | undefined | null): string {
  if (!url) return '';
  return url.trim().replace(/\/+$/, '');
}

export function cleanAccountId(id: string | undefined | null): string {
  if (!id) return '';
  return id.replace(/\s+/g, '').trim();
}

// ==========================================
// LocalStorage Persistence Helpers
// ==========================================

export function getCfConnectionMode(): CloudflareConnectionMode {
  try {
    const val = localStorage.getItem('cf_connection_mode');
    if (val === 'worker_proxy' || val === 'rest_api') {
      return val;
    }
  } catch {
    // Ignore storage issues
  }
  return DEFAULT_CONNECTION_MODE;
}

export function setCfConnectionMode(mode: CloudflareConnectionMode): CloudflareConnectionMode {
  try {
    localStorage.setItem('cf_connection_mode', mode);
  } catch {
    // Ignore
  }
  return mode;
}

export function getCfAccountId(): string {
  try {
    return cleanAccountId(localStorage.getItem('cf_account_id'));
  } catch {
    return '';
  }
}

export function setCfAccountId(id: string): string {
  const cleaned = cleanAccountId(id);
  try {
    if (cleaned) {
      localStorage.setItem('cf_account_id', cleaned);
    } else {
      localStorage.removeItem('cf_account_id');
    }
  } catch {
    // Ignore
  }
  return cleaned;
}

export function getCfApiToken(): string {
  try {
    return cleanBearerToken(localStorage.getItem('cf_api_token'));
  } catch {
    return '';
  }
}

export function setCfApiToken(token: string): string {
  const cleaned = cleanBearerToken(token);
  try {
    if (cleaned) {
      localStorage.setItem('cf_api_token', cleaned);
    } else {
      localStorage.removeItem('cf_api_token');
    }
  } catch {
    // Ignore
  }
  return cleaned;
}

export function getWorkerBaseUrl(): string {
  try {
    const val = localStorage.getItem('cf_worker_base_url');
    if (val && val.trim()) {
      return cleanUrl(val);
    }
  } catch {
    // Ignore
  }
  return DEFAULT_WORKER_BASE_URL.replace(/\/+$/, '');
}

export function setWorkerBaseUrl(url: string): string {
  const cleaned = cleanUrl(url) || DEFAULT_WORKER_BASE_URL;
  try {
    localStorage.setItem('cf_worker_base_url', cleaned);
  } catch {
    // Ignore
  }
  return cleaned;
}

export function getWorkerBearerToken(): string {
  try {
    return cleanBearerToken(localStorage.getItem('cf_worker_bearer_token'));
  } catch {
    return '';
  }
}

export function setWorkerBearerToken(token: string): string {
  const cleaned = cleanBearerToken(token);
  try {
    if (cleaned) {
      localStorage.setItem('cf_worker_bearer_token', cleaned);
    } else {
      localStorage.removeItem('cf_worker_bearer_token');
    }
  } catch {
    // Ignore
  }
  return cleaned;
}

export function getCfSelectedModel(): string {
  try {
    const val = localStorage.getItem('cf_selected_model');
    if (val && val.trim()) {
      return val.trim();
    }
  } catch {
    // Ignore
  }
  return DEFAULT_SELECTED_MODEL;
}

export function setCfSelectedModel(model: string): string {
  const cleaned = (model || '').trim() || DEFAULT_SELECTED_MODEL;
  try {
    localStorage.setItem('cf_selected_model', cleaned);
  } catch {
    // Ignore
  }
  return cleaned;
}

export function getCfCorsProxyPrefix(): string {
  try {
    return (localStorage.getItem('cf_cors_proxy_prefix') || '').trim();
  } catch {
    return '';
  }
}

export function setCfCorsProxyPrefix(prefix: string): string {
  const cleaned = (prefix || '').trim();
  try {
    if (cleaned) {
      localStorage.setItem('cf_cors_proxy_prefix', cleaned);
    } else {
      localStorage.removeItem('cf_cors_proxy_prefix');
    }
  } catch {
    // Ignore
  }
  return cleaned;
}

export function getRequestLogs(): RequestLogEntry[] {
  try {
    const raw = localStorage.getItem('cf_request_logs');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendRequestLog(entry: RequestLogEntry): RequestLogEntry[] {
  try {
    const current = getRequestLogs();
    const updated = [entry, ...current].slice(0, 100);
    localStorage.setItem('cf_request_logs', JSON.stringify(updated));
    return updated;
  } catch {
    return [entry];
  }
}

export function clearRequestLogs(): void {
  try {
    localStorage.removeItem('cf_request_logs');
  } catch {
    // Ignore
  }
}

export function exportRequestLogsJson(): string {
  const logs = getRequestLogs();
  return JSON.stringify(logs, null, 2);
}

// ==========================================
// Mode A: Direct Cloudflare REST API Engine
// ==========================================

export async function liveRestApiChat(params: {
  accountId?: string;
  apiToken?: string;
  model: string;
  messages: WorkerChatMessage[];
  corsProxyPrefix?: string;
}): Promise<{
  reply: string;
  log: RequestLogEntry;
  clientRttMs: number;
  requestId?: string;
}> {
  const accountId = cleanAccountId(params.accountId ?? getCfAccountId());
  const apiToken = cleanBearerToken(params.apiToken ?? getCfApiToken());
  const model = (params.model || getCfSelectedModel()).trim();
  const corsPrefix = (params.corsProxyPrefix ?? getCfCorsProxyPrefix()).trim();

  if (!accountId) {
    throw new CloudflareApiError({
      message: 'Cloudflare Account ID is required for direct REST API mode. Please configure it in settings.',
      status: 'NETWORK_ERROR',
      url: `https://api.cloudflare.com/client/v4/accounts/{accountId}/ai/run/${model}`,
      method: 'POST',
      mode: 'rest_api',
      clientRttMs: 0,
    });
  }

  if (!apiToken) {
    throw new CloudflareApiError({
      message: 'Cloudflare API Token is required for direct REST API mode. Please configure it in settings.',
      status: 'NETWORK_ERROR',
      url: `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`,
      method: 'POST',
      mode: 'rest_api',
      clientRttMs: 0,
    });
  }

  const rawUrl = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`;
  const targetUrl = corsPrefix ? `${corsPrefix}${rawUrl}` : rawUrl;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    Authorization: `Bearer ${apiToken}`,
  };

  const bodyPayload = JSON.stringify({
    messages: params.messages,
    stream: false,
  });

  const t0 = performance.now();
  let res: Response;
  let rawText = '';
  let clientRttMs = 0;

  try {
    res = await fetch(targetUrl, {
      method: 'POST',
      headers,
      body: bodyPayload,
      cache: 'no-store',
    });
    rawText = await res.text();
    clientRttMs = Math.round(performance.now() - t0);
  } catch (netErr) {
    clientRttMs = Math.round(performance.now() - t0);
    const errObj = netErr instanceof Error ? netErr : new Error('Network error');
    const isCors =
      errObj.name === 'TypeError' ||
      errObj.message.includes('fetch') ||
      errObj.message.includes('CORS') ||
      errObj.message.includes('preflight') ||
      errObj.message.includes('NetworkError');

    const status: 'CORS_OR_NETWORK_ERROR' = 'CORS_OR_NETWORK_ERROR';
    const diagMsg = isCors
      ? `Browser CORS preflight blocked direct connection to api.cloudflare.com. Browsers forbid direct cross-origin requests unless routed through Worker Proxy mode or a custom CORS relay prefix.`
      : `Network failure connecting to ${targetUrl}: ${errObj.message}`;

    const failLog: RequestLogEntry = {
      id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      mode: 'rest_api',
      method: 'POST',
      path: `/client/v4/accounts/${accountId}/ai/run/${model}`,
      url: targetUrl,
      model,
      status,
      statusText: isCors ? 'CORS / Preflight Blocked' : 'Network Error',
      clientRttMs,
      error: diagMsg,
    };
    appendRequestLog(failLog);

    throw new CloudflareApiError({
      message: diagMsg,
      status,
      url: targetUrl,
      method: 'POST',
      mode: 'rest_api',
      rawResponse: errObj.message,
      clientRttMs,
      isCorsError: isCors,
    });
  }

  // Parse JSON strictly
  let parsedJson: any = null;
  try {
    parsedJson = rawText ? JSON.parse(rawText) : {};
  } catch {
    const snippet = rawText.slice(0, 400);
    const failLog: RequestLogEntry = {
      id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      mode: 'rest_api',
      method: 'POST',
      path: `/client/v4/accounts/${accountId}/ai/run/${model}`,
      url: targetUrl,
      model,
      status: res.status,
      statusText: res.statusText || String(res.status),
      clientRttMs,
      error: `Invalid JSON returned by Cloudflare: ${snippet}`,
    };
    appendRequestLog(failLog);

    throw new CloudflareApiError({
      message: `Invalid JSON from Cloudflare (HTTP ${res.status}): ${snippet}`,
      status: res.status,
      url: targetUrl,
      method: 'POST',
      mode: 'rest_api',
      rawResponse: snippet,
      clientRttMs,
    });
  }

  // Handle Cloudflare REST API failure schema: !res.ok || data.success === false
  if (!res.ok || parsedJson?.success === false) {
    const cfErrObj = parsedJson?.errors?.[0];
    const cfErrMsg = cfErrObj?.message || parsedJson?.messages?.[0]?.message || rawText.slice(0, 400);
    const cfErrCode = cfErrObj?.code ? ` [Code ${cfErrObj.code}]` : '';
    const fullErrMsg = `${cfErrMsg}${cfErrCode}`;

    const failLog: RequestLogEntry = {
      id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      mode: 'rest_api',
      method: 'POST',
      path: `/client/v4/accounts/${accountId}/ai/run/${model}`,
      url: targetUrl,
      model,
      status: res.status,
      statusText: res.statusText || String(res.status),
      clientRttMs,
      error: fullErrMsg,
    };
    appendRequestLog(failLog);

    throw new CloudflareApiError({
      message: `HTTP ${res.status} [Cloudflare AI]: ${fullErrMsg}`,
      status: res.status,
      url: targetUrl,
      method: 'POST',
      mode: 'rest_api',
      rawResponse: rawText.slice(0, 500),
      clientRttMs,
    });
  }

  // Extract reply strictly: data.result?.response ?? data.result?.choices?.[0]?.message?.content ?? ""
  const reply =
    parsedJson?.result?.response ??
    parsedJson?.result?.choices?.[0]?.message?.content ??
    '';

  if (!reply || typeof reply !== 'string' || !reply.trim()) {
    const rawSnippet = rawText.slice(0, 400);
    const errSnippet = `Cloudflare response missing text reply. Raw payload: ${rawSnippet}`;

    const failLog: RequestLogEntry = {
      id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      mode: 'rest_api',
      method: 'POST',
      path: `/client/v4/accounts/${accountId}/ai/run/${model}`,
      url: targetUrl,
      model,
      status: res.status,
      statusText: res.statusText || 'OK',
      clientRttMs,
      error: errSnippet,
    };
    appendRequestLog(failLog);

    throw new CloudflareApiError({
      message: errSnippet,
      status: res.status,
      url: targetUrl,
      method: 'POST',
      mode: 'rest_api',
      rawResponse: rawSnippet,
      clientRttMs,
    });
  }

  const reqId =
    (typeof res.headers?.get === 'function' ? res.headers.get('cf-ray') : null) ||
    parsedJson?.result?.id ||
    parsedJson?.id ||
    `cf-${Date.now()}`;

  const successLog: RequestLogEntry = {
    id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    mode: 'rest_api',
    method: 'POST',
    path: `/client/v4/accounts/${accountId}/ai/run/${model}`,
    url: targetUrl,
    model,
    status: res.status,
    statusText: res.statusText || 'OK',
    clientRttMs,
    requestId: reqId,
  };
  appendRequestLog(successLog);

  return {
    reply,
    log: successLog,
    clientRttMs,
    requestId: reqId,
  };
}

// ==========================================
// Mode B: Worker Proxy API Engine
// ==========================================

export async function liveWorkerFetch<T>(params: {
  baseUrl: string;
  path: string;
  method: 'GET' | 'POST';
  body?: unknown;
  model?: string;
  token?: string;
}): Promise<{ data: T; log: RequestLogEntry; clientRttMs: number }> {
  const cleanBase = cleanUrl(params.baseUrl || getWorkerBaseUrl());
  const url = `${cleanBase}${params.path}`;
  const method = params.method;
  const model = params.model || '-';

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  const activeToken = cleanBearerToken(params.token ?? getWorkerBearerToken());
  if (activeToken) {
    headers['Authorization'] = `Bearer ${activeToken}`;
  }

  if (method === 'POST') {
    headers['Content-Type'] = 'application/json';
  }

  const t0 = performance.now();
  let res: Response;
  let rawText = '';
  let clientRttMs = 0;

  try {
    res = await fetch(url, {
      method,
      headers,
      body: params.body !== undefined ? JSON.stringify(params.body) : undefined,
      cache: 'no-store',
    });
    rawText = await res.text();
    clientRttMs = Math.round(performance.now() - t0);
  } catch (netErr) {
    clientRttMs = Math.round(performance.now() - t0);
    const errorMsg =
      netErr instanceof Error
        ? netErr.message
        : 'Network failure or connection refused';

    const failLog: RequestLogEntry = {
      id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      mode: 'worker_proxy',
      method,
      path: params.path,
      url,
      model,
      status: 'NETWORK_ERROR',
      statusText: 'Network Error',
      clientRttMs,
      error: errorMsg,
    };
    appendRequestLog(failLog);

    throw new CloudflareApiError({
      message: `Failed to fetch [${method} ${params.path}]: ${errorMsg}`,
      status: 'NETWORK_ERROR',
      url,
      method,
      mode: 'worker_proxy',
      rawResponse: errorMsg,
      clientRttMs,
    });
  }

  // Parse JSON strictly
  let parsedJson: any = null;
  try {
    parsedJson = rawText ? JSON.parse(rawText) : {};
  } catch {
    const snippet = rawText.slice(0, 400);
    const failLog: RequestLogEntry = {
      id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      mode: 'worker_proxy',
      method,
      path: params.path,
      url,
      model,
      status: res.status,
      statusText: res.statusText || String(res.status),
      clientRttMs,
      error: `Invalid JSON response: ${snippet}`,
    };
    appendRequestLog(failLog);

    throw new CloudflareApiError({
      message: `Invalid JSON response from [${method} ${params.path}] (HTTP ${res.status}): ${snippet}`,
      status: res.status,
      url,
      method,
      mode: 'worker_proxy',
      rawResponse: snippet,
      clientRttMs,
    });
  }

  // Handle non-2xx status
  if (!res.ok) {
    const errMsg =
      parsedJson?.error ||
      parsedJson?.message ||
      rawText.slice(0, 400) ||
      `HTTP ${res.status} ${res.statusText}`;

    const failLog: RequestLogEntry = {
      id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      mode: 'worker_proxy',
      method,
      path: params.path,
      url,
      model,
      status: res.status,
      statusText: res.statusText || String(res.status),
      clientRttMs,
      totalWorkerMs: parsedJson?.timing?.totalWorkerMs ?? null,
      upstreamMs: parsedJson?.timing?.upstreamMs ?? null,
      colo: parsedJson?.timing?.colo ?? null,
      requestId: parsedJson?.requestId ?? null,
      serverTime: parsedJson?.timing?.serverTime ?? null,
      error: errMsg,
    };
    appendRequestLog(failLog);

    throw new CloudflareApiError({
      message: `HTTP ${res.status} [${method} ${params.path}]: ${errMsg}`,
      status: res.status,
      url,
      method,
      mode: 'worker_proxy',
      rawResponse: rawText.slice(0, 500),
      clientRttMs,
    });
  }

  // Validate /api/chat contract: must have 'reply' or 'result.response'
  if (params.path === '/api/chat') {
    const replyStr = parsedJson?.reply ?? parsedJson?.result?.response;
    if (!replyStr || typeof replyStr !== 'string') {
      const errMsg = `Response from /api/chat is missing required "reply" text field. Raw: ${rawText.slice(0, 400)}`;
      const failLog: RequestLogEntry = {
        id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toISOString(),
        mode: 'worker_proxy',
        method,
        path: params.path,
        url,
        model,
        status: res.status,
        statusText: res.statusText || String(res.status),
        clientRttMs,
        totalWorkerMs: parsedJson?.timing?.totalWorkerMs ?? null,
        upstreamMs: parsedJson?.timing?.upstreamMs ?? null,
        colo: parsedJson?.timing?.colo ?? null,
        requestId: parsedJson?.requestId ?? null,
        serverTime: parsedJson?.timing?.serverTime ?? null,
        error: errMsg,
      };
      appendRequestLog(failLog);

      throw new CloudflareApiError({
        message: errMsg,
        status: res.status,
        url,
        method,
        mode: 'worker_proxy',
        rawResponse: rawText.slice(0, 500),
        clientRttMs,
      });
    }
  }

  // Successful request log
  const successLog: RequestLogEntry = {
    id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    mode: 'worker_proxy',
    method,
    path: params.path,
    url,
    model,
    status: res.status,
    statusText: res.statusText || 'OK',
    clientRttMs,
    totalWorkerMs: parsedJson?.timing?.totalWorkerMs ?? null,
    upstreamMs: parsedJson?.timing?.upstreamMs ?? null,
    colo: parsedJson?.timing?.colo ?? null,
    requestId: parsedJson?.requestId ?? null,
    serverTime: parsedJson?.timing?.serverTime ?? null,
  };
  appendRequestLog(successLog);

  return {
    data: parsedJson as T,
    log: successLog,
    clientRttMs,
  };
}

export async function callWorkerPing(
  baseUrl?: string,
  token?: string
): Promise<{ data: { status: string; colo?: string; time?: string; timing?: WorkerTiming }; log: RequestLogEntry; clientRttMs: number }> {
  return liveWorkerFetch<{ status: string; colo?: string; time?: string; timing?: WorkerTiming }>({
    baseUrl: baseUrl || getWorkerBaseUrl(),
    path: '/api/ping',
    method: 'GET',
    token,
  });
}

export async function callWorkerModels(
  baseUrl?: string,
  token?: string
): Promise<{ models: string[]; log: RequestLogEntry; clientRttMs: number }> {
  const result = await liveWorkerFetch<{ models: string[]; timing?: WorkerTiming }>({
    baseUrl: baseUrl || getWorkerBaseUrl(),
    path: '/api/models',
    method: 'GET',
    token,
  });

  if (!result.data || !Array.isArray(result.data.models)) {
    throw new CloudflareApiError({
      message: 'Invalid models response: expected { models: string[] }',
      status: result.log.status,
      url: result.log.url,
      method: 'GET',
      mode: 'worker_proxy',
      rawResponse: JSON.stringify(result.data),
      clientRttMs: result.clientRttMs,
    });
  }

  return {
    models: result.data.models,
    log: result.log,
    clientRttMs: result.clientRttMs,
  };
}

export async function callWorkerChat(params: {
  baseUrl?: string;
  model: string;
  messages: WorkerChatMessage[];
  userId?: string;
  token?: string;
}): Promise<{
  data: {
    model: string;
    reply: string;
    requestId?: string;
    usage?: WorkerUsage;
    timing?: WorkerTiming;
  };
  log: RequestLogEntry;
  clientRttMs: number;
}> {
  const requestBody = {
    model: params.model,
    messages: params.messages,
    userId: params.userId || 'guest',
    stream: false,
  };

  const res = await liveWorkerFetch<any>({
    baseUrl: params.baseUrl || getWorkerBaseUrl(),
    path: '/api/chat',
    method: 'POST',
    body: requestBody,
    model: params.model,
    token: params.token,
  });

  const replyStr = res.data.reply ?? res.data.result?.response;
  return {
    data: {
      ...res.data,
      reply: replyStr,
    },
    log: res.log,
    clientRttMs: res.clientRttMs,
  };
}

// ==========================================
// Unified Dispatcher (Mode A vs Mode B)
// ==========================================

export interface UnifiedChatResult {
  reply: string;
  mode: CloudflareConnectionMode;
  model: string;
  clientRttMs: number;
  requestId?: string;
  usage?: WorkerMonthlyUsage;
  timing?: WorkerTiming;
  log: RequestLogEntry;
}

export async function sendCloudflareChat(params: {
  mode: CloudflareConnectionMode;
  model: string;
  messages: WorkerChatMessage[];
  accountId?: string;
  apiToken?: string;
  workerBaseUrl?: string;
  workerBearerToken?: string;
  corsProxyPrefix?: string;
  userId?: string;
}): Promise<UnifiedChatResult> {
  if (params.mode === 'rest_api') {
    const res = await liveRestApiChat({
      accountId: params.accountId,
      apiToken: params.apiToken,
      model: params.model,
      messages: params.messages,
      corsProxyPrefix: params.corsProxyPrefix,
    });

    return {
      reply: res.reply,
      mode: 'rest_api',
      model: params.model,
      clientRttMs: res.clientRttMs,
      requestId: res.requestId,
      log: res.log,
    };
  }

  // mode === 'worker_proxy'
  const res = await callWorkerChat({
    baseUrl: params.workerBaseUrl,
    model: params.model,
    messages: params.messages,
    userId: params.userId,
    token: params.workerBearerToken,
  });

  return {
    reply: res.data.reply,
    mode: 'worker_proxy',
    model: params.model,
    clientRttMs: res.clientRttMs,
    requestId: res.data.requestId,
    usage: res.data.usage,
    timing: res.data.timing,
    log: res.log,
  };
}

// ==========================================
// Real Delay & Connection Prober
// ==========================================

export interface DelayTestResult {
  mode: CloudflareConnectionMode;
  totalClientRttMs: number;
  // For worker_proxy:
  ping?: {
    clientRttMs: number;
    status: number | 'NETWORK_ERROR' | 'CORS_OR_NETWORK_ERROR';
    colo?: string | null;
    totalWorkerMs?: number | null;
    log: RequestLogEntry;
  };
  models?: {
    clientRttMs: number;
    status: number | 'NETWORK_ERROR' | 'CORS_OR_NETWORK_ERROR';
    modelCount: number;
    log: RequestLogEntry;
  };
  // For both modes:
  chat: {
    clientRttMs: number;
    status: number | 'NETWORK_ERROR' | 'CORS_OR_NETWORK_ERROR';
    reply: string;
    upstreamMs?: number | null;
    totalWorkerMs?: number | null;
    colo?: string | null;
    requestId?: string | null;
    log: RequestLogEntry;
  };
}

export async function runRealDelayTest(params: {
  mode?: CloudflareConnectionMode;
  accountId?: string;
  apiToken?: string;
  workerBaseUrl?: string;
  workerBearerToken?: string;
  selectedModel?: string;
  corsProxyPrefix?: string;
}): Promise<DelayTestResult> {
  const mode = params.mode ?? getCfConnectionMode();
  const selectedModel = params.selectedModel ?? getCfSelectedModel();

  if (mode === 'rest_api') {
    const probeRes = await liveRestApiChat({
      accountId: params.accountId,
      apiToken: params.apiToken,
      model: selectedModel,
      messages: [{ role: 'user', content: 'Reply with OK only.' }],
      corsProxyPrefix: params.corsProxyPrefix,
    });

    return {
      mode: 'rest_api',
      totalClientRttMs: probeRes.clientRttMs,
      chat: {
        clientRttMs: probeRes.clientRttMs,
        status: probeRes.log.status,
        reply: probeRes.reply,
        requestId: probeRes.requestId,
        log: probeRes.log,
      },
    };
  }

  // Mode: worker_proxy
  const baseUrl = cleanUrl(params.workerBaseUrl ?? getWorkerBaseUrl());
  const token = cleanBearerToken(params.workerBearerToken ?? getWorkerBearerToken());

  // 1. GET /api/ping
  const pingRes = await callWorkerPing(baseUrl, token);

  // 2. GET /api/models
  const modelsRes = await callWorkerModels(baseUrl, token);

  // 3. POST /api/chat probe
  const chatRes = await callWorkerChat({
    baseUrl,
    model: selectedModel || modelsRes.models[0] || DEFAULT_SELECTED_MODEL,
    messages: [{ role: 'user', content: 'Reply with OK only.' }],
    userId: 'latency-probe',
    token,
  });

  return {
    mode: 'worker_proxy',
    totalClientRttMs:
      pingRes.clientRttMs + modelsRes.clientRttMs + chatRes.clientRttMs,
    ping: {
      clientRttMs: pingRes.clientRttMs,
      status: pingRes.log.status,
      colo: pingRes.data.timing?.colo || pingRes.data.colo || null,
      totalWorkerMs: pingRes.data.timing?.totalWorkerMs ?? null,
      log: pingRes.log,
    },
    models: {
      clientRttMs: modelsRes.clientRttMs,
      status: modelsRes.log.status,
      modelCount: modelsRes.models.length,
      log: modelsRes.log,
    },
    chat: {
      clientRttMs: chatRes.clientRttMs,
      status: chatRes.log.status,
      reply: chatRes.data.reply,
      upstreamMs: chatRes.data.timing?.upstreamMs ?? null,
      totalWorkerMs: chatRes.data.timing?.totalWorkerMs ?? null,
      colo: chatRes.data.timing?.colo ?? null,
      requestId: chatRes.data.requestId ?? null,
      log: chatRes.log,
    },
  };
}
