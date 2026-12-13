import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CONNECTION_MODE,
  DEFAULT_SELECTED_MODEL,
  DEFAULT_WORKER_BASE_URL,
  getCfConnectionMode,
  setCfConnectionMode,
  getCfAccountId,
  setCfAccountId,
  getCfApiToken,
  setCfApiToken,
  getWorkerBaseUrl,
  setWorkerBaseUrl,
  getWorkerBearerToken,
  setWorkerBearerToken,
  getCfSelectedModel,
  setCfSelectedModel,
  getCfCorsProxyPrefix,
  setCfCorsProxyPrefix,
  cleanBearerToken,
  cleanAccountId,
  cleanUrl,
  getRequestLogs,
  appendRequestLog,
  clearRequestLogs,
  liveRestApiChat,
  liveWorkerFetch,
  callWorkerPing,
  callWorkerModels,
  callWorkerChat,
  sendCloudflareChat,
  runRealDelayTest,
  CloudflareApiError,
  RequestLogEntry,
} from './cloudflareWorkerApi';

// Mock localStorage for node test runner
class MockLocalStorage {
  private store = new Map<string, string>();
  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  clear(): void {
    this.store.clear();
  }
}

globalThis.localStorage = new MockLocalStorage() as unknown as Storage;

test('Storage keys and sanitizers operate cleanly with default rest_api mode', () => {
  localStorage.clear();

  // Mode defaults to 'rest_api'
  assert.equal(getCfConnectionMode(), DEFAULT_CONNECTION_MODE);
  assert.equal(getCfConnectionMode(), 'rest_api');
  setCfConnectionMode('worker_proxy');
  assert.equal(getCfConnectionMode(), 'worker_proxy');
  assert.equal(localStorage.getItem('cf_connection_mode'), 'worker_proxy');

  // Token cleaning: strips single and multiple Bearer prefixes without double-prefixing
  assert.equal(cleanBearerToken(''), '');
  assert.equal(cleanBearerToken('Bearer my_secret_token_123'), 'my_secret_token_123');
  assert.equal(cleanBearerToken('bearer   my_secret_token_123'), 'my_secret_token_123');
  assert.equal(cleanBearerToken('my_secret_token_123'), 'my_secret_token_123');

  setCfApiToken('Bearer tok_cf_read_write');
  assert.equal(localStorage.getItem('cf_api_token'), 'tok_cf_read_write');
  assert.equal(getCfApiToken(), 'tok_cf_read_write');

  // Account ID cleaning: trims whitespace and spaces
  assert.equal(cleanAccountId(' 0123456789abcdef 0123456789abcdef '), '0123456789abcdef0123456789abcdef');
  setCfAccountId('  cf_acc_9876543210  ');
  assert.equal(localStorage.getItem('cf_account_id'), 'cf_acc_9876543210');
  assert.equal(getCfAccountId(), 'cf_acc_9876543210');

  // Worker Base URL cleaning
  assert.equal(getWorkerBaseUrl(), DEFAULT_WORKER_BASE_URL);
  setWorkerBaseUrl('https://my-custom-worker.workers.dev///');
  assert.equal(localStorage.getItem('cf_worker_base_url'), 'https://my-custom-worker.workers.dev');
  assert.equal(getWorkerBaseUrl(), 'https://my-custom-worker.workers.dev');

  // Selected Model: defaults to llama-3.1-8b-instruct
  assert.equal(getCfSelectedModel(), DEFAULT_SELECTED_MODEL);
  assert.equal(getCfSelectedModel(), '@cf/meta/llama-3.1-8b-instruct');
  setCfSelectedModel('@cf/google/gemma-3-12b-it');
  assert.equal(getCfSelectedModel(), '@cf/google/gemma-3-12b-it');

  // CORS Relay Prefix: defaults to empty
  assert.equal(getCfCorsProxyPrefix(), '');
  setCfCorsProxyPrefix('https://cors-relay.example.com/');
  assert.equal(getCfCorsProxyPrefix(), 'https://cors-relay.example.com/');
});

