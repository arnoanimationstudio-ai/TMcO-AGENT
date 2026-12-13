import React, { useState } from 'react';
import { Clock, Headphones, MessageSquarePlus, Plus, Send, X } from 'lucide-react';
import { getT } from '../../i18n/translations';
import {
  Language,
  SupportTicket,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from '../../types/logistics';

interface SupportDeskWindowProps {
  lang: Language;
  tickets: SupportTicket[];
  onCreateTicket: (ticket: Omit<SupportTicket, 'id' | 'ticketNumber' | 'createdAt' | 'messages' | 'slaMinutesRemaining' | 'status'>, initialMessage: string) => void;
  onAddReply: (ticketId: string, text: string) => void;
  onChangeStatus: (ticketId: string, nextStatus: TicketStatus) => void;
}

export const SupportDeskWindow: React.FC<SupportDeskWindowProps> = ({
  lang,
  tickets,
  onCreateTicket,
  onAddReply,
  onChangeStatus,
}) => {
  const t = getT(lang);
  const [statusFilter, setStatusFilter] = useState<'all' | TicketStatus>('all');
  const [selectedTicketId, setSelectedTicketId] = useState<string>(tickets[0]?.id ?? '');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [replyText, setReplyText] = useState('');

  // Form states
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<TicketCategory>('roadside');
  const [formPriority, setFormPriority] = useState<TicketPriority>('high');
  const [formUnit, setFormUnit] = useState('TMC-104');
  const [formDesc, setFormDesc] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const filteredTickets =
    statusFilter === 'all' ? tickets : tickets.filter((tk) => tk.status === statusFilter);

  const activeTicket =
    tickets.find((tk) => tk.id === selectedTicketId) ?? filteredTickets[0] ?? null;

  const handleSubmitNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formDesc.trim()) {
      setFormError(
        lang === 'fa' ? 'لطفاً عنوان و شرح جزئیات را وارد کنید.' : 'Please enter both title and operational details.'
      );
      return;
    }

    onCreateTicket(
      {
        title: formTitle.trim(),
        category: formCategory,
        priority: formPriority,
        relatedUnit: formUnit.trim() || 'TMCO-CORE',
      },
      formDesc.trim()
    );

    setFormTitle('');
    setFormDesc('');
    setFormError(null);
    setShowCreateForm(false);
  };

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !replyText.trim()) return;
    onAddReply(activeTicket.id, replyText.trim());
    setReplyText('');
  };

  const getPriorityStyle = (p: TicketPriority) => {
    if (p === 'critical') return 'text-rose-600 dark:text-rose-400';
    if (p === 'high') return 'text-amber-600 dark:text-amber-400';
    if (p === 'medium') return 'text-cyan-600 dark:text-cyan-400';
    return 'text-slate-500 dark:text-slate-400';
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Headphones className="w-4 h-4 text-cyan-500 shrink-0" />
          <span>{t.supportWindow.title}</span>
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            {(['all', 'open', 'in_progress', 'resolved'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-amber-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {st === 'all' ? t.supportWindow.filterAll : t.supportWindow.statuses[st]}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.supportWindow.newTicketBtn}</span>
          </button>
        </div>
      </div>

      {/* Create Ticket Form */}
      {showCreateForm && (
        <form
          onSubmit={handleSubmitNew}
          className="p-4 rounded-xl border border-amber-500/40 bg-slate-50 dark:bg-slate-900/90 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.supportWindow.createTitle}
            </h3>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              aria-label={t.supportWindow.cancel}
              className="p-1 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {formError && (
            <div className="text-xs text-rose-600 dark:text-rose-400">{formError}</div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t.supportWindow.fieldTitle}
              </label>
              <input
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t.supportWindow.fieldUnit}
              </label>
              <input
                type="text"
                value={formUnit}
                onChange={(e) => setFormUnit(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-xs font-mono-tabular bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t.supportWindow.fieldCategory}
              </label>
              <select
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value as TicketCategory)}
                className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              >
                {(['roadside', 'dock_delay', 'waybill_issue', 'gps_system'] as const).map((cat) => (
                  <option key={cat} value={cat}>
                    {t.supportWindow.categories[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {t.supportWindow.fieldPriority}
              </label>
              <select
                value={formPriority}
                onChange={(e) => setFormPriority(e.target.value as TicketPriority)}
                className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              >
                {(['critical', 'high', 'medium', 'low'] as const).map((pr) => (
                  <option key={pr} value={pr}>
                    {t.supportWindow.priorities[pr]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t.supportWindow.fieldDesc}
            </label>
            <textarea
              rows={2}
              value={formDesc}
              onChange={(e) => setFormDesc(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              {t.supportWindow.cancel}
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer"
            >
              {t.supportWindow.submitTicket}
            </button>
          </div>
        </form>
      )}

      {/* Split Ticket List & Conversation Drawer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 space-y-2.5 max-h-[460px] overflow-y-auto">
          {filteredTickets.map((tk) => (
            <button
              key={tk.id}
              type="button"
              onClick={() => setSelectedTicketId(tk.id)}
              className={`w-full text-start p-3.5 rounded-xl border transition-colors cursor-pointer ${
                activeTicket?.id === tk.id
                  ? 'border-cyan-500 bg-cyan-500/10'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs mb-1">
                <span className="font-mono-tabular font-bold text-slate-900 dark:text-slate-100">
                  {tk.ticketNumber}
                </span>
                <span className={`font-semibold ${getPriorityStyle(tk.priority)}`}>
                  {t.supportWindow.priorities[tk.priority]} · {t.supportWindow.statuses[tk.status]}
                </span>
              </div>

              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 line-clamp-2">
                {tk.title}
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-2">
                <span>
                  {t.supportWindow.categories[tk.category]} · {tk.relatedUnit}
                </span>
                {tk.status !== 'resolved' && (
                  <span className="font-mono-tabular text-amber-600 dark:text-amber-400 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {tk.slaMinutesRemaining}m
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>

        {/* Ticket Conversation Drawer */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between min-h-[380px]">
          {activeTicket ? (
            <>
              <div className="space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                      {activeTicket.ticketNumber} · {activeTicket.relatedUnit} · {activeTicket.createdAt}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-1">
                      {activeTicket.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {activeTicket.status === 'open' && (
                      <button
                        type="button"
                        onClick={() => onChangeStatus(activeTicket.id, 'in_progress')}
                        className="px-2.5 py-1 rounded-lg text-xs font-medium bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 hover:bg-cyan-500/25 cursor-pointer"
                      >
                        {t.supportWindow.markInProgress}
                      </button>
                    )}
                    {activeTicket.status !== 'resolved' && (
                      <button
                        type="button"
                        onClick={() => onChangeStatus(activeTicket.id, 'resolved')}
                        className="px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                      >
                        {t.supportWindow.markResolved}
                      </button>
                    )}
                  </div>
                </div>

                {/* Messages */}
                <div className="space-y-2.5 max-h-60 overflow-y-auto py-1">
                  {activeTicket.messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`p-3 rounded-lg text-xs border ${
                        msg.role === 'operator'
                          ? 'bg-cyan-500/10 border-cyan-500/30'
                          : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {msg.sender[lang]}
                        </span>
                        <span className="font-mono-tabular">{msg.timestamp}</span>
                      </div>
                      <p className="text-slate-800 dark:text-slate-200 leading-relaxed">{msg.text}</p>
                    </div>
                  ))}
                </div>
              </div>

              <form onSubmit={handleSendReply} className="flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 mt-3">
                <MessageSquarePlus className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={t.supportWindow.replyPlaceholder}
                  aria-label={t.supportWindow.replyPlaceholder}
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
                <button
                  type="submit"
                  disabled={!replyText.trim()}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 cursor-pointer shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{t.supportWindow.sendReply}</span>
                </button>
              </form>
            </>
          ) : (
            <div className="text-xs text-slate-500 dark:text-slate-400 text-center py-10">
              {lang === 'fa' ? 'تیکتی انتخاب نشده است.' : 'No ticket selected.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
