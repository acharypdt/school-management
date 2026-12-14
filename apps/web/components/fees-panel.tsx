'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { IndianRupee, Loader2, Pencil, Plus, Power, Save, Search, X } from 'lucide-react';
import {
  FEE_FREQUENCY_LABELS,
  FEE_FREQUENCY_ORDER,
  FEE_PAYMENT_KIND_LABELS,
  FEE_PAYMENT_KIND_ORDER,
  FEE_PAYMENT_MODE_LABELS,
  FEE_PAYMENT_MODE_ORDER,
  toDateKey,
  type FeeDuesRow,
  type FeeFrequency,
  type FeePaymentKind,
  type FeePaymentMode,
  type PublicSchool,
  type SchoolFeePayment,
  type SchoolFeeStructure,
  type SchoolStudent,
} from '@pragya/shared';
import { LanguageMode } from '../lib/i18n';
import { schoolLabel } from '../lib/app-config';
import {
  ApiError,
  createFeePayment,
  createFeeStructure,
  getFeeDues,
  listFeeStructures,
  listStudentFeePayments,
  listStudents,
  updateFeeStructure,
} from '../lib/api-client';
import { AdminAuthGate } from './admin-auth-gate';

interface FeesPanelProps {
  school: PublicSchool;
  authenticatedSchoolSubdomain: string | null;
  lang: LanguageMode;
  onLoginAdmin: (email: string, password: string) => Promise<boolean>;
}

interface StructureFormValues {
  title: string;
  className: string;
  /** ₹ me likha jata hai; submit par paisa me badal jata hai. */
  amountRupees: string;
  frequency: FeeFrequency;
  academicYear: string;
  dueDate: string;
  notes: string;
}

interface PaymentFormValues {
  structureId: string; // '' = ad-hoc
  kind: FeePaymentKind;
  mode: FeePaymentMode;
  amountRupees: string;
  /** ADJUSTMENT ke liye +1 (jama badhao) ya -1 (ghatao). */
  direction: '1' | '-1';
  paidAt: string;
  notes: string;
}

function currentAcademicYear(now = new Date()): string {
  const startYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
}

