import React, { useEffect, useState, useCallback } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRightLeft,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Cpu,
  Database,
  Download,
  ExternalLink,
  Gauge,
  Play,
  RotateCcw,
  Send,
  Settings2,
  ShieldAlert,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { getT } from '../../i18n/translations';
import {
  AiChatMessage,
  CloudflareConfig,
  CloudflareConnectionMode,
  Corridor,
  Driver,
  Language,
  LogisticsHub,
  PendingCargo,
  SupportTicket,
  Vehicle,
  Waybill,
  WorkerMonthlyUsage,
} from '../../types/logistics';
import { serializeTelemetrySystemPrompt } from '../../utils/aiReportEngine';
import {
  DEFAULT_CONNECTION_MODE,
  DEFAULT_SELECTED_MODEL,
  DEFAULT_WORKER_BASE_URL,
  CURATED_CLOUDFLARE_MODELS,
  WorkerChatMessage,
  RequestLogEntry,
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
  clearRequestLogs,
  exportRequestLogsJson,
  callWorkerPing,
  callWorkerModels,
  sendCloudflareChat,
  runRealDelayTest,
  DelayTestResult,
  CloudflareApiError,
} from '../../services/cloudflareWorkerApi';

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

  // Settings inputs strictly bound to localStorage keys:
  // cf_connection_mode, cf_account_id, cf_api_token, cf_worker_base_url, cf_worker_bearer_token, cf_selected_model, cf_cors_proxy_prefix
  const [connectionMode, setMode] = useState<CloudflareConnectionMode>(() => getCfConnectionMode());
  const [accountId, setAccId] = useState<string>(() => getCfAccountId());
  const [apiToken, setToken] = useState<string>(() => getCfApiToken());
  const [workerBaseUrl, setWorkerUrl] = useState<string>(() => getWorkerBaseUrl());
  const [workerBearerToken, setWorkerToken] = useState<string>(() => getWorkerBearerToken());
  const [corsProxyPrefix, setCorsPrefix] = useState<string>(() => getCfCorsProxyPrefix());

  // Live models list
  const [models, setModels] = useState<string[]>(() => {
    const saved = getCfSelectedModel();
    if (!CURATED_CLOUDFLARE_MODELS.includes(saved)) {
      return [saved, ...CURATED_CLOUDFLARE_MODELS];
    }
    return CURATED_CLOUDFLARE_MODELS;
  });
  const [isLoadingModels, setIsLoadingModels] = useState<boolean>(false);
  const [modelsError, setModelsError] = useState<string | null>(null);

  // Connection & Ping test state
  const [isConnecting, setIsConnecting] = useState<boolean>(false);
  const [connectionStatus, setConnectionStatus] = useState<{
    success: boolean;
    message: string;
    clientRttMs?: number;
    colo?: string | null;
    totalWorkerMs?: number | null;
  } | null>(null);

  // Delay test state
  const [isDelayTesting, setIsDelayTesting] = useState<boolean>(false);
  const [delayTestSummary, setDelayTestSummary] = useState<DelayTestResult | null>(null);

  // Request logs state (from localStorage["cf_request_logs"])
  const [logs, setLogs] = useState<RequestLogEntry[]>(() => getRequestLogs());

  // Chat conversation state (strictly ZERO mock responses)
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [inputText, setInputText] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Real HTTP error display state (never synthesized text)
  const [activeError, setActiveError] = useState<{
    message: string;
    status: number | 'NETWORK_ERROR' | 'CORS_OR_NETWORK_ERROR';
    url?: string;
    rawResponse?: string;
    isCorsError?: boolean;
  } | null>(null);

  // Monthly Usage tracking (for worker_proxy)
  const currentMonth = new Date().toISOString().slice(0, 7);
  const monthlyUsage: WorkerMonthlyUsage = config.monthlyUsage || {
    used: 0,
    limit: 200,
    month: currentMonth,
  };
  const isQuotaReached = config.quotaReached || monthlyUsage.used >= monthlyUsage.limit;
  const usagePct = Math.min(100, Math.round((monthlyUsage.used / monthlyUsage.limit) * 100));

  const refreshLogs = useCallback(() => {
    setLogs(getRequestLogs());
  }, []);

  // Fetch models if in worker_proxy mode
  const loadLiveModels = useCallback(async () => {
    if (connectionMode !== 'worker_proxy') return;

    setIsLoadingModels(true);
    setModelsError(null);
    try {
      const res = await callWorkerModels(workerBaseUrl, workerBearerToken);
      if (res.models && res.models.length > 0) {
        setModels(res.models);
        if (!res.models.includes(config.selectedModel)) {
          const nextModel = res.models[0];
          setCfSelectedModel(nextModel);
          onUpdateConfig({
            ...config,
            selectedModel: nextModel,
          });
        }
      }
      refreshLogs();
    } catch (err) {
      refreshLogs();
      const msg = err instanceof Error ? err.message : 'Failed to fetch models from worker';
      setModelsError(msg);
    } finally {
      setIsLoadingModels(false);
    }
  }, [connectionMode, workerBaseUrl, workerBearerToken, config, onUpdateConfig, refreshLogs]);

  useEffect(() => {
    if (connectionMode === 'worker_proxy') {
      loadLiveModels();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectionMode]);

  // Save & Test Connection: persists all values to localStorage and runs live test
  const handleSaveAndTest = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsConnecting(true);
    setConnectionStatus(null);
    setActiveError(null);

    // 1. Persist to localStorage
    const savedMode = setCfConnectionMode(connectionMode);
    const savedAccId = setCfAccountId(accountId);
    const savedApiToken = setCfApiToken(apiToken);
    const savedWorkerUrl = setWorkerBaseUrl(workerBaseUrl);
    const savedWorkerToken = setWorkerBearerToken(workerBearerToken);
    const savedCorsPrefix = setCfCorsProxyPrefix(corsProxyPrefix);
    const activeModel = getCfSelectedModel();

    onUpdateConfig({
      ...config,
      connectionMode: savedMode,
      accountId: savedAccId,
      apiToken: savedApiToken,
      workerBaseUrl: savedWorkerUrl,
      bearerToken: savedWorkerToken,
      corsProxyPrefix: savedCorsPrefix,
      selectedModel: activeModel,
    });

    try {
      if (savedMode === 'rest_api') {
        // Probe direct REST API with minimal prompt
        const probeRes = await runRealDelayTest({
          mode: 'rest_api',
          accountId: savedAccId,
          apiToken: savedApiToken,
          selectedModel: activeModel,
          corsProxyPrefix: savedCorsPrefix,
        });

        refreshLogs();
        setConnectionStatus({
          success: true,
          message:
            lang === 'fa'
              ? `اتصال مستقیم به Cloudflare REST API با موفقیت برقرار شد`
              : `Direct connection to Cloudflare REST API verified`,
          clientRttMs: probeRes.chat.clientRttMs,
        });
      } else {
        // Mode: worker_proxy
        const pingRes = await callWorkerPing(savedWorkerUrl, savedWorkerToken);
        const modelsRes = await callWorkerModels(savedWorkerUrl, savedWorkerToken);
        if (modelsRes.models && modelsRes.models.length > 0) {
          setModels(modelsRes.models);
        }
        refreshLogs();

        setConnectionStatus({
          success: true,
          message:
            lang === 'fa'
              ? `اتصال به ورکر کلودفلر برقرار شد (${modelsRes.models.length} مدل فعال)`
              : `Connection to Cloudflare Worker verified (${modelsRes.models.length} models)`,
          clientRttMs: pingRes.clientRttMs,
          colo: pingRes.data.timing?.colo || pingRes.data.colo,
          totalWorkerMs: pingRes.data.timing?.totalWorkerMs,
        });
      }
    } catch (err) {
      refreshLogs();
      const status = err instanceof CloudflareApiError ? err.status : 'NETWORK_ERROR';
      const raw = err instanceof CloudflareApiError ? err.rawResponse : undefined;
      const url = err instanceof CloudflareApiError ? err.url : undefined;
      const isCors = err instanceof CloudflareApiError ? Boolean(err.isCorsError) : false;
      const msg = err instanceof Error ? err.message : 'Connection test failed';

      setConnectionStatus({
        success: false,
        message: msg,
      });

      setActiveError({
        message: msg,
        status,
        url,
        rawResponse: raw,
        isCorsError: isCors,
      });
    } finally {
      setIsConnecting(false);
    }
  };

  // Run Real Delay Test
  const handleRunDelayTest = async () => {
    setIsDelayTesting(true);
    setDelayTestSummary(null);
    setActiveError(null);

    try {
      const result = await runRealDelayTest({
        mode: connectionMode,
        accountId,
        apiToken,
        workerBaseUrl,
        workerBearerToken,
        selectedModel: config.selectedModel || models[0] || DEFAULT_SELECTED_MODEL,
        corsProxyPrefix,
      });
      setDelayTestSummary(result);
      refreshLogs();
    } catch (err) {
      refreshLogs();
      const status = err instanceof CloudflareApiError ? err.status : 'NETWORK_ERROR';
      const raw = err instanceof CloudflareApiError ? err.rawResponse : undefined;
      const url = err instanceof CloudflareApiError ? err.url : undefined;
      const isCors = err instanceof CloudflareApiError ? Boolean(err.isCorsError) : false;
      const msg = err instanceof Error ? err.message : 'Delay test failed';

      setActiveError({
        message: msg,
        status,
        url,
        rawResponse: raw,
        isCorsError: isCors,
      });
    } finally {
      setIsDelayTesting(false);
    }
  };

  // Run Prompt Execution (Real HTTP Fetch, Zero Mock)
  const runPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || isGenerating) return;

    setActiveError(null);
    setIsGenerating(true);

    const now = new Date();
    const timeLabel = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const liveCtx = {
      vehicles,
      drivers,
      hubs,
      corridors,
      pendingCargos,
      waybills,
      tickets,
    };

    // Serialize live TMCO telemetry into the system message
    const systemPrompt = serializeTelemetrySystemPrompt(liveCtx, lang, config.selectedModel);

    // Build messages history payload
    const apiMessages: WorkerChatMessage[] = [
      { role: 'system', content: systemPrompt },
      ...messages.map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
      { role: 'user', content: trimmed },
    ];

    try {
      // Unified real call to active mode (Mode A or Mode B)
      const res = await sendCloudflareChat({
        mode: connectionMode,
        model: config.selectedModel || models[0] || DEFAULT_SELECTED_MODEL,
        messages: apiMessages,
        accountId,
        apiToken,
        workerBaseUrl,
        workerBearerToken,
        corsProxyPrefix,
        userId: 'arnoanimationstudio@gmail.com',
      });

      refreshLogs();

      if (res.usage) {
        onUpdateConfig({
          ...config,
          monthlyUsage: res.usage,
          quotaReached: res.usage.used >= res.usage.limit,
        });
      }

      const userMsg: AiChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        timestamp: timeLabel,
        source: 'cloudflare',
        mode: res.mode,
        content: trimmed,
      };

      const assistantMsg: AiChatMessage = {
        id: `a-${Date.now() + 1}`,
        role: 'assistant',
        timestamp: timeLabel,
        source: 'cloudflare',
        mode: res.mode,
        content: res.reply,
        requestId: res.requestId,
        clientRttMs: res.clientRttMs,
        totalWorkerMs: res.timing?.totalWorkerMs,
        upstreamMs: res.timing?.upstreamMs,
        colo: res.timing?.colo,
      };

      setMessages((prev) => [...prev, userMsg, assistantMsg]);
      // Only clear input draft on SUCCESS
      setInputText('');
    } catch (err) {
      refreshLogs();
      const status = err instanceof CloudflareApiError ? err.status : 'NETWORK_ERROR';
      const raw = err instanceof CloudflareApiError ? err.rawResponse : undefined;
      const url = err instanceof CloudflareApiError ? err.url : undefined;
      const isCors = err instanceof CloudflareApiError ? Boolean(err.isCorsError) : false;
      const msg = err instanceof Error ? err.message : 'Unknown network failure';

      if (status === 429) {
        onUpdateConfig({
          ...config,
          quotaReached: true,
        });
      }

      // Populate input with draft prompt if it was empty (e.g. from quick prompt chip)
      if (!inputText.trim()) {
        setInputText(trimmed);
      }

      // Display real HTTP status, URL, and raw response snippet.
      // DRAFT PROMPT IS PRESERVED in inputText!
      setActiveError({
        message: msg,
        status,
        url,
        rawResponse: raw,
        isCorsError: isCors,
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleClearLogs = () => {
    clearRequestLogs();
    setLogs([]);
  };

  const handleExportLogs = () => {
    const jsonStr = exportRequestLogsJson();
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cf-request-logs-${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore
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

  // Quick switch from REST API mode to Worker Proxy mode
  const handleQuickSwitchToWorkerProxy = () => {
    setMode('worker_proxy');
    setCfConnectionMode('worker_proxy');
    onUpdateConfig({
      ...config,
      connectionMode: 'worker_proxy',
    });
    setActiveError(null);
  };

  return (
    <div className="flex flex-col h-full gap-3.5">
      {/* Header Bar */}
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

        {/* Live Controls: Mode Badge, Model Selector, Run Delay Test & Settings */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Active Mode Indicator Badge */}
          <div
            title={`Active Mode: ${connectionMode === 'rest_api' ? 'Direct REST API' : 'Worker Proxy'}`}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
          >
            <span
              className={`w-2 h-2 rounded-full ${connectionMode === 'rest_api' ? 'bg-amber-400' : 'bg-cyan-400'}`}
            />
            <span className="font-mono-tabular uppercase text-[10px]">
              {connectionMode === 'rest_api' ? 'REST API' : 'WORKER'}
            </span>
          </div>

          {/* Active Model Selector */}
          <div className="flex items-center gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700">
            <Cpu className="w-3.5 h-3.5 text-amber-500 shrink-0 ms-1" />
            {isLoadingModels ? (
              <div className="flex items-center gap-1.5 text-xs text-slate-500 px-2 py-0.5">
                <Activity className="w-3 h-3 animate-spin text-amber-500" />
                <span>{t.aiWindow.loadingModels}</span>
              </div>
            ) : (
              <select
                value={config.selectedModel}
                onChange={(e) => {
                  const val = e.target.value;
                  setCfSelectedModel(val);
                  onUpdateConfig({ ...config, selectedModel: val });
                }}
                aria-label={t.aiWindow.modelSelectorLabel}
                className="bg-transparent text-xs font-semibold text-slate-800 dark:text-amber-300 focus:outline-none cursor-pointer py-0.5 pr-1 max-w-[200px] sm:max-w-[280px] truncate"
              >
                {models.map((m) => (
                  <option
                    key={m}
                    value={m}
                    className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    {m}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Monthly Usage Indicator (for worker_proxy) */}
          {connectionMode === 'worker_proxy' && (
            <div
              title={`${t.aiWindow.monthlyUsageLabel}: ${monthlyUsage.used} / ${monthlyUsage.limit} (${monthlyUsage.month})`}
              className={`flex items-center gap-2 px-2.5 py-1 rounded-lg border transition-colors ${
                isQuotaReached
                  ? 'bg-rose-500/10 border-rose-500/40 text-rose-700 dark:text-rose-300'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              <div className="flex items-center gap-1 text-[11px] font-semibold">
                <Zap
                  className={`w-3.5 h-3.5 ${isQuotaReached ? 'text-rose-500' : 'text-cyan-400'} shrink-0`}
                />
                <span className="font-mono-tabular">
                  {monthlyUsage.used} <span className="text-slate-400 font-normal">/ {monthlyUsage.limit}</span>
                </span>
              </div>
              <div className="w-12 sm:w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    isQuotaReached ? 'bg-rose-500' : usagePct > 80 ? 'bg-amber-500' : 'bg-cyan-400'
                  }`}
                  style={{ width: `${usagePct}%` }}
                />
              </div>
            </div>
          )}

          {/* Run Delay Test Button */}
          <button
            type="button"
            onClick={handleRunDelayTest}
            disabled={isDelayTesting}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 transition-colors cursor-pointer disabled:opacity-50"
          >
            {isDelayTesting ? (
              <Activity className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            <span>{isDelayTesting ? t.aiWindow.runningDelayTest : t.aiWindow.runDelayTestBtn}</span>
          </button>

          {/* Connection Settings & Logs Toggle Button */}
          <button
            type="button"
            onClick={() => setSettingsOpen((prev) => !prev)}
            aria-expanded={settingsOpen}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5 text-amber-500" />
            <span>{t.aiWindow.settingsBtn}</span>
            <span className="font-mono-tabular text-[10px] px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-700">
              {logs.length}
            </span>
            {settingsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Delay Test Summary Banner */}
      {delayTestSummary && (
        <div className="p-3.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 text-xs space-y-2">
          <div className="flex items-center justify-between font-bold">
            <span className="flex items-center gap-2">
              <Gauge className="w-4 h-4 text-emerald-500" />
              <span>
                {lang === 'fa'
                  ? `تست تأخیر در حالت ${delayTestSummary.mode === 'rest_api' ? 'REST API' : 'Worker Proxy'} با موفقیت انجام شد`
                  : `Delay Test Completed (${delayTestSummary.mode === 'rest_api' ? 'REST API' : 'Worker Proxy'})`}
              </span>
            </span>
            <span className="font-mono-tabular">
              Total Client RTT: {delayTestSummary.totalClientRttMs}ms
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 font-mono-tabular text-[11px]">
            {delayTestSummary.mode === 'worker_proxy' && delayTestSummary.ping && (
              <div className="p-2 rounded bg-white/60 dark:bg-slate-900/60 border border-emerald-500/20">
                <div className="text-slate-500 dark:text-slate-400">1. GET /api/ping</div>
                <div className="font-semibold text-emerald-600 dark:text-emerald-400">
                  RTT: {delayTestSummary.ping.clientRttMs}ms
                  {delayTestSummary.ping.totalWorkerMs
                    ? ` · Worker: ${delayTestSummary.ping.totalWorkerMs}ms`
                    : ''}
                </div>
                <div className="text-[10px] text-slate-400">
                  Colo: {delayTestSummary.ping.colo || 'N/A'} · Status:{' '}
                  {delayTestSummary.ping.status}
                </div>
              </div>
            )}

            {delayTestSummary.mode === 'worker_proxy' && delayTestSummary.models && (
              <div className="p-2 rounded bg-white/60 dark:bg-slate-900/60 border border-emerald-500/20">
                <div className="text-slate-500 dark:text-slate-400">2. GET /api/models</div>
                <div className="font-semibold text-emerald-600 dark:text-emerald-400">
                  RTT: {delayTestSummary.models.clientRttMs}ms
                </div>
                <div className="text-[10px] text-slate-400">
                  Models: {delayTestSummary.models.modelCount} · Status:{' '}
                  {delayTestSummary.models.status}
                </div>
              </div>
            )}

            <div className="p-2 rounded bg-white/60 dark:bg-slate-900/60 border border-emerald-500/20">
              <div className="text-slate-500 dark:text-slate-400">
                {delayTestSummary.mode === 'rest_api'
                  ? 'POST api.cloudflare.com (Probe)'
                  : '3. POST /api/chat (Probe)'}
              </div>
              <div className="font-semibold text-emerald-600 dark:text-emerald-400">
                {delayTestSummary.chat.upstreamMs !== undefined &&
                delayTestSummary.chat.upstreamMs !== null
                  ? `AI Upstream: ${delayTestSummary.chat.upstreamMs}ms · `
                  : ''}
                RTT: {delayTestSummary.chat.clientRttMs}ms
              </div>
              <div className="text-[10px] text-slate-400 truncate">
                Status: {delayTestSummary.chat.status} · Reply: &quot;
                {delayTestSummary.chat.reply}&quot;
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Real HTTP Error / CORS Diagnostic Alert Banner */}
      {activeError && (
        <div
          className={`p-3.5 rounded-xl border text-xs space-y-2 ${
            activeError.isCorsError
              ? 'border-amber-500/50 bg-amber-500/10 text-amber-900 dark:text-amber-200'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5">
              {activeError.isCorsError ? (
                <ShieldAlert className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <span className="font-bold text-sm">
                  {activeError.isCorsError
                    ? t.aiWindow.corsDiagnosticTitle
                    : `HTTP ${activeError.status}: ${activeError.message}`}
                </span>

                {activeError.isCorsError ? (
                  <div className="space-y-1.5 pt-1 text-slate-800 dark:text-slate-200">
                    <p className="leading-relaxed">{t.aiWindow.corsDiagnosticDesc}</p>
                    <ul className="list-disc ps-5 space-y-1 text-[11px]">
                      <li>{t.aiWindow.corsSolution1}</li>
                      <li>{t.aiWindow.corsSolution2}</li>
                    </ul>
                    <div className="pt-2 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleQuickSwitchToWorkerProxy}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors cursor-pointer flex items-center gap-1.5"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        <span>
                          {lang === 'fa'
                            ? 'تغییر فوری به حالت Worker Proxy'
                            : 'Switch to Worker Proxy Mode'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSettingsOpen(true)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-amber-500/50 hover:bg-amber-500/20 transition-colors cursor-pointer"
                      >
                        {lang === 'fa' ? 'باز کردن تنظیمات' : 'Open Settings'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {activeError.url && (
                      <p className="font-mono-tabular text-[11px] text-rose-600 dark:text-rose-300 break-all">
                        URL: {activeError.url}
                      </p>
                    )}
                    {activeError.rawResponse && (
                      <pre className="font-mono-tabular text-[10px] bg-rose-950/10 dark:bg-rose-950/40 p-2 rounded mt-1 overflow-x-auto max-h-28">
                        {activeError.rawResponse}
                      </pre>
                    )}
                    <p className="text-[11px] text-rose-600 dark:text-rose-400">
                      {lang === 'fa'
                        ? 'متن پیش‌نویس شما در کادر پیام محفوظ مانده است و پاک نشده است.'
                        : 'Your draft prompt has been preserved in the input box for re-submission.'}
                    </p>
                  </>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveError(null)}
              className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-100 p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Connection Settings & Persistent Request Logs Panel */}
      {settingsOpen && (
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/90 space-y-4">
          <form onSubmit={handleSaveAndTest} className="space-y-4">
            {/* Mode Switcher */}
            <div>
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                {t.aiWindow.connectionModeLabel}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('rest_api')}
                  className={`p-3 rounded-lg border text-start transition-colors cursor-pointer ${
                    connectionMode === 'rest_api'
                      ? 'border-amber-500 bg-amber-500/10 text-slate-900 dark:text-amber-200 ring-2 ring-amber-500/40'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs">{t.aiWindow.modeRestApi}</span>
                    {connectionMode === 'rest_api' && <Check className="w-4 h-4 text-amber-500" />}
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">
                    https://api.cloudflare.com/client/v4/accounts/&#123;id&#125;/ai/run/&#123;model&#125;
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setMode('worker_proxy')}
                  className={`p-3 rounded-lg border text-start transition-colors cursor-pointer ${
                    connectionMode === 'worker_proxy'
                      ? 'border-cyan-500 bg-cyan-500/10 text-slate-900 dark:text-cyan-200 ring-2 ring-cyan-500/40'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-xs">{t.aiWindow.modeWorkerProxy}</span>
                    {connectionMode === 'worker_proxy' && <Check className="w-4 h-4 text-cyan-500" />}
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">
                    GET /api/ping · GET /api/models · POST /api/chat
                  </p>
                </button>
              </div>
            </div>

            {/* Mode A Fields: Direct Cloudflare REST API */}
            {connectionMode === 'rest_api' ? (
              <div className="space-y-3 p-3.5 rounded-lg bg-white dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t.aiWindow.accountIdLabel}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={accountId}
                      onChange={(e) => setAccId(e.target.value)}
                      placeholder={t.aiWindow.accountIdPlaceholder}
                      className="w-full px-3 py-2 rounded-lg text-xs font-mono-tabular bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      localStorage[&quot;cf_account_id&quot;]
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t.aiWindow.apiTokenLabel}
                    </label>
                    <input
                      type="password"
                      dir="ltr"
                      value={apiToken}
                      onChange={(e) => setToken(e.target.value)}
                      placeholder={t.aiWindow.apiTokenPlaceholder}
                      className="w-full px-3 py-2 rounded-lg text-xs font-mono-tabular bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      localStorage[&quot;cf_api_token&quot;] (no duplicate Bearer)
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t.aiWindow.corsPrefixLabel}
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={corsProxyPrefix}
                    onChange={(e) => setCorsPrefix(e.target.value)}
                    placeholder={t.aiWindow.corsPrefixPlaceholder}
                    className="w-full px-3 py-2 rounded-lg text-xs font-mono-tabular bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    localStorage[&quot;cf_cors_proxy_prefix&quot;] (optional relay if browser blocks direct api.cloudflare.com)
                  </p>
                </div>
              </div>
            ) : (
              /* Mode B Fields: Cloudflare Worker Proxy */
              <div className="space-y-3 p-3.5 rounded-lg bg-white dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t.aiWindow.workerBaseUrlLabel}
                    </label>
                    <input
                      type="url"
                      dir="ltr"
                      value={workerBaseUrl}
                      onChange={(e) => setWorkerUrl(e.target.value)}
                      placeholder={t.aiWindow.workerBaseUrlPlaceholder}
                      className="w-full px-3 py-2 rounded-lg text-xs font-mono-tabular bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                    />
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      localStorage[&quot;cf_worker_base_url&quot;]
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      {t.aiWindow.bearerTokenLabel}
                    </label>
                    <input
                      type="password"
                      dir="ltr"
                      value={workerBearerToken}
                      onChange={(e) => setWorkerToken(e.target.value)}
                      placeholder={t.aiWindow.bearerTokenPlaceholder}
                      className="w-full px-3 py-2 rounded-lg text-xs font-mono-tabular bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                    />
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      localStorage[&quot;cf_worker_bearer_token&quot;]
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Save & Test Connection Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={isConnecting}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isConnecting ? (
                    <Activity className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Zap className="w-3.5 h-3.5" />
                  )}
                  <span>{isConnecting ? t.aiWindow.savingAndTesting : t.aiWindow.saveAndTestBtn}</span>
                </button>

                {connectionStatus && (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium ${
                      connectionStatus.success
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30'
                    }`}
                  >
                    {connectionStatus.success ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5" />
                    )}
                    <span>{connectionStatus.message}</span>
                    {connectionStatus.clientRttMs !== undefined && (
                      <span className="font-mono-tabular">({connectionStatus.clientRttMs}ms)</span>
                    )}
                  </span>
                )}
              </div>

              <div className="text-[11px] text-slate-400">
                Mode: <span className="font-semibold text-amber-500">{connectionMode}</span>
              </div>
            </div>
          </form>

          {/* Section 2: Persistent Request Logs Table (localStorage["cf_request_logs"]) */}
          <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-cyan-500" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {t.aiWindow.logsTitle}
                </span>
                <span className="font-mono-tabular text-[10px] text-slate-400">
                  ({logs.length} / 100)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportLogs}
                  disabled={logs.length === 0}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Download className="w-3 h-3" />
                  <span>{t.aiWindow.exportLogsBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearLogs}
                  disabled={logs.length === 0}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium border border-slate-300 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{t.aiWindow.clearLogsBtn}</span>
                </button>
              </div>
            </div>

            {/* Table */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto max-h-56">
              <table className="w-full text-[11px] text-start border-collapse">
                <thead className="bg-slate-100 dark:bg-slate-800/80 sticky top-0 text-slate-600 dark:text-slate-400 font-semibold border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="p-2 text-start">Timestamp</th>
                    <th className="p-2 text-start">Mode</th>
                    <th className="p-2 text-start">Target URL / Path</th>
                    <th className="p-2 text-start">Model</th>
                    <th className="p-2 text-start">Status</th>
                    <th className="p-2 text-start">Client RTT</th>
                    <th className="p-2 text-start">Server / AI</th>
                    <th className="p-2 text-start">Colo / ReqId</th>
                    <th className="p-2 text-start">Details / Error</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono-tabular">
                  {logs.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-3 text-center text-slate-400">
                        {t.aiWindow.noLogs}
                      </td>
                    </tr>
                  ) : (
                    logs.map((log) => {
                      const isOk = typeof log.status === 'number' && log.status >= 200 && log.status < 300;
                      const is429 = log.status === 429;
                      const isCors = log.status === 'CORS_OR_NETWORK_ERROR';
                      return (
                        <tr key={log.id} className="hover:bg-slate-100/50 dark:hover:bg-slate-800/40">
                          <td className="p-2 whitespace-nowrap text-slate-500">
                            {log.timestamp.slice(11, 19)}
                          </td>
                          <td className="p-2 whitespace-nowrap">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                                log.mode === 'rest_api'
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  : 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
                              }`}
                            >
                              {log.mode}
                            </span>
                          </td>
                          <td className="p-2 whitespace-nowrap font-semibold text-slate-800 dark:text-slate-200 max-w-[160px] truncate" title={log.url}>
                            {log.method} {log.path}
                          </td>
                          <td className="p-2 whitespace-nowrap text-slate-600 dark:text-slate-400 max-w-[120px] truncate" title={log.model}>
                            {log.model}
                          </td>
                          <td className="p-2 whitespace-nowrap">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                isOk
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : is429
                                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                    : isCors
                                      ? 'bg-amber-600/20 text-amber-800 dark:text-amber-300'
                                      : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              }`}
                            >
                              {log.status}
                            </span>
                          </td>
                          <td className="p-2 whitespace-nowrap font-semibold text-cyan-600 dark:text-cyan-400">
                            {log.clientRttMs}ms
                          </td>
                          <td className="p-2 whitespace-nowrap text-slate-500">
                            {log.totalWorkerMs
                              ? `${log.totalWorkerMs}ms`
                              : log.upstreamMs
                                ? `${log.upstreamMs}ms`
                                : '-'}
                          </td>
                          <td className="p-2 whitespace-nowrap text-slate-500 max-w-[100px] truncate">
                            {log.colo || '-'}{log.requestId ? ` · ${log.requestId}` : ''}
                          </td>
                          <td className="p-2 max-w-[200px] truncate text-slate-500" title={log.error || log.url}>
                            {log.error ? (
                              <span className="text-rose-500 font-sans">{log.error}</span>
                            ) : (
                              log.url
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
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
              disabled={isGenerating}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:border-amber-500/60 hover:text-amber-600 dark:hover:text-amber-300 transition-colors cursor-pointer disabled:opacity-50"
            >
              {promptItem}
            </button>
          ))}
        </div>
      </div>

      {/* Conversation Feed with dir="auto" (Zero Mock: Real Network Replies Only) */}
      <div className="flex-1 min-h-[260px] overflow-y-auto space-y-3 pr-1">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center p-8 text-center border border-dashed border-slate-300 dark:border-slate-800 rounded-xl">
            <Bot className="w-10 h-10 text-slate-400 dark:text-slate-600 mb-2.5" />
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-md leading-relaxed">
              {t.aiWindow.noMessages}
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <article
              key={msg.id}
              dir="auto"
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
                        ? `تحلیلگر هوشمند TMCO (${msg.mode === 'rest_api' ? 'Cloudflare REST API' : 'Cloudflare Worker'})`
                        : `TMCO Intelligence (${msg.mode === 'rest_api' ? 'Cloudflare REST API' : 'Cloudflare Worker'})`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">{msg.timestamp}</span>
                  {msg.role === 'assistant' && msg.clientRttMs !== undefined && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular text-[11px] text-cyan-600 dark:text-cyan-400 font-medium">
                        RTT: {msg.clientRttMs}ms
                        {msg.colo ? ` (${msg.colo})` : ''}
                      </span>
                    </>
                  )}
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

              {/* Message Content rendered with markdown */}
              <div
                dir="auto"
                className="text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-200 space-y-1.5"
              >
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
                      <h4
                        key={lineIdx}
                        dir="auto"
                        className="text-sm font-bold text-amber-600 dark:text-amber-400 pt-1"
                      >
                        {renderBoldParts(line.slice(4))}
                      </h4>
                    );
                  }
                  if (line.startsWith('*') && line.endsWith('*')) {
                    return (
                      <p key={lineIdx} dir="auto" className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                        {line.slice(1, -1)}
                      </p>
                    );
                  }
                  if (line.startsWith('- ')) {
                    return (
                      <div key={lineIdx} dir="auto" className="flex items-start gap-2 ps-1">
                        <span className="text-cyan-500 mt-1 shrink-0" aria-hidden="true">
                          •
                        </span>
                        <span>{renderBoldParts(line.slice(2))}</span>
                      </div>
                    );
                  }
                  return (
                    <p key={lineIdx} dir="auto">
                      {renderBoldParts(line)}
                    </p>
                  );
                })}
              </div>

              {/* Telemetry Footer on Assistant Reply */}
              {msg.role === 'assistant' && (msg.clientRttMs || msg.requestId) && (
                <div className="flex flex-wrap items-center gap-3 pt-2 mt-3 border-t border-slate-100 dark:border-slate-800 text-[10px] font-mono-tabular text-slate-400">
                  {msg.mode && <span className="uppercase text-amber-500 font-bold">{msg.mode}</span>}
                  {msg.clientRttMs !== undefined && <span>Client RTT: {msg.clientRttMs}ms</span>}
                  {msg.totalWorkerMs && <span>Worker Total: {msg.totalWorkerMs}ms</span>}
                  {msg.upstreamMs && <span>Workers AI: {msg.upstreamMs}ms</span>}
                  {msg.colo && <span>Colo: {msg.colo}</span>}
                  {msg.requestId && <span className="truncate max-w-[140px]">ReqId: {msg.requestId}</span>}
                </div>
              )}
            </article>
          ))
        )}

        {isGenerating && (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-cyan-600 dark:text-cyan-400 flex items-center gap-2">
            <Activity className="w-4 h-4 animate-spin shrink-0" />
            <span>{t.aiWindow.generating}</span>
          </div>
        )}
      </div>

      {/* Prompt Input Bar (Never loses user draft on error) */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runPrompt(inputText);
        }}
        className="flex items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800"
      >
        <input
          type="text"
          dir="auto"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder={t.aiWindow.inputPlaceholder}
          aria-label={t.aiWindow.inputPlaceholder}
          disabled={isGenerating}
          className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:opacity-60"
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
          {isGenerating ? <Activity className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          <span>{t.aiWindow.sendBtn}</span>
        </button>
      </form>
    </div>
  );
};