test('Request logs persist to cf_request_logs and cap at 100 entries', () => {
  localStorage.clear();
  assert.deepEqual(getRequestLogs(), []);

  const sampleLog: RequestLogEntry = {
    id: 'req-1',
    timestamp: new Date().toISOString(),
    mode: 'rest_api',
    method: 'POST',
    path: '/client/v4/accounts/acc123/ai/run/@cf/meta/llama-3.1-8b-instruct',
    url: 'https://api.cloudflare.com/client/v4/accounts/acc123/ai/run/@cf/meta/llama-3.1-8b-instruct',
    model: '@cf/meta/llama-3.1-8b-instruct',
    status: 200,
    statusText: 'OK',
    clientRttMs: 45,
  };

  appendRequestLog(sampleLog);
  assert.equal(getRequestLogs().length, 1);
  assert.equal(getRequestLogs()[0].id, 'req-1');

  // Fill over 100 entries
  for (let i = 2; i <= 110; i++) {
    appendRequestLog({
      ...sampleLog,
      id: `req-${i}`,
    });
  }
  const allLogs = getRequestLogs();
  assert.equal(allLogs.length, 100);
  assert.equal(allLogs[0].id, 'req-110');

  clearRequestLogs();
  assert.deepEqual(getRequestLogs(), []);
});