/** Paisa → "₹1,250" / "₹99.50" / "-₹200" (en-IN grouping). */
function formatPaise(paise: number): string {
  const sign = paise < 0 ? '-' : '';
  const rupees = Math.abs(paise) / 100;
  const formatted = rupees.toLocaleString('en-IN', {
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${sign}₹${formatted}`;
}

function rupeesToPaise(value: string): number {
  return Math.round(Number(value) * 100);
}

export function FeesPanel({
  school,
  authenticatedSchoolSubdomain,
  lang,
  onLoginAdmin,
}: FeesPanelProps) {
  const isAuthenticated = authenticatedSchoolSubdomain === school.subdomain;
  const todayKey = toDateKey(new Date());

  const [structures, setStructures] = useState<SchoolFeeStructure[]>([]);
  const [totalStructures, setTotalStructures] = useState(0);
  const [students, setStudents] = useState<SchoolStudent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [yearFilter, setYearFilter] = useState(currentAcademicYear());

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<SchoolFeeStructure | null>(null);
  const [structureForm, setStructureForm] = useState<StructureFormValues>({
    title: '',
    className: '',
    amountRupees: '',
    frequency: 'MONTHLY',
    academicYear: currentAcademicYear(),
    dueDate: '',
    notes: '',
  });
  const [savingStructure, setSavingStructure] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [payments, setPayments] = useState<SchoolFeePayment[]>([]);
  const [totalCollectedPaise, setTotalCollectedPaise] = useState(0);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [paymentForm, setPaymentForm] = useState<PaymentFormValues>({
    structureId: '',
    kind: 'PAYMENT',
    mode: 'CASH',
    amountRupees: '',
    direction: '1',
    paidAt: todayKey,
    notes: '',
  });
  const [savingPayment, setSavingPayment] = useState(false);

  const [duesYear, setDuesYear] = useState(currentAcademicYear());
  const [duesAsOf, setDuesAsOf] = useState(todayKey);
  const [duesClass, setDuesClass] = useState('ALL');
  const [duesRows, setDuesRows] = useState<FeeDuesRow[]>([]);
  const [duesTotals, setDuesTotals] = useState({
    expectedPaise: 0,
    collectedPaise: 0,
    balancePaise: 0,
    studentCount: 0,
  });
  const [loadingDues, setLoadingDues] = useState(false);

  const structureTitleById = useMemo(() => {
    const map = new Map<string, string>();
    for (const structure of structures) map.set(structure.id, structure.title);
    return map;
  }, [structures]);

  const fetchStructures = useCallback(async () => {
    const response = await listFeeStructures({
      className: classFilter,
      academicYear: yearFilter.trim() || undefined,
      searchQuery: searchQuery.trim() || undefined,
      limit: 100,
      offset: 0,
    });
    setStructures(response.structures);
    setTotalStructures(response.totalCount);
  }, [classFilter, yearFilter, searchQuery]);

  const fetchDues = useCallback(async () => {
    const response = await getFeeDues({
      className: duesClass === 'ALL' ? undefined : duesClass,
      academicYear: duesYear.trim() || undefined,
      asOf: duesAsOf || undefined,
    });
    setDuesRows(response.rows);
    setDuesTotals(response.totals);
  }, [duesClass, duesYear, duesAsOf]);

  const fetchPayments = useCallback(async (studentId: string) => {
    if (!studentId) {
      setPayments([]);
      setTotalCollectedPaise(0);
      return;
    }
    setLoadingPayments(true);
    try {
      const response = await listStudentFeePayments(studentId);
      setPayments(response.payments);
      setTotalCollectedPaise(response.totalCollectedPaise);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'भुगतान सूची लोड नहीं हो सकी।');
    } finally {
      setLoadingPayments(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      try {
        const [structuresResponse, studentsResponse, duesResponse] = await Promise.all([
          listFeeStructures({
            academicYear: currentAcademicYear(),
            limit: 100,
            offset: 0,
          }),
          listStudents({ limit: 500, offset: 0 }),
          getFeeDues({ academicYear: currentAcademicYear(), asOf: todayKey }),
        ]);
        if (!cancelled) {
          setStructures(structuresResponse.structures);
          setTotalStructures(structuresResponse.totalCount);
          setStudents(studentsResponse.students);
          setDuesRows(duesResponse.rows);
          setDuesTotals(duesResponse.totals);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'शुल्क जानकारी लोड नहीं हो सकी।');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // Initial load sirf ek baar (authenticated hone par) — filters ke
    // baad ke updates handlers/callbacks se hote hain.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  const refreshAfterFilterChange = async () => {
    try {
      await fetchStructures();
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'शुल्क सूची लोड नहीं हो सकी।');
    }
  };

  const handleSaveStructure = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSavingStructure(true);
    const payload = {
      title: structureForm.title,
      className: structureForm.className,
      amountPaise: rupeesToPaise(structureForm.amountRupees),
      frequency: structureForm.frequency,
      academicYear: structureForm.academicYear,
      dueDate: structureForm.dueDate || null,
      notes: structureForm.notes,
    };
    try {
      if (editing) {
        await updateFeeStructure(editing.id, { ...payload, expectedVersion: editing.version });
        setNotice('शुल्क विवरण अपडेट हो गया।');
      } else {
        await createFeeStructure({ ...payload, active: true });
        setNotice('शुल्क विवरण बन गया। अब छात्रों के भुगतान दर्ज करें।');
      }
      setShowForm(false);
      setEditing(null);
      await fetchStructures();
      await fetchDues();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'FEE_STRUCTURE_CONFLICT') {
        setError('यह शुल्क विवरण अभी किसी और ने बदल दिया था। सूची ताज़ा लोड हो गई है — कृपया फिर से बदलें।');
        setShowForm(false);
        setEditing(null);
        await fetchStructures();
      } else {
        setError(err instanceof Error ? err.message : 'शुल्क विवरण सेव नहीं हो सका।');
      }
    } finally {
      setSavingStructure(false);
    }
  };

  const handleToggleActive = async (structure: SchoolFeeStructure) => {
    setError(null);
    setNotice(null);
    setTogglingId(structure.id);
    try {
      await updateFeeStructure(structure.id, {
        active: !structure.active,
        expectedVersion: structure.version,
      });
      setNotice(structure.active ? 'शुल्क विवरण बंद कर दिया गया।' : 'शुल्क विवरण फिर चालू हो गया।');
      await fetchStructures();
      await fetchDues();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'स्थिति नहीं बदली जा सकी।');
    } finally {
      setTogglingId(null);
    }
  };

  const handleSavePayment = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const unsignedPaise = rupeesToPaise(paymentForm.amountRupees);
    if (!selectedStudentId) {
      setError('कृपया पहले छात्र चुनें।');
      return;
    }
    if (!unsignedPaise || unsignedPaise < 0) {
      setError('कृपया सही राशि दर्ज करें (0 से अधिक)।');
      return;
    }
    const signedPaise =
      paymentForm.kind === 'REFUND'
        ? -unsignedPaise
        : paymentForm.kind === 'ADJUSTMENT'
          ? unsignedPaise * Number(paymentForm.direction)
          : unsignedPaise;
    setSavingPayment(true);
    try {
      const payment = await createFeePayment(selectedStudentId, {
        structureId: paymentForm.structureId || null,
        amountPaise: signedPaise,
        kind: paymentForm.kind,
        mode: paymentForm.mode,
        paidAt: paymentForm.paidAt,
        notes: paymentForm.notes,
      });
      setNotice(`भुगतान दर्ज हो गया। रसीद नंबर: ${payment.receiptNo}`);
      setPaymentForm((previous) => ({ ...previous, amountRupees: '', notes: '' }));
      await fetchPayments(selectedStudentId);
      await fetchDues();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'भुगतान दर्ज नहीं हो सका।');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleLoadDues = async () => {
    setError(null);
    setLoadingDues(true);
    try {
      await fetchDues();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'बकाया सूची लोड नहीं हो सकी।');
    } finally {
      setLoadingDues(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <AdminAuthGate
        school={school}
        authenticatedSchoolSubdomain={authenticatedSchoolSubdomain}
        onLoginAdmin={onLoginAdmin}
        onRequestForgot={() => undefined}
      />
    );
  }

  const setStructureField = <K extends keyof StructureFormValues>(
    key: K,
    value: StructureFormValues[K]
  ) => setStructureForm((previous) => ({ ...previous, [key]: value }));

  const setPaymentField = <K extends keyof PaymentFormValues>(
    key: K,
    value: PaymentFormValues[K]
  ) => setPaymentForm((previous) => ({ ...previous, [key]: value }));

  const openCreate = () => {
    setEditing(null);
    setStructureForm({
      title: '',
      className: school.classes[0] ?? '',
      amountRupees: '',
      frequency: 'MONTHLY',
      academicYear: yearFilter || currentAcademicYear(),
      dueDate: '',
      notes: '',
    });
    setShowForm((previous) => !previous);
  };

  const openEdit = (structure: SchoolFeeStructure) => {
    setEditing(structure);
    setStructureForm({
      title: structure.title,
      className: structure.className,
      amountRupees: String(structure.amountPaise / 100),
      frequency: structure.frequency,
      academicYear: structure.academicYear,
      dueDate: structure.dueDate ?? '',
      notes: structure.notes,
    });
    setShowForm(true);
  };

  const selectedStudent = students.find((student) => student.id === selectedStudentId) ?? null;

  return (
    <div className="space-y-6">
      <div className="pm-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-h2 sm:text-h1 font-bold text-navy-950 flex items-center gap-2">
            <IndianRupee className="w-6 h-6 text-teal-700" aria-hidden="true" />
            शुल्क प्रबंधन (Fees)
          </h1>
          <div className="text-caption text-fg-muted mt-0.5 font-mono">
            सबडोमेन: {schoolLabel(school.subdomain)} · कुल शुल्क विवरण: {totalStructures}
          </div>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="pm-btn-primary px-4 whitespace-nowrap cursor-pointer"
        >
          {showForm && !editing ? (
            <X className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Plus className="w-4 h-4" aria-hidden="true" />
          )}
          <span>{showForm && !editing ? 'फॉर्म बंद करें' : 'नया शुल्क बनाएं'}</span>
        </button>
      </div>

      {notice && (
        <div role="status" className="pm-alert-success">
          {notice}
        </div>
      )}
      {error && (
        <div role="alert" className="pm-alert-error">
          {error}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleSaveStructure} className="pm-card pm-rise p-6 space-y-4">
          <h2 className="font-display text-h2 font-bold text-navy-950">
            {editing ? 'शुल्क विवरण बदलें' : 'नया शुल्क विवरण'}
          </h2>
          <div>
            <label className="pm-label" htmlFor="fee-title">
              नाम (Title) <span className="text-danger-600" aria-hidden="true">*</span>
            </label>
            <input
              id="fee-title"
              type="text"
              required
              value={structureForm.title}
              onChange={(e) => setStructureField('title', e.target.value)}
              placeholder="उदा. मासिक शुल्क (Monthly Fee)"
              className="pm-input"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="pm-label" htmlFor="fee-class">
                कक्षा (Class) <span className="text-danger-600" aria-hidden="true">*</span>
              </label>
              <select
                id="fee-class"
                value={structureForm.className}
                onChange={(e) => setStructureField('className', e.target.value)}
                className="pm-input"
              >
                {school.classes.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="pm-label" htmlFor="fee-amount">
                राशि (₹ में) <span className="text-danger-600" aria-hidden="true">*</span>
              </label>
              <input
                id="fee-amount"
                type="number"
                required
                min={1}
                step="0.01"
                value={structureForm.amountRupees}
                onChange={(e) => setStructureField('amountRupees', e.target.value)}
                placeholder="उदा. 1000"
                className="pm-input font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="pm-label" htmlFor="fee-frequency">
                अवधि (Frequency)
              </label>
              <select
                id="fee-frequency"
                value={structureForm.frequency}
                onChange={(e) => setStructureField('frequency', e.target.value as FeeFrequency)}
                className="pm-input"
              >
                {FEE_FREQUENCY_ORDER.map((frequency) => (
                  <option key={frequency} value={frequency}>
                    {FEE_FREQUENCY_LABELS[frequency].bilingual}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="pm-label" htmlFor="fee-academic-year">
                शैक्षणिक वर्ष (2026-27) <span className="text-danger-600" aria-hidden="true">*</span>
              </label>
              <input
                id="fee-academic-year"
                type="text"
                required
                value={structureForm.academicYear}
                onChange={(e) => setStructureField('academicYear', e.target.value)}
                placeholder="2026-27"
                className="pm-input font-mono"
              />
            </div>
            <div>
              <label className="pm-label" htmlFor="fee-due-date">
                अंतिम तिथि (Due Date)
              </label>
              <input
                id="fee-due-date"
                type="date"
                value={structureForm.dueDate}
                onChange={(e) => setStructureField('dueDate', e.target.value)}
                className="pm-input"
              />
            </div>
          </div>
          <div>
            <label className="pm-label" htmlFor="fee-notes">
              नोट (Notes)
            </label>
            <textarea
              id="fee-notes"
              rows={2}
              value={structureForm.notes}
              onChange={(e) => setStructureField('notes', e.target.value)}
              className="pm-input"
            />
          </div>
          <div className="flex items-center gap-3 pt-1">
            <button type="submit" disabled={savingStructure} className="pm-btn-amber px-5 cursor-pointer">
              {savingStructure ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{savingStructure ? 'सेव हो रहा है...' : editing ? 'बदलाव सेव करें' : 'शुल्क बनाएं'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditing(null);
              }}
              className="pm-btn-ghost px-4 cursor-pointer"
            >
              रद्द करें
            </button>
          </div>
        </form>
      )}

      {/* Structure filters */}
      <div className="pm-card p-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5">
            <label className="pm-label" htmlFor="fee-search">
              खोजें (नाम)
            </label>
            <div className="relative">
              <Search aria-hidden="true" className="w-4 h-4 text-fg-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="fee-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="शुल्क का नाम खोजें..."
                className="pm-input pl-11"
              />
            </div>
          </div>
          <div className="md:col-span-4">
            <label className="pm-label" htmlFor="fee-class-filter">
              कक्षा के अनुसार फ़िल्टर
            </label>
            <select
              id="fee-class-filter"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="pm-input"
            >
              <option value="ALL">सभी कक्षाएं (All Classes)</option>
              {school.classes.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label className="pm-label" htmlFor="fee-year-filter">
              शैक्षणिक वर्ष
            </label>
            <input
              id="fee-year-filter"
              type="text"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              placeholder="2026-27"
              className="pm-input font-mono"
            />
          </div>
        </div>
        <button
          type="button"
          onClick={() => void refreshAfterFilterChange()}
          className="pm-btn-ghost px-4 mt-3 cursor-pointer"
        >
          सूची ताज़ा करें
        </button>
      </div>

      {/* Structures list */}
      <div className="pm-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
          <div className="text-sm font-bold text-fg">सभी शुल्क विवरण ({structures.length} / {totalStructures})</div>
          <div className="text-xs text-fg-muted font-mono">टेनेंट: {school.subdomain}</div>
        </div>

        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-fg-muted text-small">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>शुल्क सूची लोड हो रही है...</span>
          </div>
        ) : structures.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-small font-medium text-fg-muted">अभी कोई शुल्क विवरण नहीं है।</p>
            <p className="text-small text-fg-muted mt-1">
              पहली कक्षा के लिए शुल्क बनाएं — भुगतान उसी से जुड़ेगा।
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="pm-table w-full min-w-[760px] text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-navy-50 text-caption font-semibold text-fg-muted">
                  <th className="py-3 px-4">नाम</th>
                  <th className="py-3 px-4">कक्षा</th>
                  <th className="py-3 px-4">राशि</th>
                  <th className="py-3 px-4">अवधि</th>
                  <th className="py-3 px-4">वर्ष</th>
                  <th className="py-3 px-4">अंतिम तिथि</th>
                  <th className="py-3 px-4">स्थिति</th>
                  <th className="py-3 px-4">कार्रवाई</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-xs">
                {structures.map((structure) => (
                  <tr key={structure.id} className="align-top">
                    <td className="py-3.5 px-4 font-bold text-fg text-sm">{structure.title}</td>
                    <td className="py-3.5 px-4 font-medium text-fg whitespace-nowrap">{structure.className}</td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-fg whitespace-nowrap">
                      {formatPaise(structure.amountPaise)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      {FEE_FREQUENCY_LABELS[structure.frequency][lang]}
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-fg whitespace-nowrap">
                      {structure.academicYear}
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-fg whitespace-nowrap">
                      {structure.dueDate ?? '—'}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                          structure.active
                            ? 'bg-success-100 text-success-800'
                            : 'bg-danger-100 text-danger-800'
                        }`}
                      >
                        {structure.active ? 'चालू' : 'बंद'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(structure)}
                          className="pm-btn-ghost min-h-11 px-2.5 cursor-pointer"
                          aria-label={`${structure.title} बदलें`}
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={togglingId === structure.id}
                          onClick={() => void handleToggleActive(structure)}
                          className="pm-btn-ghost min-h-11 px-2.5 cursor-pointer"
                          aria-label={`${structure.title} ${structure.active ? 'बंद करें' : 'चालू करें'}`}
                        >
                          {togglingId === structure.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Power className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Student payments */}
      <div className="pm-card p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-h2 font-bold text-navy-950">छात्र भुगतान (Student Payments)</h2>
        <div>
          <label className="pm-label" htmlFor="fee-student-select">
            छात्र चुनें (Student) <span className="text-danger-600" aria-hidden="true">*</span>
          </label>
          <select
            id="fee-student-select"
            value={selectedStudentId}
            onChange={(e) => {
              setSelectedStudentId(e.target.value);
              void fetchPayments(e.target.value);
            }}
            className="pm-input"
          >
            <option value="">— छात्र चुनें —</option>
            {students.map((student) => (
              <option key={student.id} value={student.id}>
                {student.studentName} ({student.admissionNo}) · {student.className}
              </option>
            ))}
          </select>
          {selectedStudent && (
            <p className="text-caption text-fg-muted mt-1">
              {selectedStudent.studentName} · {selectedStudent.className} · एडमिशन नं. {selectedStudent.admissionNo}
            </p>
          )}
        </div>

        {selectedStudentId &&
          (loadingPayments ? (
            <div className="p-6 flex items-center justify-center gap-2 text-fg-muted text-small">
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>भुगतान सूची लोड हो रही है...</span>
            </div>
          ) : payments.length === 0 ? (
            <p className="text-small text-fg-muted">इस छात्र का अभी कोई भुगतान रिकॉर्ड नहीं है।</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="pm-table w-full min-w-[720px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-border bg-navy-50 text-caption font-semibold text-fg-muted">
                      <th className="py-3 px-4">रसीद</th>
                      <th className="py-3 px-4">तिथि</th>
                      <th className="py-3 px-4">शुल्क विवरण</th>
                      <th className="py-3 px-4">प्रकार</th>
                      <th className="py-3 px-4">माध्यम</th>
                      <th className="py-3 px-4">राशि</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-xs">
                    {payments.map((payment) => (
                      <tr key={payment.id} className="align-top">
                        <td className="py-3.5 px-4 font-mono tabular-nums font-bold text-fg whitespace-nowrap">
                          {payment.receiptNo}
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-fg whitespace-nowrap">
                          {payment.paidAt}
                        </td>
                        <td className="py-3.5 px-4 text-fg">
                          {payment.structureId
                            ? (structureTitleById.get(payment.structureId) ?? '—')
                            : 'अन्य (Ad-hoc)'}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
                              payment.kind === 'PAYMENT'
                                ? 'bg-success-100 text-success-800'
                                : payment.kind === 'REFUND'
                                  ? 'bg-danger-100 text-danger-800'
                                  : 'bg-warning-100 text-warning-800'
                            }`}
                          >
                            {FEE_PAYMENT_KIND_LABELS[payment.kind][lang]}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {FEE_PAYMENT_MODE_LABELS[payment.mode][lang]}
                        </td>
                        <td
                          className={`py-3.5 px-4 font-mono tabular-nums whitespace-nowrap ${
                            payment.amountPaise < 0 ? 'text-danger-700 font-bold' : 'text-fg'
                          }`}
                        >
                          {formatPaise(payment.amountPaise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-sm font-bold text-fg">
                कुल जमा (Collected): <span className="font-mono tabular-nums">{formatPaise(totalCollectedPaise)}</span>
              </p>
            </>
          ))}

        {selectedStudentId && (
          <form onSubmit={handleSavePayment} className="border-t border-border pt-4 space-y-4">
            <h3 className="font-display text-base font-bold text-navy-950">नया भुगतान दर्ज करें</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="pm-label" htmlFor="fee-payment-structure">
                  शुल्क विवरण (वैकल्पिक)
                </label>
                <select
                  id="fee-payment-structure"
                  value={paymentForm.structureId}
                  onChange={(e) => setPaymentField('structureId', e.target.value)}
                  className="pm-input"
                >
                  <option value="">— कोई विवरण नहीं (Ad-hoc) —</option>
                  {structures
                    .filter((structure) => structure.active)
                    .map((structure) => (
                      <option key={structure.id} value={structure.id}>
                        {structure.title} · {formatPaise(structure.amountPaise)}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="pm-label" htmlFor="fee-payment-kind">
                  प्रकार (Type)
                </label>
                <select
                  id="fee-payment-kind"
                  value={paymentForm.kind}
                  onChange={(e) => setPaymentField('kind', e.target.value as FeePaymentKind)}
                  className="pm-input"
                >
                  {FEE_PAYMENT_KIND_ORDER.map((kind) => (
                    <option key={kind} value={kind}>
                      {FEE_PAYMENT_KIND_LABELS[kind].bilingual}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="pm-label" htmlFor="fee-payment-amount">
                  राशि (₹ में) <span className="text-danger-600" aria-hidden="true">*</span>
                </label>
                <input
                  id="fee-payment-amount"
                  type="number"
                  required
                  min={0}
                  step="0.01"
                  value={paymentForm.amountRupees}
                  onChange={(e) => setPaymentField('amountRupees', e.target.value)}
                  placeholder="उदा. 1000"
                  className="pm-input font-mono tabular-nums"
                />
              </div>
              {paymentForm.kind === 'ADJUSTMENT' ? (
                <div>
                  <label className="pm-label" htmlFor="fee-payment-direction">
                    दिशा (Direction)
                  </label>
                  <select
                    id="fee-payment-direction"
                    value={paymentForm.direction}
                    onChange={(e) => setPaymentField('direction', e.target.value as '1' | '-1')}
                    className="pm-input"
                  >
                    <option value="1">जोड़ें (+) — जमा बढ़ेगा</option>
                    <option value="-1">घटाएं (−) — जमा घटेगा</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label className="pm-label" htmlFor="fee-payment-mode">
                    माध्यम (Mode)
                  </label>
                  <select
                    id="fee-payment-mode"
                    value={paymentForm.mode}
                    onChange={(e) => setPaymentField('mode', e.target.value as FeePaymentMode)}
                    className="pm-input"
                  >
                    {FEE_PAYMENT_MODE_ORDER.map((mode) => (
                      <option key={mode} value={mode}>
                        {FEE_PAYMENT_MODE_LABELS[mode].bilingual}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="pm-label" htmlFor="fee-payment-date">
                  भुगतान तिथि (Date) <span className="text-danger-600" aria-hidden="true">*</span>
                </label>
                <input
                  id="fee-payment-date"
                  type="date"
                  required
                  value={paymentForm.paidAt}
                  onChange={(e) => setPaymentField('paidAt', e.target.value)}
                  className="pm-input"
                />
              </div>
              <div>
                <label className="pm-label" htmlFor="fee-payment-notes">
                  नोट (Notes)
                </label>
                <input
                  id="fee-payment-notes"
                  type="text"
                  value={paymentForm.notes}
                  onChange={(e) => setPaymentField('notes', e.target.value)}
                  className="pm-input"
                />
              </div>
            </div>
            {paymentForm.kind === 'ADJUSTMENT' && (
              <div className="sm:max-w-xs">
                <label className="pm-label" htmlFor="fee-payment-mode-adjustment">
                  माध्यम (Mode)
                </label>
                <select
                  id="fee-payment-mode-adjustment"
                  value={paymentForm.mode}
                  onChange={(e) => setPaymentField('mode', e.target.value as FeePaymentMode)}
                  className="pm-input"
                >
                  {FEE_PAYMENT_MODE_ORDER.map((mode) => (
                    <option key={mode} value={mode}>
                      {FEE_PAYMENT_MODE_LABELS[mode].bilingual}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <button type="submit" disabled={savingPayment} className="pm-btn-amber px-5 cursor-pointer">
              {savingPayment ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <IndianRupee className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{savingPayment ? 'दर्ज हो रहा है...' : 'भुगतान दर्ज करें'}</span>
            </button>
          </form>
        )}
      </div>

      {/* Dues summary */}
      <div className="pm-card p-5 sm:p-6 space-y-4">
        <h2 className="font-display text-h2 font-bold text-navy-950">बकाया राशि (Dues)</h2>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-3">
            <label className="pm-label" htmlFor="dues-year">
              शैक्षणिक वर्ष
            </label>
            <input
              id="dues-year"
              type="text"
              value={duesYear}
              onChange={(e) => setDuesYear(e.target.value)}
              placeholder="2026-27"
              className="pm-input font-mono"
            />
          </div>
          <div className="md:col-span-3">
            <label className="pm-label" htmlFor="dues-asof">
              तिथि तक (As on)
            </label>
            <input
              id="dues-asof"
              type="date"
              value={duesAsOf}
              onChange={(e) => setDuesAsOf(e.target.value)}
              className="pm-input"
            />
          </div>
          <div className="md:col-span-4">
            <label className="pm-label" htmlFor="dues-class">
              कक्षा के अनुसार फ़िल्टर
            </label>
            <select
              id="dues-class"
              value={duesClass}
              onChange={(e) => setDuesClass(e.target.value)}
              className="pm-input"
            >
              <option value="ALL">सभी कक्षाएं (All Classes)</option>
              {school.classes.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <button
              type="button"
              disabled={loadingDues}
              onClick={() => void handleLoadDues()}
              className="pm-btn-primary w-full px-4 cursor-pointer"
            >
              {loadingDues ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : null}
              <span>देय सूची देखें</span>
            </button>
          </div>
        </div>

        {duesRows.length === 0 ? (
          <p className="text-small text-fg-muted">इस वर्ष/कक्षा में दिखाने के लिए कोई सक्रिय छात्र नहीं मिला।</p>
        ) : (
          <div className="overflow-x-auto border border-border rounded-control">
            <table className="pm-table w-full min-w-[720px] text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-navy-50 text-caption font-semibold text-fg-muted">
                  <th className="py-3 px-4">छात्र</th>
                  <th className="py-3 px-4">एडमिशन नं.</th>
                  <th className="py-3 px-4">कक्षा</th>
                  <th className="py-3 px-4 text-right">अपेक्षित (Expected)</th>
                  <th className="py-3 px-4 text-right">जमा (Collected)</th>
                  <th className="py-3 px-4 text-right">बकाया (Balance)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-xs">
                {duesRows.map((row) => (
                  <tr key={row.studentId} className="align-top">
                    <td className="py-3.5 px-4 font-bold text-fg text-sm">{row.studentName}</td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-fg whitespace-nowrap">{row.admissionNo}</td>
                    <td className="py-3.5 px-4 font-medium text-fg whitespace-nowrap">{row.className}</td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-fg whitespace-nowrap">
                      {formatPaise(row.expectedPaise)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-fg whitespace-nowrap">
                      {formatPaise(row.collectedPaise)}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold font-mono tabular-nums ${
                          row.balancePaise > 0
                            ? 'bg-danger-100 text-danger-800'
                            : row.balancePaise < 0
                              ? 'bg-info-100 text-info-800'
                              : 'bg-success-100 text-success-800'
                        }`}
                      >
                        {row.balancePaise > 0
                          ? formatPaise(row.balancePaise)
                          : row.balancePaise < 0
                            ? `अग्रिम ${formatPaise(-row.balancePaise)}`
                            : 'पूरी जमा'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {duesRows.length > 0 && (
          <p className="text-sm text-fg">
            कुल अपेक्षित: <span className="font-mono tabular-nums font-bold">{formatPaise(duesTotals.expectedPaise)}</span>
            {' · '}कुल जमा: <span className="font-mono tabular-nums font-bold">{formatPaise(duesTotals.collectedPaise)}</span>
            {' · '}कुल बकाया: <span className="font-mono tabular-nums font-bold">{formatPaise(duesTotals.balancePaise)}</span>
            {' · '}छात्र: {duesTotals.studentCount}
          </p>
        )}
      </div>
    </div>
  );
}
