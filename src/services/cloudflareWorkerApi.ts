/**
 * Real Live Cloudflare Worker Proxy API Client
 *
 * Strict Zero-Mock Implementation:
 * - Every request issues a real network fetch() call.
 * - Exact browser round-trip time measured via performance.now() (clientRttMs).
 * - Exact timing telemetry parsed from data.timing (upstreamMs, totalWorkerMs, colo, serverTime).
 * - All requests logged to localStorage["cf_request_logs"] (latest 100 entries).
 * - Storage keys:
 *   - localStorage["cf_worker_base_url"]
 *   - localStorage["cf_worker_bearer_token"]
 *   - localStorage["cf_request_logs"]
 */

export const DEFAULT_WORKER_BASE_URL = 'https://panel-ai-worker.arnoanimationstudio.workers.dev';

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

export interface WorkerChatRequest {
  model: string;
  messages: WorkerChatMessage[];
  userId: string;
  stream: boolean;
}

export interface WorkerChatSuccessResponse {
  model: string;
  reply: string;
  requestId?: string;
  usage?: WorkerUsage;
  timing?: WorkerTiming;
}

export interface WorkerPingResponse {
  status: string;
  colo?: string;
  time?: string;
  timing?: WorkerTiming;
}

export interface WorkerModelsResponse {
  models: string[];
  timing?: WorkerTiming;
}

export interface RequestLogEntry {
  id: string;
  timestamp: string; // ISO string
  method: string;
  path: string;
  url: string;
  model: string;
  status: number | 'NETWORK_ERROR';
  statusText: string;
  clientRttMs: number;
  totalWorkerMs?: number | null;
  upstreamMs?: number | null;
  colo?: string | null;
  requestId?: string | null;
  serverTime?: string | null;
  error?: string | null;
}

export class WorkerHttpError extends Error {
  status: number | 'NETWORK_ERROR';
  url: string;
  method: string;
  rawResponse?: string;
  clientRttMs: number;

  constructor(params: {
    message: string;
    status: number | 'NETWORK_ERROR';
    url: string;
    method: string;
    rawResponse?: string;
    clientRttMs: number;
  }) {
    super(params.message);
    this.name = 'WorkerHttpError';
    this.status = params.status;
    this.url = params.url;
    this.method = params.method;
    this.rawResponse = params.rawResponse;
    this.clientRttMs = params.clientRttMs;
  }
}

// ==========================================
// LocalStorage Persistence Helpers
// ==========================================

export function getWorkerBaseUrl(): string {
  try {
    const val = localStorage.getItem('cf_worker_base_url');
    if (val && val.trim()) {
      return val.trim().replace(/\/+$/, '');
    }
  } catch {
    // Ignore restricted storage contexts
  }
  return DEFAULT_WORKER_BASE_URL.replace(/\/+$/, '');
}

export function setWorkerBaseUrl(url: string): string {
  const cleaned = (url || '').trim().replace(/\/+$/, '');
  const finalVal = cleaned || DEFAULT_WORKER_BASE_URL;
  try {
    localStorage.setItem('cf_worker_base_url', finalVal);
  } catch {
    // Ignore
  }
  return finalVal;
}

export function getWorkerBearerToken(): string {
  try {
    return (localStorage.getItem('cf_worker_bearer_token') || '').trim();
  } catch {
    return '';
  }
}

