import React, { useMemo, useState } from 'react';
import { X, PhoneIncoming, Building2, Plus, CheckCircle2 } from 'lucide-react';
import {
  AppSettings,
  CallDirection,
  CallPreviewDraft,
  CallSource,
  CallStatus,
  Company,
  Customer,
  StaffMember,
} from '../types/crm';
import { normalizePhone } from '../lib/crmService';

interface CallPreviewModalProps {
  draft: CallPreviewDraft;
  customers: Customer[];
  companies: Company[];
  staffList: StaffMember[];
  currentUser: StaffMember;
  settings: AppSettings | null;
  onClose: () => void;
  onSave: (finalDraft: CallPreviewDraft, createNewCompany: boolean) => Promise<void>;
}

const CALL_STATUSES: CallStatus[] = [
  'Positive',
  'Negative',
  'Follow-up Required',
  'Closed Business',
  'No Answer',
  'Missed Call',
];

const CALL_SOURCES: CallSource[] = ['SIM 1', 'SIM 2', '3CX', 'MANUAL'];
const CALL_DIRECTIONS: CallDirection[] = ['INCOMING', 'OUTGOING', 'MISSED'];

export const CallPreviewModal: React.FC<CallPreviewModalProps> = ({
  draft,
  customers,
  companies,
  staffList,
  currentUser,
  settings,
  onClose,
  onSave,
}) => {
  const matchedCustomer = useMemo(() => {
    const target = normalizePhone(draft.phoneNumber);
    if (!target) return undefined;
    return customers.find(
      (c) =>
        normalizePhone(c.mobileNumber) === target ||
        (c.whatsappNumber && normalizePhone(c.whatsappNumber) === target)
    );
  }, [customers, draft.phoneNumber]);

  const [form, setForm] = useState<CallPreviewDraft>(() => ({
    ...draft,
    customerId: draft.customerId || matchedCustomer?.id || '',
    customerName: draft.customerName || matchedCustomer?.customerName || '',
    companyName: draft.companyName || matchedCustomer?.companyName || '',
    contactPerson: draft.contactPerson || matchedCustomer?.contactPerson || '',
    businessType: draft.businessType || matchedCustomer?.businessCategory || '',
    requirements: draft.requirements || matchedCustomer?.requirements || '',
    staffId: draft.staffId || matchedCustomer?.assignedStaffId || currentUser.uid,
    staffName: draft.staffName || matchedCustomer?.assignedStaffName || currentUser.displayName,
    suggestedPreviousCompany: matchedCustomer?.companyName || draft.suggestedPreviousCompany,
  }));

  const [newCompanyMode, setNewCompanyMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sim1Label = settings?.sim1Label || 'CMG';
  const sim2Label = settings?.sim2Label || 'JE';

  const handlePhoneLookup = (phoneVal: string) => {
    const clean = normalizePhone(phoneVal);
    const match = clean
      ? customers.find(
          (c) =>
            normalizePhone(c.mobileNumber) === clean ||
            (c.whatsappNumber && normalizePhone(c.whatsappNumber) === clean)
        )
      : undefined;

    setForm((prev) => ({
      ...prev,
      phoneNumber: phoneVal,
      customerId: match ? match.id : prev.customerId,
      customerName: match && !prev.customerName ? match.customerName : prev.customerName,
      companyName: match && !prev.companyName ? match.companyName || '' : prev.companyName,
      contactPerson: match && !prev.contactPerson ? match.contactPerson || '' : prev.contactPerson,
      businessType: match && !prev.businessType ? match.businessCategory || '' : prev.businessType,
      suggestedPreviousCompany: match?.companyName || prev.suggestedPreviousCompany,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.phoneNumber.trim() || form.phoneNumber.trim().length < 3) {
      setError('A valid phone number is required.');
      return;
    }
    if (!form.customerName.trim()) {
      setError('Customer Name is required before saving.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(form, newCompanyMode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save call record.');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-3xl bg-white rounded-xl border border-slate-200 shadow-xl my-8">
        <div className="flex items-center justify-between px-6 py-4 bg-[#0B1F3A] text-white rounded-t-xl">
          <div className="flex items-center gap-3">
            <PhoneIncoming className="w-5 h-5 text-blue-300" />
            <div>
              <h2 className="text-base font-semibold">Editable Call Preview & Review</h2>
              <p className="text-xs text-slate-300">
                Review and verify all 11 CRM fields before committing to Firebase
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="Close call preview"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {form.suggestedPreviousCompany && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-700 shrink-0" />
                <span>
                  Previously associated company:{' '}
                  <strong className="font-semibold">{form.suggestedPreviousCompany}</strong>
                  {' · '}Editable for this call
                </span>
              </div>
              {form.companyName !== form.suggestedPreviousCompany && (
                <button
                  type="button"
                  onClick={() => {
                    setNewCompanyMode(false);
                    setForm((p) => ({ ...p, companyName: form.suggestedPreviousCompany || '' }));
                  }}
                  className="px-2.5 py-1 rounded bg-white border border-blue-300 text-blue-800 font-medium hover:bg-blue-100"
                >
                  Apply Suggestion
                </button>
              )}
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 1. Phone Number */}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                1. Phone Number *
              </label>
              <input
                type="text"
                value={form.phoneNumber}
                onChange={(e) => handlePhoneLookup(e.target.value)}
                placeholder="+971 50 123 4567"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                required
              />
            </div>

            {/* 2. Customer Name */}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                2. Customer Name *
              </label>
              <input
                type="text"
                value={form.customerName}
                onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                placeholder="Customer full name"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                required
              />
            </div>

            {/* 4. Contact Person */}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                4. Contact Person
              </label>
              <input
                type="text"
                value={form.contactPerson}
                onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                placeholder="Decision maker / contact"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* 3. Company Name (Selectable or New — Never Locked) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-slate-700">
                  3. Company Name (Changeable Anytime)
                </label>
                <button
                  type="button"
                  onClick={() => setNewCompanyMode(!newCompanyMode)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-900"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {newCompanyMode ? 'Select Existing' : 'Create New Company'}
                </button>
              </div>

              {newCompanyMode ? (
                <input
                  type="text"
                  value={form.companyName}
                  onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                  placeholder="Enter new company name"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              ) : (
                <select
                  value={form.companyName === '' ? '' : companies.some((c) => c.name === form.companyName) ? form.companyName : '__custom__'}
                  onChange={(e) => {
                    if (e.target.value === '__custom__') {
                      setNewCompanyMode(true);
                    } else {
                      setForm({ ...form, companyName: e.target.value });
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="">— No Company Selected —</option>
                  {companies.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                  {form.companyName && !companies.some((c) => c.name === form.companyName) && (
                    <option value="__custom__">{form.companyName} (New)</option>
                  )}
                  <option value="__custom__">+ Type New Company Name...</option>
                </select>
              )}
            </div>

            {/* 5. Business Type */}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                5. Business Type
              </label>
              <input
                type="text"
                list="crm-business-categories"
                value={form.businessType}
                onChange={(e) => setForm({ ...form, businessType: e.target.value })}
                placeholder="e.g. Wholesale & Distribution"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <datalist id="crm-business-categories">
                {(settings?.businessCategories || []).map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>
          </div>

          {/* 6 & 7. Requirement & Call Remarks */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                6. Customer Requirement
              </label>
              <textarea
                rows={3}
                value={form.requirements}
                onChange={(e) => setForm({ ...form, requirements: e.target.value })}
                placeholder="Products, quantities, or service inquired..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                7. Call Remarks
              </label>
              <textarea
                rows={3}
                value={form.remarks}
                onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                placeholder="Summary of conversation and next action..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>

          {/* 8, 9, 10, 11 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                8. Call Status
              </label>
              <select
                value={form.callStatus}
                onChange={(e) => setForm({ ...form, callStatus: e.target.value as CallStatus })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {CALL_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                9. Follow-up Date
              </label>
              <input
                type="date"
                value={form.followUpDate}
                onChange={(e) => setForm({ ...form, followUpDate: e.target.value })}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                10. Assigned Staff
              </label>
              <select
                value={form.staffId}
                disabled={currentUser.role !== 'ADMIN'}
                onChange={(e) => {
                  const chosen = staffList.find((s) => s.uid === e.target.value);
                  setForm({
                    ...form,
                    staffId: e.target.value,
                    staffName: chosen?.displayName || form.staffName,
                  });
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white disabled:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {staffList.map((s) => (
                  <option key={s.uid} value={s.uid}>
                    {s.displayName}
                  </option>
                ))}
                {!staffList.some((s) => s.uid === form.staffId) && (
                  <option value={form.staffId}>{form.staffName}</option>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                11. Call Source
              </label>
              <select
                value={form.callSource}
                onChange={(e) => setForm({ ...form, callSource: e.target.value as CallSource })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {CALL_SOURCES.map((src) => (
                  <option key={src} value={src}>
                    {src === 'SIM 1'
                      ? `SIM 1 (${sim1Label})`
                      : src === 'SIM 2'
                      ? `SIM 2 (${sim2Label})`
                      : src}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Direction, Date, Time, Duration */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Direction</label>
              <select
                value={form.direction}
                onChange={(e) => setForm({ ...form, direction: e.target.value as CallDirection })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                {CALL_DIRECTIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Call Date</label>
              <input
                type="date"
                value={form.callDate}
                onChange={(e) => setForm({ ...form, callDate: e.target.value })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Call Time</label>
              <input
                type="time"
                value={form.callTime}
                onChange={(e) => setForm({ ...form, callTime: e.target.value })}
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Duration (seconds)
              </label>
              <input
                type="number"
                min={0}
                max={86400}
                value={form.durationSeconds}
                onChange={(e) =>
                  setForm({ ...form, durationSeconds: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Discard
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              {saving ? 'Saving Record...' : 'Confirm & Save Call'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
