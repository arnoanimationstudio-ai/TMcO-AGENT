import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_WORKER_BASE_URL,
  getWorkerBaseUrl,
  setWorkerBaseUrl,
  getWorkerBearerToken,
  setWorkerBearerToken,
  getRequestLogs,
  appendRequestLog,
  clearRequestLogs,
  liveWorkerFetch,
  callWorkerPing,
  callWorkerModels,
  callWorkerChat,
  runSequentialDelayTest,
  WorkerHttpError,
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

test('Storage keys cf_worker_base_url and cf_worker_bearer_token operate cleanly', () => {
  localStorage.clear();
  assert.equal(getWorkerBaseUrl(), DEFAULT_WORKER_BASE_URL);

  setWorkerBaseUrl('https://my-custom-worker.workers.dev///');
  assert.equal(localStorage.getItem('cf_worker_base_url'), 'https://my-custom-worker.workers.dev');
  assert.equal(getWorkerBaseUrl(), 'https://my-custom-worker.workers.dev');

  assert.equal(getWorkerBearerToken(), '');
  setWorkerBearerToken('token_abc123');
  assert.equal(localStorage.getItem('cf_worker_bearer_token'), 'token_abc123');
  assert.equal(getWorkerBearerToken(), 'token_abc123');
});

test('Request logs persist to cf_request_logs and cap at 100 entries', () => {
  localStorage.clear();
  assert.deepEqual(getRequestLogs(), []);

  const sampleLog: RequestLogEntry = {
    id: 'req-1',
    timestamp: new Date().toISOString(),
    method: 'GET',
    path: '/api/ping',
    url: 'https://test.workers.dev/api/ping',
    model: '-',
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

test('liveWorkerFetch measures clientRttMs and parses timing metadata on 200 OK', async () => {
  localStorage.clear();
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url, init) => {
      assert.ok(String(url).endsWith('/api/ping'));
      assert.equal(init?.method, 'GET');
      assert.equal(init?.cache, 'no-store');

      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () =>
          JSON.stringify({
            status: 'ok',
            colo: 'FRA',
            timing: {
              totalWorkerMs: 8,
              upstreamMs: null,
              colo: 'FRA',
              serverTime: '2026-12-13T10:00:00Z',
            },
          }),
      } as unknown as Response;
    };

    const res = await callWorkerPing('https://test.workers.dev', 'test-token');
    assert.equal(res.data.status, 'ok');
    assert.ok(typeof res.clientRttMs === 'number');
    assert.equal(res.log.status, 200);
    assert.equal(res.log.colo, 'FRA');
    assert.equal(res.log.totalWorkerMs, 8);

    const logs = getRequestLogs();
    assert.equal(logs.length, 1);
    assert.equal(logs[0].path, '/api/ping');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('liveWorkerFetch throws WorkerHttpError and logs network failure on fetch error', async () => {
  localStorage.clear();
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => {
      throw new TypeError('Failed to fetch (CORS preflight blocked)');
    };

    await assert.rejects(
      async () => {
        await callWorkerModels('https://unreachable.workers.dev');
      },
      (err: unknown) => {
        assert.ok(err instanceof WorkerHttpError);
        assert.equal(err.status, 'NETWORK_ERROR');
        assert.ok(err.message.includes('CORS preflight blocked'));
        return true;
      }
    );

    const logs = getRequestLogs();
    assert.equal(logs.length, 1);
    assert.equal(logs[0].status, 'NETWORK_ERROR');
    assert.ok(logs[0].error?.includes('CORS preflight blocked'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('liveWorkerFetch throws WorkerHttpError on non-2xx and logs status code', async () => {
  localStorage.clear();
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => {
      return {
        ok: false,
        status: 429,
        statusText: 'Too Many Requests',
        text: async () =>
          JSON.stringify({
            error: 'Monthly quota reached',
            used: 200,
            limit: 200,
          }),
      } as unknown as Response;
    };

    await assert.rejects(
      async () => {
        await callWorkerChat({
          baseUrl: 'https://test.workers.dev',
          model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
          messages: [{ role: 'user', content: 'test' }],
        });
      },
      (err: unknown) => {
        assert.ok(err instanceof WorkerHttpError);
        assert.equal(err.status, 429);
        assert.ok(err.message.includes('Monthly quota reached'));
        return true;
      }
    );

    const logs = getRequestLogs();
    assert.equal(logs.length, 1);
    assert.equal(logs[0].status, 429);
    assert.equal(logs[0].error, 'Monthly quota reached');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('liveWorkerFetch throws WorkerHttpError when /api/chat lacks required reply field', async () => {
  localStorage.clear();
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => {
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        text: async () => JSON.stringify({ model: 'foo' }), // Missing 'reply'
      } as unknown as Response;
    };

    await assert.rejects(
      async () => {
        await callWorkerChat({
          baseUrl: 'https://test.workers.dev',
          model: 'foo',
          messages: [{ role: 'user', content: 'hi' }],
        });
      },
      (err: unknown) => {
        assert.ok(err instanceof WorkerHttpError);
        assert.ok(err.message.includes('missing required "reply" text field'));
        return true;
      }
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('runSequentialDelayTest executes ping, models, and chat in sequence', async () => {
  localStorage.clear();
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];

  try {
    globalThis.fetch = async (url) => {
      const u = String(url);
      if (u.endsWith('/api/ping')) {
        calls.push('/api/ping');
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          text: async () =>
            JSON.stringify({
              status: 'ok',
              colo: 'FRA',
              timing: { totalWorkerMs: 5, colo: 'FRA' },
            }),
        } as unknown as Response;
      }
      if (u.endsWith('/api/models')) {
        calls.push('/api/models');
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          text: async () =>
            JSON.stringify({
              models: ['@cf/meta/llama-3.3-70b-instruct-fp8-fast'],
              timing: { totalWorkerMs: 9, colo: 'FRA' },
            }),
        } as unknown as Response;
      }
      if (u.endsWith('/api/chat')) {
        calls.push('/api/chat');
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          text: async () =>
            JSON.stringify({
              model: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
              reply: 'OK',
              requestId: 'probe-123',
              timing: {
                totalWorkerMs: 310,
                upstreamMs: 295,
                colo: 'FRA',
              },
            }),
        } as unknown as Response;
      }
      throw new Error(`Unexpected url: ${u}`);
    };

    const res = await runSequentialDelayTest({
      baseUrl: 'https://test.workers.dev',
      selectedModel: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    });

    assert.deepEqual(calls, ['/api/ping', '/api/models', '/api/chat']);
    assert.equal(res.ping.status, 200);
    assert.equal(res.models.modelCount, 1);
    assert.equal(res.chat.reply, 'OK');
    assert.equal(res.chat.upstreamMs, 295);
    assert.equal(res.chat.colo, 'FRA');
    assert.equal(res.chat.requestId, 'probe-123');
    assert.ok(res.totalClientRttMs >= 0);

    const logs = getRequestLogs();
    assert.equal(logs.length, 3);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
