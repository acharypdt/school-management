'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AuditEntry, PublicSchool } from '@pragya/shared';
import { LanguageMode } from '../lib/i18n';
import { exportSchoolJson, listAudit } from '../lib/api-client';
import { Activity, Download, Lock, RefreshCw } from 'lucide-react';

interface AuditTrailPanelProps {
  school: PublicSchool;
  isAuthenticated: boolean;
  lang: LanguageMode;
}

const ACTION_LABELS: Record<string, { hi: string; en: string }> = {
  'auth.login': { hi: 'एडमिन लॉगिन', en: 'Admin login' },
  'auth.pin_changed': { hi: 'एडमिन पिन बदला', en: 'Admin PIN changed' },
  'auth.password_changed': { hi: 'पासवर्ड बदला', en: 'Password changed' },
  'auth.password_reset': { hi: 'पासवर्ड रीसेट', en: 'Password reset' },
  'auth.password_reset_requested': { hi: 'पासवर्ड रीसेट अनुरोध', en: 'Password reset requested' },
  'school.settings_updated': { hi: 'स्कूल सेटिंग्स अपडेट', en: 'School settings updated' },
  'school.data_exported': { hi: 'डेटा निर्यात', en: 'Data exported' },
  'lead.updated': { hi: 'लीड अपडेट', en: 'Lead updated' },
  'school.created': { hi: 'स्कूल सेटअप', en: 'School created' },
};

function actionLabel(action: string, lang: LanguageMode): string {
  const known = ACTION_LABELS[action];
  if (known) return lang === 'hi' ? known.hi : known.en;
  return action;
}

function formatWhen(iso: string, lang: LanguageMode): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AuditTrailPanel({ school, isAuthenticated, lang }: AuditTrailPanelProps) {
  const [entries, setEntries] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setEntries(await listAudit(100));
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'गतिविधि लॉग लोड नहीं हो सका।'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const handleExport = useCallback(async () => {
    setExporting(true);
    setError(null);
    try {
      const blob = await exportSchoolJson();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `school-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (exportError) {
      setError(
        exportError instanceof Error ? exportError.message : 'डेटा निर्यात नहीं हो सका।'
      );
    } finally {
      setExporting(false);
    }
  }, []);

  // Initial load: state sirf promise callbacks me set hota hai, taaki effect
  // ke andar synchronous setState na ho.
  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;

    listAudit(100)
      .then((rows) => {
        if (!cancelled) {
          setEntries(rows);
          setError(null);
        }
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setError(
            loadError instanceof Error ? loadError.message : 'गतिविधि लॉग लोड नहीं हो सका।'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return (
      <div className="max-w-xl mx-auto my-6 pm-card p-6 sm:p-8">
        <div className="flex items-center gap-2 text-amber-800 text-xs font-semibold mb-2">
          <Lock className="w-4 h-4" />
          <span>गतिविधि लॉग · {school.subdomain}</span>
        </div>
        <h1 className="text-xl font-bold text-slate-900">लॉग देखने के लिए एडमिन लॉगिन करें</h1>
        <p className="mt-2 text-sm text-slate-600">
          किसने कौन सा लीड या सेटिंग बदली — यह रिकॉर्ड सिर्फ़ स्कूल एडमिन देख सकता है। एडमिन
          डैशबोर्ड टैब से लॉगिन करें, फिर यह पेज अपने आप भर जाएगा।
        </p>
      </div>
    );
  }

  return (
    <section className="max-w-4xl mx-auto my-6 pm-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-800">
            <Activity className="w-4 h-4" />
            <span>गतिविधि लॉग · {school.subdomain}</span>
          </div>
          <h1 className="text-lg font-bold text-slate-900 mt-1">स्कूल की हाल की गतिविधि</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            लॉगिन, पासवर्ड बदलना, सेटिंग्स और लीड अपडेट — सब यहाँ दर्ज होते हैं।
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExport()}
            disabled={exporting}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>डेटा निर्यात (JSON)</span>
          </button>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>रिफ़्रेश</span>
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="mt-4 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg p-3">
          {error}
        </p>
      )}

      {!error && !loading && entries.length === 0 && (
        <p className="mt-6 text-sm text-slate-500">अभी कोई गतिविधि दर्ज नहीं है।</p>
      )}

      <ul className="mt-5 divide-y divide-slate-100">
        {entries.map((entry) => (
          <li key={entry.id} className="py-3 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4">
            <span className="text-xs font-mono text-slate-500 sm:w-40 shrink-0">
              {formatWhen(entry.createdAt, lang)}
            </span>
            <span className="text-sm font-semibold text-slate-900">
              {actionLabel(entry.action, lang)}
            </span>
            <span className="text-xs text-slate-500 font-mono">
              {entry.entityType}:{entry.entityId.slice(0, 12)}
            </span>
            {typeof entry.details?.status === 'string' && (
              <span className="text-xs text-slate-600">status: {entry.details.status}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
