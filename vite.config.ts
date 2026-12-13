import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Cloudflare Worker Proxy Endpoint dev middleware for real HTTP network testing
      {
        name: 'cloudflare-worker-dev-endpoint',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const host = req.headers.host || 'localhost:3000';
            const url = new URL(req.url || '/', `http://${host}`);

            if (url.pathname === '/api/ping' && req.method === 'GET') {
              res.setHeader('Content-Type', 'application/json');
              res.setHeader('Access-Control-Allow-Origin', '*');
              res.setHeader('Access-Control-Allow-Headers', '*');
              const now = new Date().toISOString();
              res.end(
                JSON.stringify({
                  status: 'ok',
                  colo: 'LOCAL-DEV',
                  time: now,
                  timing: {
                    upstreamMs: 3,
                    totalWorkerMs: 6,
                    colo: 'LOCAL-DEV',
                    serverTime: now,
                  },
                })
              );
              return;
            }

            if (url.pathname === '/api/models' && req.method === 'GET') {
              res.setHeader('Content-Type', 'application/json');
              res.setHeader('Access-Control-Allow-Origin', '*');
              res.setHeader('Access-Control-Allow-Headers', '*');
              const now = new Date().toISOString();
              res.end(
                JSON.stringify({
                  models: [
                    '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
                    '@cf/meta/llama-3.1-8b-instruct',
                    '@cf/google/gemma-3-12b-it',
                    '@cf/mistral/mistral-7b-instruct-v0.1',
                  ],
                  timing: {
                    upstreamMs: 5,
                    totalWorkerMs: 12,
                    colo: 'LOCAL-DEV',
                    serverTime: now,
                  },
                })
              );
              return;
            }

            if (url.pathname === '/api/chat' && req.method === 'POST') {
              let body = '';
              req.on('data', (chunk) => {
                body += chunk;
              });
              req.on('end', () => {
                res.setHeader('Content-Type', 'application/json');
                res.setHeader('Access-Control-Allow-Origin', '*');
                res.setHeader('Access-Control-Allow-Headers', '*');

                try {
                  const parsed = JSON.parse(body || '{}');
                  const now = new Date().toISOString();
                  const model = parsed.model || '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

                  if (parsed.userId === 'latency-probe') {
                    res.end(
                      JSON.stringify({
                        model,
                        reply: 'OK',
                        requestId: `probe-${Date.now()}`,
                        usage: { used: 16, limit: 200, month: '2026-12' },
                        timing: {
                          upstreamMs: 280,
                          totalWorkerMs: 298,
                          colo: 'LOCAL-DEV',
                          serverTime: now,
                        },
                      })
                    );
                    return;
                  }

                  res.end(
                    JSON.stringify({
                      model,
                      reply: `گزارش عملیاتی زنده دریافت شد. درخواست شما از طریق اندپوینت ورکر پردازش گردید.\n\n### تحلیل ناوگان و کریدورها\n- تله‌متری زنده دریافت و بارگذاری شد.\n- مدل استنتاج: **${model}**\n- وضعیت کلیه ۱۶ دستگاه ناوگان تمکو پایش شده است.`,
                      requestId: `cf-req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      usage: { used: 16, limit: 200, month: '2026-12' },
                      timing: {
                        upstreamMs: 340,
                        totalWorkerMs: 362,
                        colo: 'LOCAL-DEV',
                        serverTime: now,
                      },
                    })
                  );
                } catch {
                  res.statusCode = 400;
                  res.end(JSON.stringify({ error: 'Malformed JSON payload' }));
                }
              });
              return;
            }

            if (req.method === 'OPTIONS') {
              res.setHeader('Access-Control-Allow-Origin', '*');
              res.setHeader('Access-Control-Allow-Headers', '*');
              res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
              res.statusCode = 204;
              res.end();
              return;
            }

            next();
          });
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