test('Mode A (rest_api): makes exact POST request to Cloudflare REST API and parses response strictly', async () => {
  localStorage.clear();
  const originalFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedHeaders: any = null;
  let capturedBody: any = null;

  try {
    globalThis.fetch = async (url, init) => {
      capturedUrl = String(url);
      capturedHeaders = init?.headers;
      capturedBody = JSON.parse(String(init?.body));

      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        headers: new Headers({ 'cf-ray': '8f7a8b9c-FRA' }),
        text: async () =>
          JSON.stringify({
            result: {
              response: 'گزارش تحلیل ناوگان آماده شد.',
            },
            success: true,
            errors: [],
            messages: [],
          }),
      } as unknown as Response;
    };

    const res = await liveRestApiChat({
      accountId: 'cf_test_account_id',
      apiToken: 'Bearer secret_token_xyz',
      model: '@cf/meta/llama-3.1-8b-instruct',
      messages: [{ role: 'user', content: 'تحلیل ناوگان' }],
    });

    assert.equal(
      capturedUrl,
      'https://api.cloudflare.com/client/v4/accounts/cf_test_account_id/ai/run/@cf/meta/llama-3.1-8b-instruct'
    );
    assert.equal(capturedHeaders['Authorization'], 'Bearer secret_token_xyz');
    assert.equal(capturedHeaders['Content-Type'], 'application/json');
    assert.equal(capturedBody.messages[0].content, 'تحلیل ناوگان');
    assert.equal(capturedBody.stream, false);

    assert.equal(res.reply, 'گزارش تحلیل ناوگان آماده شد.');
    assert.equal(res.requestId, '8f7a8b9c-FRA');
    assert.equal(res.log.status, 200);
    assert.equal(res.log.mode, 'rest_api');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Mode A (rest_api): prepends cf_cors_proxy_prefix when configured', async () => {
  localStorage.clear();
  const originalFetch = globalThis.fetch;
  let capturedUrl = '';

  try {
    globalThis.fetch = async (url) => {
      capturedUrl = String(url);
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            result: {
              choices: [{ message: { content: 'OK choices format' } }],
            },
            success: true,
          }),
      } as unknown as Response;
    };

    const res = await liveRestApiChat({
      accountId: 'acc999',
      apiToken: 'token123',
      model: '@cf/meta/llama-3.1-8b-instruct',
      messages: [{ role: 'user', content: 'test' }],
      corsProxyPrefix: 'https://my-relay.workers.dev/?url=',
    });

    assert.equal(
      capturedUrl,
      'https://my-relay.workers.dev/?url=https://api.cloudflare.com/client/v4/accounts/acc999/ai/run/@cf/meta/llama-3.1-8b-instruct'
    );
    assert.equal(res.reply, 'OK choices format');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Mode A (rest_api): detects browser CORS preflight TypeError and flags CORS_OR_NETWORK_ERROR', async () => {
  localStorage.clear();
  const originalFetch = globalThis.fetch;

  try {
    globalThis.fetch = async () => {
      throw new TypeError('Failed to fetch');
    };

    await assert.rejects(
      async () => {
        await liveRestApiChat({
          accountId: 'acc123',
          apiToken: 'tok123',
          model: '@cf/meta/llama-3.1-8b-instruct',
          messages: [{ role: 'user', content: 'hi' }],
        });
      },
      (err: unknown) => {
        assert.ok(err instanceof CloudflareApiError);
        assert.equal(err.status, 'CORS_OR_NETWORK_ERROR');
        assert.equal(err.isCorsError, true);
        assert.ok(err.message.includes('Browser CORS preflight blocked'));
        return true;
      }
    );

    const logs = getRequestLogs();
    assert.equal(logs.length, 1);
    assert.equal(logs[0].status, 'CORS_OR_NETWORK_ERROR');
    assert.equal(logs[0].mode, 'rest_api');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Mode A (rest_api): extracts error code and message on Cloudflare API error without synthesizing text', async () => {
  localStorage.clear();
  const originalFetch = globalThis.fetch;

  try {
    globalThis.fetch = async () => {
      return {
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        text: async () =>
          JSON.stringify({
            success: false,
            errors: [{ code: 10000, message: 'Authentication error: invalid api token' }],
            messages: [],
            result: null,
          }),
      } as unknown as Response;
    };

    await assert.rejects(
      async () => {
        await liveRestApiChat({
          accountId: 'acc123',
          apiToken: 'tok123',
          model: '@cf/meta/llama-3.1-8b-instruct',
          messages: [{ role: 'user', content: 'hi' }],
        });
      },
      (err: unknown) => {
        assert.ok(err instanceof CloudflareApiError);
        assert.equal(err.status, 400);
        assert.ok(err.message.includes('Authentication error: invalid api token'));
        assert.ok(err.message.includes('Code 10000'));
        return true;
      }
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Mode B (worker_proxy): executes /api/chat with model, messages, userId and reads usage', async () => {
  localStorage.clear();
  const originalFetch = globalThis.fetch;
  let capturedUrl = '';
  let capturedBody: any = null;

  try {
    globalThis.fetch = async (url, init) => {
      capturedUrl = String(url);
      capturedBody = JSON.parse(String(init?.body));
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            model: '@cf/meta/llama-3.1-8b-instruct',
            reply: 'پاسخ ورکر دریافت شد.',
            requestId: 'req-worker-1',
            usage: { used: 42, limit: 200, month: '2026-12' },
            timing: { upstreamMs: 250, totalWorkerMs: 270, colo: 'DOH' },
          }),
      } as unknown as Response;
    };

    const res = await callWorkerChat({
      baseUrl: 'https://my-worker.workers.dev',
      model: '@cf/meta/llama-3.1-8b-instruct',
      messages: [{ role: 'user', content: 'تست' }],
      userId: 'test-user@tmco.ir',
      token: 'worker_auth_token',
    });

    assert.equal(capturedUrl, 'https://my-worker.workers.dev/api/chat');
    assert.equal(capturedBody.model, '@cf/meta/llama-3.1-8b-instruct');
    assert.equal(capturedBody.userId, 'test-user@tmco.ir');
    assert.equal(res.data.reply, 'پاسخ ورکر دریافت شد.');
    assert.equal(res.data.usage?.used, 42);
    assert.equal(res.log.mode, 'worker_proxy');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('runRealDelayTest executes probe for rest_api and sequence for worker_proxy', async () => {
  localStorage.clear();
  const originalFetch = globalThis.fetch;
  const probeCalls: string[] = [];

  try {
    globalThis.fetch = async (url) => {
      const u = String(url);
      probeCalls.push(u);

      if (u.includes('api.cloudflare.com')) {
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              result: { response: 'OK' },
              success: true,
            }),
        } as unknown as Response;
      }

      if (u.endsWith('/api/ping')) {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ status: 'ok', colo: 'FRA' }),
        } as unknown as Response;
      }
      if (u.endsWith('/api/models')) {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ models: ['@cf/meta/llama-3.1-8b-instruct'] }),
        } as unknown as Response;
      }
      if (u.endsWith('/api/chat')) {
        return {
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              reply: 'OK',
              requestId: 'probe-req',
              timing: { upstreamMs: 120, totalWorkerMs: 140, colo: 'FRA' },
            }),
        } as unknown as Response;
      }

      throw new Error(`Unexpected URL: ${u}`);
    };

    // 1. Run delay test in rest_api mode
    const restResult = await runRealDelayTest({
      mode: 'rest_api',
      accountId: 'acc123',
      apiToken: 'tok123',
      selectedModel: '@cf/meta/llama-3.1-8b-instruct',
    });
    assert.equal(restResult.mode, 'rest_api');
    assert.equal(restResult.chat.reply, 'OK');
    assert.ok(restResult.totalClientRttMs >= 0);

    // 2. Run delay test in worker_proxy mode
    const workerResult = await runRealDelayTest({
      mode: 'worker_proxy',
      workerBaseUrl: 'https://test-worker.workers.dev',
      selectedModel: '@cf/meta/llama-3.1-8b-instruct',
    });
    assert.equal(workerResult.mode, 'worker_proxy');
    assert.equal(workerResult.ping?.status, 200);
    assert.equal(workerResult.models?.modelCount, 1);
    assert.equal(workerResult.chat.reply, 'OK');
    assert.ok(workerResult.totalClientRttMs >= 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