export function setWorkerBearerToken(token: string): void {
  try {
    const cleaned = (token || '').trim();
    if (cleaned) {
      localStorage.setItem('cf_worker_bearer_token', cleaned);
    } else {
      localStorage.removeItem('cf_worker_bearer_token');
    }
  } catch {
    // Ignore
  }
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
// Core Live Fetch Engine
// ==========================================

export async function liveWorkerFetch<T>(params: {
  baseUrl: string;
  path: string;
  method: 'GET' | 'POST';
  body?: unknown;
  model?: string;
  token?: string;
}): Promise<{ data: T; log: RequestLogEntry; clientRttMs: number }> {
  const cleanBase = (params.baseUrl || getWorkerBaseUrl()).trim().replace(/\/+$/, '');
  const url = `${cleanBase}${params.path}`;
  const method = params.method;
  const model = params.model || '-';

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  const activeToken = params.token ?? getWorkerBearerToken();
  if (activeToken && activeToken.trim()) {
    headers['Authorization'] = `Bearer ${activeToken.trim()}`;
  }

  if (method === 'POST') {
    headers['Content-Type'] = 'application/json';
  }

  // Exact client RTT measurement via performance.now()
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
    const t1 = performance.now();
    clientRttMs = Math.round(t1 - t0);
  } catch (netErr) {
    const t1 = performance.now();
    clientRttMs = Math.round(t1 - t0);
    const errorMsg =
      netErr instanceof Error
        ? netErr.message
        : 'Network failure or CORS preflight rejection';

    const failLog: RequestLogEntry = {
      id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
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

    throw new WorkerHttpError({
      message: `Failed to fetch [${method} ${params.path}]: ${errorMsg}`,
      status: 'NETWORK_ERROR',
      url,
      method,
      rawResponse: errorMsg,
      clientRttMs,
    });
  }

  // Parse JSON strictly
  let parsedJson: any = null;
  try {
    parsedJson = rawText ? JSON.parse(rawText) : {};
  } catch (jsonErr) {
    const snippet = rawText.slice(0, 300);
    const failLog: RequestLogEntry = {
      id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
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

    throw new WorkerHttpError({
      message: `Invalid JSON response from [${method} ${params.path}] (HTTP ${res.status}): ${snippet}`,
      status: res.status,
      url,
      method,
      rawResponse: snippet,
      clientRttMs,
    });
  }

  // Handle non-2xx status
  if (!res.ok) {
    const errMsg =
      parsedJson?.error ||
      parsedJson?.message ||
      rawText.slice(0, 300) ||
      `HTTP ${res.status} ${res.statusText}`;

    const failLog: RequestLogEntry = {
      id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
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

    throw new WorkerHttpError({
      message: `HTTP ${res.status} [${method} ${params.path}]: ${errMsg}`,
      status: res.status,
      url,
      method,
      rawResponse: rawText.slice(0, 500),
      clientRttMs,
    });
  }

  // Validate /api/chat contract: must have 'reply' string
  if (params.path === '/api/chat' && (!parsedJson || typeof parsedJson.reply !== 'string')) {
    const errMsg = 'Response from /api/chat is missing required "reply" text field';
    const failLog: RequestLogEntry = {
      id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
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

    throw new WorkerHttpError({
      message: errMsg,
      status: res.status,
      url,
      method,
      rawResponse: rawText.slice(0, 500),
      clientRttMs,
    });
  }

  // Successful request log
  const successLog: RequestLogEntry = {
    id: `req-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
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

// ==========================================
// Live Endpoints
// ==========================================

export async function callWorkerPing(
  baseUrl?: string,
  token?: string
): Promise<{ data: WorkerPingResponse; log: RequestLogEntry; clientRttMs: number }> {
  return liveWorkerFetch<WorkerPingResponse>({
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
  const result = await liveWorkerFetch<WorkerModelsResponse>({
    baseUrl: baseUrl || getWorkerBaseUrl(),
    path: '/api/models',
    method: 'GET',
    token,
  });

  if (!result.data || !Array.isArray(result.data.models)) {
    throw new WorkerHttpError({
      message: 'Invalid models response: expected { models: string[] }',
      status: result.log.status,
      url: result.log.url,
      method: 'GET',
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
}): Promise<{ data: WorkerChatSuccessResponse; log: RequestLogEntry; clientRttMs: number }> {
  const requestBody: WorkerChatRequest = {
    model: params.model,
    messages: params.messages,
    userId: params.userId || 'guest',
    stream: false,
  };

  return liveWorkerFetch<WorkerChatSuccessResponse>({
    baseUrl: params.baseUrl || getWorkerBaseUrl(),
    path: '/api/chat',
    method: 'POST',
    body: requestBody,
    model: params.model,
    token: params.token,
  });
}

// ==========================================
// Sequential Real Delay Test
// ==========================================

export interface DelayTestResult {
  ping: {
    clientRttMs: number;
    status: number | 'NETWORK_ERROR';
    colo?: string | null;
    totalWorkerMs?: number | null;
    log: RequestLogEntry;
  };
  models: {
    clientRttMs: number;
    status: number | 'NETWORK_ERROR';
    modelCount: number;
    log: RequestLogEntry;
  };
  chat: {
    clientRttMs: number;
    status: number | 'NETWORK_ERROR';
    reply: string;
    upstreamMs?: number | null;
    totalWorkerMs?: number | null;
    colo?: string | null;
    requestId?: string | null;
    log: RequestLogEntry;
  };
  totalClientRttMs: number;
}

export async function runSequentialDelayTest(params: {
  baseUrl?: string;
  selectedModel: string;
  token?: string;
}): Promise<DelayTestResult> {
  const baseUrl = (params.baseUrl || getWorkerBaseUrl()).trim().replace(/\/+$/, '');
  const token = params.token ?? getWorkerBearerToken();

  // 1. GET /api/ping (network + Worker overhead)
  const pingRes = await callWorkerPing(baseUrl, token);

  // 2. GET /api/models (model list latency)
  const modelsRes = await callWorkerModels(baseUrl, token);

  // 3. POST /api/chat (real end-to-end Workers AI inference latency)
  const chatRes = await callWorkerChat({
    baseUrl,
    model: params.selectedModel || modelsRes.models[0] || '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    messages: [{ role: 'user', content: 'Reply with OK only.' }],
    userId: 'latency-probe',
    token,
  });

  return {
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
    totalClientRttMs:
      pingRes.clientRttMs + modelsRes.clientRttMs + chatRes.clientRttMs,
  };
}
