import React from 'react';
import { Check, Lock, ShieldCheck, UserCircle2 } from 'lucide-react';
import { OPERATOR_PROFILE, RBAC_MATRIX } from '../../data/mockOperationsData';
import { getT } from '../../i18n/translations';
import { Language } from '../../types/logistics';
import { TmcoEmblem } from '../TmcoEmblem';

interface ProfileRbacWindowProps {
  lang: Language;
}

export const ProfileRbacWindow: React.FC<ProfileRbacWindowProps> = ({ lang }) => {
  const t = getT(lang);

  const renderPermissionCell = (allowed: boolean) =>
    allowed ? (
      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
        <Check className="w-3.5 h-3.5" />
        <span>{t.profileWindow.allowed}</span>
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 text-slate-400 dark:text-slate-500">
        <Lock className="w-3.5 h-3.5" />
        <span>{t.profileWindow.restricted}</span>
      </span>
    );

  return (
    <div className="space-y-6">
      <div className="pb-3 border-b border-slate-200 dark:border-slate-800">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>{t.profileWindow.title}</span>
        </h2>
      </div>

      {/* Operator Profile Card */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center border border-slate-200 dark:border-slate-700">
              <UserCircle2 className="w-7 h-7 text-amber-500" />
            </div>
            <div>
              <div className="text-base font-bold text-slate-900 dark:text-slate-100">
                {OPERATOR_PROFILE.name[lang]}
              </div>
              <div className="text-xs text-amber-600 dark:text-amber-400 font-medium mt-0.5">
                {OPERATOR_PROFILE.jobTitle[lang]}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <TmcoEmblem size={32} />
            <div className="text-xs">
              <div className="font-semibold text-slate-900 dark:text-slate-100">
                {OPERATOR_PROFILE.organization[lang]}
              </div>
              <div className="font-mono-tabular text-slate-500 dark:text-slate-400">
                {OPERATOR_PROFILE.employeeId}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 text-xs">
          <div>
            <div className="text-slate-500 dark:text-slate-400">{t.profileWindow.activeShift}</div>
            <div className="font-semibold text-slate-900 dark:text-slate-100 mt-1">
              {OPERATOR_PROFILE.shift[lang]}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">{t.profileWindow.clearance}</div>
            <div className="font-semibold text-emerald-600 dark:text-emerald-400 mt-1">
              {OPERATOR_PROFILE.clearanceLevel[lang]}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">{t.profileWindow.hubScope}</div>
            <div className="font-semibold text-slate-900 dark:text-slate-100 mt-1">
              {OPERATOR_PROFILE.hubAssignment[lang]}
            </div>
          </div>
        </div>
      </section>

      {/* RBAC Matrix */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t.profileWindow.rbacTitle}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-start">
            <thead>
              <tr className="text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <th className="p-3 font-medium text-start">{t.profileWindow.moduleCol}</th>
                <th className="p-3 font-medium text-start">{t.profileWindow.readCol}</th>
                <th className="p-3 font-medium text-start">{t.profileWindow.createCol}</th>
                <th className="p-3 font-medium text-start">{t.profileWindow.editCol}</th>
                <th className="p-3 font-medium text-start">{t.profileWindow.approveCol}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {RBAC_MATRIX.map((row) => (
                <tr key={row.windowId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="p-3 font-semibold text-slate-900 dark:text-slate-100">
                    {row.windowLabel[lang]}
                  </td>
                  <td className="p-3">{renderPermissionCell(row.read)}</td>
                  <td className="p-3">{renderPermissionCell(row.create)}</td>
                  <td className="p-3">{renderPermissionCell(row.edit)}</td>
                  <td className="p-3">{renderPermissionCell(row.approve)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
