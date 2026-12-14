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
  // Initial state hi loading hai: pehla fetch khatam hone tak empty-state
  // flash nahi hoga, aur effect me synchronous setState bhi nahi chahiye.
  const [loading, setLoading] = useState(true);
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
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return (
      <div className="max-w-xl mx-auto my-6 pm-card p-6 sm:p-8">
        <div className="flex items-center gap-2 text-warning-800 text-xs font-semibold mb-2">
          <Lock className="w-4 h-4" />
          <span>गतिविधि लॉग · {school.subdomain}</span>
        </div>
        <h1 className="text-h1 text-fg">लॉग देखने के लिए एडमिन लॉगिन करें</h1>
        <p className="mt-2 text-sm text-fg-muted">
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
          <div className="flex items-center gap-2 text-xs font-semibold text-warning-800">
            <Activity className="w-4 h-4" />
            <span>गतिविधि लॉग · {school.subdomain}</span>
          </div>
          <h1 className="text-h2 text-fg mt-1">स्कूल की हाल की गतिविधि</h1>
          <p className="text-xs text-fg-muted mt-0.5">
            लॉगिन, पासवर्ड बदलना, सेटिंग्स और लीड अपडेट — सब यहाँ दर्ज होते हैं।
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExport()}
            disabled={exporting}
            className="pm-btn-ghost min-h-11 px-4"
          >
            <Download className="w-3.5 h-3.5" />
            <span>डेटा निर्यात (JSON)</span>
          </button>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="pm-btn-ghost min-h-11 px-4"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>रिफ़्रेश</span>
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="pm-alert-error mt-4">
          {error}
        </p>
      )}

      {!error && !loading && entries.length === 0 && (
        <div className="pm-empty">
          <span className="pm-empty-icon" aria-hidden="true">
            <Activity className="w-6 h-6" aria-hidden="true" />
          </span>
          <p className="text-small text-fg-muted">अभी कोई गतिविधि दर्ज नहीं है।</p>
        </div>
      )}

      {loading && entries.length === 0 && <p role="status" className="mt-6 text-small text-fg-muted">लोड हो रहा है...</p>}

      <ul className="mt-5 divide-y divide-border">
        {entries.map((entry) => (
          <li key={entry.id} className="py-3 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4">
            <span className="text-caption font-mono text-fg-muted sm:w-40 shrink-0">
              {formatWhen(entry.createdAt, lang)}
            </span>
            <span className="text-small font-semibold text-fg">
              {actionLabel(entry.action, lang)}
            </span>
            <span className="text-caption text-fg-muted font-mono">
              {entry.entityType}:{entry.entityId.slice(0, 12)}
            </span>
            {typeof entry.details?.status === 'string' && (
              <span className="text-caption text-fg-muted">status: {entry.details.status}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
