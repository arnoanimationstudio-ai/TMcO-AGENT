import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import { getT } from '../i18n/translations';
import { Language } from '../types/logistics';
import { TmcoEmblem } from './TmcoEmblem';

interface StartupPreloaderProps {
  lang: Language;
  onComplete: () => void;
}

export const StartupPreloader: React.FC<StartupPreloaderProps> = ({ lang, onComplete }) => {
  const t = getT(lang);
  const [progress, setProgress] = useState(8);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const timers: number[] = [];

    timers.push(
      window.setTimeout(() => {
        setProgress(32);
        setActiveStepIdx(1);
      }, 320)
    );
    timers.push(
      window.setTimeout(() => {
        setProgress(64);
        setActiveStepIdx(2);
      }, 680)
    );
    timers.push(
      window.setTimeout(() => {
        setProgress(88);
        setActiveStepIdx(3);
      }, 1050)
    );
    timers.push(
      window.setTimeout(() => {
        setProgress(100);
        setActiveStepIdx(4);
      }, 1400)
    );
    timers.push(
      window.setTimeout(() => {
        setFading(true);
      }, 1620)
    );
    timers.push(
      window.setTimeout(() => {
        onComplete();
      }, 1920)
    );

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [onComplete]);

  return (
    <div
      data-testid="startup-preloader"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950 text-slate-100 px-6 transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="w-full max-w-md border border-slate-800 bg-slate-900/90 rounded-xl p-6 sm:p-8 shadow-2xl">
        <div className="flex items-center gap-4 mb-6">
          <TmcoEmblem size={52} />
          <div className="min-w-0">
            <div className="text-lg font-bold tracking-tight text-white">
              TMCO <span className="text-amber-400">|</span> Fakher Holding
            </div>
            <p className="text-xs text-slate-400 mt-0.5">{t.brandFull}</p>
          </div>
        </div>

        <div className="mb-5">
          <div className="flex items-center justify-between text-xs text-slate-300 mb-2">
            <span>{t.preloaderInit}</span>
            <span className="font-mono-tabular text-amber-400 font-semibold">{progress}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-500 via-cyan-400 to-emerald-400 transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        <ul className="space-y-2.5 mb-6">
          {t.preloaderSteps.map((stepLabel, idx) => {
            const done = idx < activeStepIdx;
            const current = idx === activeStepIdx;
            return (
              <li key={stepLabel} className="flex items-center gap-2.5 text-xs">
                {done ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : current ? (
                  <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
                ) : (
                  <span className="w-4 h-4 rounded-full border border-slate-700 shrink-0" />
                )}
                <span
                  className={
                    done
                      ? 'text-slate-200'
                      : current
                        ? 'text-amber-300 font-medium'
                        : 'text-slate-500'
                  }
                >
                  {stepLabel}
                </span>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center justify-between border-t border-slate-800 pt-4">
          <span className="text-[11px] text-slate-400">{t.holdingTag}</span>
          <button
            type="button"
            onClick={onComplete}
            className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.skipPreloader}
          </button>
        </div>
      </div>
    </div>
  );
};
