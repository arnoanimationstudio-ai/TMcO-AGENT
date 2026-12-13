import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  Download,
  Gauge,
  Globe,
  Radio,
  RotateCcw,
  Send,
  Settings2,
  Trash2,
  Zap,
} from 'lucide-react';
import { getT } from '../../i18n/translations';
import {
  AiChatMessage,
  CloudflareConfig,
  CloudflareConnectionMode,
  CloudflareFreeModel,
  Corridor,
  Driver,
  Language,
  LogisticsHub,
  PendingCargo,
  SupportTicket,
  Vehicle,
  Waybill,
} from '../../types/logistics';
import {
  CLOUDFLARE_FREE_MODELS,
  estimateNeuronUsage,
  generateSimulatedAiReport,
  serializeTelemetrySystemPrompt,
} from '../../utils/aiReportEngine';

interface AiAssistantWindowProps {
  lang: Language;
  config: CloudflareConfig;
  onUpdateConfig: (next: CloudflareConfig) => void;
  vehicles: Vehicle[];
  drivers: Driver[];
  hubs: LogisticsHub[];
  corridors: Corridor[];
  pendingCargos: PendingCargo[];
  waybills: Waybill[];
  tickets: SupportTicket[];
}

export const AiAssistantWindow: React.FC<AiAssistantWindowProps> = ({
  lang,
  config,
  onUpdateConfig,
  vehicles,
  drivers,
  hubs,
  corridors,
  pendingCargos,
  waybills,
  tickets,
}) => {
  const t = getT(lang);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Form drafts
  const [draftMode, setDraftMode] = useState<CloudflareConnectionMode>(config.mode || 'worker_proxy');
  const [draftUrl, setDraftUrl] = useState(config.endpointUrl || '');
  const [draftToken, setDraftToken] = useState(config.bearerToken || '');
  const [draftAccountId, setDraftAccountId] = useState(config.accountId || '');
  const [draftApiToken, setDraftApiToken] = useState(config.apiToken || '');
  const [draftCorsProxy, setDraftCorsProxy] = useState(config.corsProxyPrefix || '');
  const [draftSim, setDraftSim] = useState(config.simulatedMode);

  // Test connection state
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    status: 'connected' | 'fallback';
    latencyMs: number;
    message: string;
  } | null>(null);

  // Chat & input states
  const [inputText, setInputText] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusNotification, setStatusNotification] = useState<string | null>(null);

  const activeModelMeta =
    CLOUDFLARE_FREE_MODELS.find((m) => m.id === config.selectedModel) || CLOUDFLARE_FREE_MODELS[0];

  const quotaLimit = 10000;
  const quotaUsed = Math.min(quotaLimit, config.neuronUsageToday || 0);
  const quotaPct = Math.min(100, Math.round((quotaUsed / quotaLimit) * 100));

  const [messages, setMessages] = useState<AiChatMessage[]>(() => [
    {
      id: 'init-report',
      role: 'assistant',
      timestamp: '08:00',
      source: 'simulated',
      content: generateSimulatedAiReport('24h status', lang, {
        vehicles,
        drivers,
        hubs,
        corridors,
        pendingCargos,
        waybills,
        tickets,
      }, config.selectedModel),
    },
  ]);

  // Synchronize initial report if language changes
  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === 'init-report'
          ? {
              ...m,
              content: generateSimulatedAiReport(
                '24h status',
                lang,
                {
                  vehicles,
                  drivers,
                  hubs,
                  corridors,
                  pendingCargos,
                  waybills,
                  tickets,
                },
                config.selectedModel
              ),
            }
          : m
      )
    );
  }, [lang, vehicles, drivers, hubs, corridors, pendingCargos, waybills, tickets, config.selectedModel]);

  const handleModelChange = (modelId: CloudflareFreeModel) => {
    onUpdateConfig({
      ...config,
      selectedModel: modelId,
    });
  };

  const handleResetNeuronCounter = () => {
    onUpdateConfig({
      ...config,
      neuronUsageToday: 0,
    });
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateConfig({
      ...config,
      mode: draftMode,
      endpointUrl: draftUrl.trim(),
      bearerToken: draftToken.trim(),
      accountId: draftAccountId.trim(),
      apiToken: draftApiToken.trim(),
      corsProxyPrefix: draftCorsProxy.trim(),
      simulatedMode: draftSim,
    });
    setSettingsOpen(false);
    setStatusNotification(
      lang === 'fa' ? 'تنظیمات اتصال با موفقیت ذخیره شد.' : 'Connection settings saved successfully.'
    );
    window.setTimeout(() => setStatusNotification(null), 3000);
  };

  // Ping test connection
  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);
    const start = performance.now();

    const selectedModel = config.selectedModel;
    const testMessages = [
      { role: 'system', content: 'You are a test ping responder. Reply: OK' },
      { role: 'user', content: 'Ping' },
    ];

    try {
      if (draftSim) {
        await new Promise((r) => setTimeout(r, 120));
        const latency = Math.round(performance.now() - start);
        setTestResult({
          status: 'fallback',
          latencyMs: latency,
          message:
            lang === 'fa'
              ? 'حالت دمو شبیه‌سازی‌شده TMCO فعال است (تست محلی موفق)'
              : 'Simulated Live TMCO Data Mode active (Local ping successful)',
        });
        return;
      }

      if (draftMode === 'worker_proxy' && draftUrl.trim()) {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (draftToken.trim()) {
          headers.Authorization = `Bearer ${draftToken.trim()}`;
        }
        const res = await fetch(draftUrl.trim(), {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: selectedModel,
            messages: testMessages,
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const latency = Math.round(performance.now() - start);
        setTestResult({
          status: 'connected',
          latencyMs: latency,
          message:
            lang === 'fa'
              ? `اتصال به ورکر کلودفلر برقرار شد (${selectedModel})`
              : `Connected to Cloudflare Worker (${selectedModel})`,
        });
        return;
      }

      if (draftMode === 'direct_api' && draftAccountId.trim() && draftApiToken.trim()) {
        const targetUrl = `${draftCorsProxy.trim()}https://api.cloudflare.com/client/v4/accounts/${draftAccountId.trim()}/ai/run/${selectedModel}`;
        const res = await fetch(targetUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${draftApiToken.trim()}`,
          },
          body: JSON.stringify({
            messages: testMessages,
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const latency = Math.round(performance.now() - start);
        setTestResult({
          status: 'connected',
          latencyMs: latency,
          message:
            lang === 'fa'
              ? `اتصال مستقیم به Workers AI REST API برقرار شد`
              : `Direct connection to Workers AI REST API established`,
        });
        return;
      }

      // If missing credentials, gracefully show fallback
      await new Promise((r) => setTimeout(r, 80));
      const latency = Math.round(performance.now() - start);
      setTestResult({
        status: 'fallback',
        latencyMs: latency,
        message:
          lang === 'fa'
            ? 'اطلاعات حساب کامل نیست؛ سامانه در حالت دمو شبیه‌سازی‌شده TMCO آماده به کار است'
            : 'Credentials incomplete; operating in Simulated Live TMCO Data Mode',
      });
    } catch (err) {
      const latency = Math.round(performance.now() - start);
      setTestResult({
        status: 'fallback',
        latencyMs: latency,
        message:
          lang === 'fa'
            ? `پاسخی از سرور دریافت نشد؛ سامانه به حالت شبیه‌سازی زنده TMCO سوئیچ شد (${err instanceof Error ? err.message : 'Timeout'})`
            : `Endpoint unreachable; operating in Simulated Live TMCO Data Mode (${err instanceof Error ? err.message : 'Timeout'})`,
      });
    } finally {
      setIsTesting(false);
    }
  };

  const runPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || isGenerating) return;

    setStatusNotification(null);
    const now = new Date();
    const timeLabel = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const userMsg: AiChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      timestamp: timeLabel,
      source: config.simulatedMode ? 'simulated' : 'cloudflare',
      content: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputText('');
    setIsGenerating(true);

    const liveCtx = {
      vehicles,
      drivers,
      hubs,
      corridors,
      pendingCargos,
      waybills,
      tickets,
    };

    // Serialize live TMCO telemetry into the system prompt
    const systemPrompt = serializeTelemetrySystemPrompt(liveCtx, lang, config.selectedModel);
    const estimatedNeurons = estimateNeuronUsage(config.selectedModel, trimmed.length);

    try {
      let answerText = '';
      let usedSource: 'simulated' | 'cloudflare' = 'simulated';

      const messagesPayload = [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: trimmed },
      ];

      // Mode A: Worker Proxy
      if (!config.simulatedMode && config.mode === 'worker_proxy' && config.endpointUrl.trim()) {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (config.bearerToken.trim()) {
          headers.Authorization = `Bearer ${config.bearerToken.trim()}`;
        }

        const res = await fetch(config.endpointUrl.trim(), {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: config.selectedModel,
            messages: messagesPayload,
          }),
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const payload = (await res.json()) as {
          result?: { response?: string; choices?: Array<{ message?: { content?: string } }> };
          response?: string;
          text?: string;
        };
        answerText =
          payload.result?.response ||
          payload.result?.choices?.[0]?.message?.content ||
          payload.response ||
          payload.text ||
          JSON.stringify(payload, null, 2);
        usedSource = 'cloudflare';
      }
      // Mode B: Direct Cloudflare REST API
      else if (
        !config.simulatedMode &&
        config.mode === 'direct_api' &&
        config.accountId.trim() &&
        config.apiToken.trim()
      ) {
        const endpoint = `${config.corsProxyPrefix.trim()}https://api.cloudflare.com/client/v4/accounts/${config.accountId.trim()}/ai/run/${config.selectedModel}`;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${config.apiToken.trim()}`,
          },
          body: JSON.stringify({
            messages: messagesPayload,
          }),
        });

        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const payload = (await res.json()) as {
          result?: { response?: string };
          response?: string;
        };
        answerText = payload.result?.response || payload.response || JSON.stringify(payload, null, 2);
        usedSource = 'cloudflare';
      } else {
        // Simulated Live TMCO Data Mode
        await new Promise((r) => setTimeout(r, 260));
        answerText = generateSimulatedAiReport(trimmed, lang, liveCtx, config.selectedModel);
        usedSource = 'simulated';
      }

      // Increment neuron usage
      onUpdateConfig({
        ...config,
        neuronUsageToday: Math.min(quotaLimit, (config.neuronUsageToday || 0) + estimatedNeurons),
      });

      const assistantMsg: AiChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        timestamp: timeLabel,
        source: usedSource,
        content: answerText,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      // Fallback gracefully without breaking
      const fallbackText = generateSimulatedAiReport(trimmed, lang, liveCtx, config.selectedModel);
      setStatusNotification(
        lang === 'fa'
          ? `اتصال کلودفلر با خطا مواجه شد؛ گزارش با موتور شبیه‌سازی زنده TMCO تولید شد (${err instanceof Error ? err.message : 'Network Error'})`
          : `Cloudflare endpoint unreachable; synthesized using Simulated Live TMCO Data Mode (${err instanceof Error ? err.message : 'Network Error'})`
      );
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          timestamp: timeLabel,
          source: 'simulated',
          content: fallbackText,
        },
      ]);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore in headless
    }
  };

  const handleExportMarkdown = (content: string) => {
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tmco-operations-report-${Date.now()}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col h-full gap-3.5">
      {/* Header Bar: Model Selector, Neuron Quota Bar & Settings Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="min-w-0">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Bot className="w-4 h-4 text-cyan-500 shrink-0" />
            <span className="truncate">{t.aiWindow.title}</span>
          </h2>
          <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
            {t.aiWindow.subtitle}
          </p>
        </div>

        {/* Free-Tier Model Selector & Neuron Quota Bar */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Free-Tier Model Dropdown */}
          <div className="flex items-center gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700">
            <Cpu className="w-3.5 h-3.5 text-amber-500 shrink-0 ms-1" />
            <select
              value={config.selectedModel}
              onChange={(e) => handleModelChange(e.target.value as CloudflareFreeModel)}
              aria-label={t.aiWindow.modelSelectorLabel}
              className="bg-transparent text-xs font-semibold text-slate-800 dark:text-amber-300 focus:outline-none cursor-pointer py-0.5 pr-1"
            >
              {CLOUDFLARE_FREE_MODELS.map((m) => (
                <option key={m.id} value={m.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                  {m.name} — {m.badge[lang]}
                </option>
              ))}
            </select>
          </div>

          {/* Neuron Quota Bar */}
          <div
            title={`${t.aiWindow.neuronQuotaLabel}: ${quotaUsed.toLocaleString()} / 10,000 ${t.aiWindow.neuronsUnit}`}
            className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <div className="flex items-center gap-1 text-[11px] text-slate-600 dark:text-slate-300">
              <Zap className="w-3 h-3 text-cyan-400 shrink-0" />
              <span className="font-mono-tabular font-semibold">
                {quotaUsed.toLocaleString()} <span className="text-slate-400">/ 10k</span>
              </span>
            </div>
            <div className="w-14 sm:w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  quotaPct > 80 ? 'bg-amber-500' : 'bg-cyan-400'
                }`}
                style={{ width: `${quotaPct}%` }}
              />
            </div>
            <button
              type="button"
              onClick={handleResetNeuronCounter}
              title={t.aiWindow.resetNeuronBtn}
              aria-label={t.aiWindow.resetNeuronBtn}
              className="p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>

          {/* Connection Status & Settings Drawer Button */}
          <button
            type="button"
            onClick={() => setSettingsOpen((prev) => !prev)}
            aria-expanded={settingsOpen}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5 text-amber-500" />
            <span>{t.aiWindow.settingsBtn}</span>
            {settingsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Collapsible Cloudflare Dual-Mode API Settings Drawer */}
      {settingsOpen && (
        <form
          onSubmit={handleSaveSettings}
          className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/90 space-y-4"
        >
          {/* Connection Mode Tabs */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              {t.aiWindow.connectionModeLabel}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDraftMode('worker_proxy')}
                className={`p-2.5 rounded-lg border text-start text-xs transition-colors cursor-pointer ${
                  draftMode === 'worker_proxy'
                    ? 'border-cyan-500 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 font-semibold'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-cyan-500 shrink-0" />
                  <span>{t.aiWindow.modeWorkerTitle}</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setDraftMode('direct_api')}
                className={`p-2.5 rounded-lg border text-start text-xs transition-colors cursor-pointer ${
                  draftMode === 'direct_api'
                    ? 'border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-300 font-semibold'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Radio className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>{t.aiWindow.modeDirectTitle}</span>
                </div>
              </button>
            </div>
          </div>

          {/* Mode A Fields: Worker Proxy */}
          {draftMode === 'worker_proxy' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.aiWindow.endpointLabel}
                </label>
                <input
                  type="url"
                  dir="ltr"
                  value={draftUrl}
                  onChange={(e) => setDraftUrl(e.target.value)}
                  placeholder="https://tmco-ai-worker.my-account.workers.dev"
                  className="w-full px-3 py-2 rounded-lg text-xs font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.aiWindow.tokenLabel}
                </label>
                <input
                  type="password"
                  dir="ltr"
                  value={draftToken}
                  onChange={(e) => setDraftToken(e.target.value)}
                  placeholder="Bearer token (optional)"
                  className="w-full px-3 py-2 rounded-lg text-xs font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>
            </div>
          )}

          {/* Mode B Fields: Direct REST API */}
          {draftMode === 'direct_api' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.aiWindow.accountIdLabel}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={draftAccountId}
                  onChange={(e) => setDraftAccountId(e.target.value)}
                  placeholder="01a2b3c4d5e6f7g8..."
                  className="w-full px-3 py-2 rounded-lg text-xs font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.aiWindow.apiTokenLabel}
                </label>
                <input
                  type="password"
                  dir="ltr"
                  value={draftApiToken}
                  onChange={(e) => setDraftApiToken(e.target.value)}
                  placeholder="Workers AI token"
                  className="w-full px-3 py-2 rounded-lg text-xs font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.aiWindow.corsProxyLabel}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={draftCorsProxy}
                  onChange={(e) => setDraftCorsProxy(e.target.value)}
                  placeholder={t.aiWindow.corsProxyPlaceholder}
                  className="w-full px-3 py-2 rounded-lg text-xs font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>
          )}

          {/* Test Connection Button & Status Output */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={isTesting}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500/15 border border-cyan-500/40 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/25 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Activity className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin' : ''}`} />
                <span>{isTesting ? t.aiWindow.testingConnection : t.aiWindow.testConnectionBtn}</span>
              </button>

              {testResult && (
                <div
                  className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-md ${
                    testResult.status === 'connected'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                  }`}
                >
                  <Gauge className="w-3.5 h-3.5 shrink-0" />
                  <span>{testResult.message}</span>
                  <span className="font-mono-tabular">({testResult.latencyMs}ms)</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftSim}
                  onChange={(e) => setDraftSim(e.target.checked)}
                  className="rounded border-slate-400 text-cyan-500 focus:ring-cyan-500"
                />
                <span>{t.aiWindow.simulatedToggle}</span>
              </label>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.aiWindow.saveSettings}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Quick Action Prompt Chips */}
      <div>
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
          {t.aiWindow.quickPromptsTitle}
        </div>
        <div className="flex flex-wrap gap-2">
          {t.aiWindow.quickPrompts.map((promptItem) => (
            <button
              key={promptItem}
              type="button"
              onClick={() => runPrompt(promptItem)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:border-amber-500/60 hover:text-amber-600 dark:hover:text-amber-300 transition-colors cursor-pointer"
            >
              {promptItem}
            </button>
          ))}
        </div>
      </div>

      {statusNotification && (
        <div className="px-3 py-2 rounded-lg text-xs bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300">
          {statusNotification}
        </div>
      )}

      {/* Conversation & Generated Reports Feed */}
      <div className="flex-1 min-h-[260px] overflow-y-auto space-y-3 pr-1">
        {messages.map((msg) => (
          <article
            key={msg.id}
            className={`rounded-xl border p-4 ${
              msg.role === 'user'
                ? 'bg-slate-100 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {msg.role === 'user'
                    ? lang === 'fa'
                      ? 'درخواست اپراتور دیسپچ'
                      : 'Operator Dispatch Request'
                    : lang === 'fa'
                      ? 'تحلیلگر هوشمند TMCO'
                      : 'TMCO Telemetry Intelligence'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{msg.timestamp}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular text-[11px] text-cyan-600 dark:text-cyan-400 font-medium">
                  {msg.source === 'cloudflare'
                    ? activeModelMeta.name
                    : lang === 'fa'
                      ? 'داده زنده شبیه‌سازی‌شده TMCO'
                      : 'Simulated Live TMCO Data'}
                </span>
              </div>

              {msg.role === 'assistant' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(msg.id, msg.content)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    {copiedId === msg.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>{t.aiWindow.copied}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{t.aiWindow.copyBtn}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportMarkdown(msg.content)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{t.aiWindow.exportBtn}</span>
                  </button>
                </div>
              )}
            </div>

            <div className="text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-200 space-y-1.5">
              {msg.content.split('\n').map((line, lineIdx) => {
                const renderBoldParts = (rawText: string) =>
                  rawText.split(/(\*\*[^*]+\*\*)/g).map((part, pIdx) =>
                    part.startsWith('**') && part.endsWith('**') ? (
                      <strong key={pIdx} className="font-semibold text-slate-950 dark:text-white">
                        {part.slice(2, -2)}
                      </strong>
                    ) : (
                      <React.Fragment key={pIdx}>{part}</React.Fragment>
                    )
                  );

                if (!line.trim()) {
                  return <div key={lineIdx} className="h-1" />;
                }
                if (line.startsWith('### ')) {
                  return (
                    <h4 key={lineIdx} className="text-sm font-bold text-amber-600 dark:text-amber-400 pt-1">
                      {renderBoldParts(line.slice(4))}
                    </h4>
                  );
                }
                if (line.startsWith('*') && line.endsWith('*')) {
                  return (
                    <p key={lineIdx} className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                      {line.slice(1, -1)}
                    </p>
                  );
                }
                if (line.startsWith('- ')) {
                  return (
                    <div key={lineIdx} className="flex items-start gap-2 ps-1">
                      <span className="text-cyan-500 mt-1 shrink-0" aria-hidden="true">•</span>
                      <span>{renderBoldParts(line.slice(2))}</span>
                    </div>
                  );
                }
                return <p key={lineIdx}>{renderBoldParts(line)}</p>;
              })}
            </div>
          </article>
        ))}

        {isGenerating && (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-cyan-600 dark:text-cyan-400 flex items-center gap-2">
            <Activity className="w-4 h-4 animate-spin shrink-0" />
            <span>{t.aiWindow.generating}</span>
          </div>
        )}
      </div>

      {/* Prompt Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runPrompt(inputText);
        }}
        className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800"
      >
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={t.aiWindow.inputPlaceholder}
          aria-label={t.aiWindow.inputPlaceholder}
          className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
        <button
          type="button"
          onClick={() => setMessages([])}
          title={t.aiWindow.clearChat}
          aria-label={t.aiWindow.clearChat}
          className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
        >
          <Trash2 className="w-4 h-4" />
        </button>
        <button
          type="submit"
          disabled={!inputText.trim() || isGenerating}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{t.aiWindow.sendBtn}</span>
        </button>
      </form>
    </div>
  );
};
