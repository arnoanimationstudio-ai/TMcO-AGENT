import React from 'react';
import { Language } from '../types/logistics';

interface IranianPlateProps {
  plateFa: string;
  plateEn: string;
  lang: Language;
}

export const IranianPlate: React.FC<IranianPlateProps> = ({ plateFa, plateEn, lang }) => {
  const raw = lang === 'fa' ? plateFa : plateEn;
  const [mainPart, regionPart] = raw.split('|').map((s) => s.trim());

  return (
    <span
      dir="ltr"
      className="inline-flex items-stretch overflow-hidden rounded border border-slate-300 dark:border-slate-700 bg-amber-50 dark:bg-amber-400/15 text-[11px] font-mono-tabular font-semibold text-slate-900 dark:text-amber-200 whitespace-nowrap shrink-0"
    >
      <span className="w-2 bg-blue-700 dark:bg-blue-600 shrink-0" aria-hidden="true" />
      <span className="px-1.5 py-0.5 tracking-tight">{mainPart}</span>
      {regionPart && (
        <span className="px-1.5 py-0.5 border-l border-slate-300 dark:border-slate-700 bg-amber-100/70 dark:bg-amber-500/20 text-[10px]">
          {regionPart}
        </span>
      )}
    </span>
  );
};
