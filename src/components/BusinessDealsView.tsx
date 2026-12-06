import React, { useMemo, useState } from 'react';
import { Briefcase, Plus, Edit2, X, Download } from 'lucide-react';
import { BusinessDeal, Customer, DealStage, StaffMember } from '../types/crm';
import { exportDealsExcel } from '../lib/reportGenerator';

interface BusinessDealsViewProps {
  deals: BusinessDeal[];
  customers: Customer[];
  currentUser: StaffMember;
  onSaveDeal: (
    data: Omit<BusinessDeal, 'id' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>,
    existing?: BusinessDeal
  ) => Promise<void>;
}

const DEAL_STAGES: DealStage[] = [
  'New Opportunity',
  'Positive',
  'Negative',
  'Closed Business',
];

export const BusinessDealsView: React.FC<BusinessDealsViewProps> = ({
  deals,
  customers,
  currentUser,
  onSaveDeal,
}) => {
  const [stageFilter, setStageFilter] = useState<'ALL' | DealStage>('ALL');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<BusinessDeal | null>(null);

  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [productRequirements, setProductRequirements] = useState('');
  const [stage, setStage] = useState<DealStage>('New Opportunity');
  const [businessValue, setBusinessValue] = useState('0');
  const [currency, setCurrency] = useState('USD');
  const [dealDate, setDealDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Strict Separation Rule: Positive (Not Closed) is NEVER counted in Closed Business!
  const stats = useMemo(() => {
    const positive = deals.filter((d) => d.stage === 'Positive');
    const negative = deals.filter((d) => d.stage === 'Negative');
    const closed = deals.filter((d) => d.stage === 'Closed Business');
    const closedValue = closed.reduce((acc, d) => acc + (Number(d.businessValue) || 0), 0);
    const positiveValue = positive.reduce((acc, d) => acc + (Number(d.businessValue) || 0), 0);
    return {
      opportunities: deals.filter((d) => d.stage === 'New Opportunity').length,
      positiveCount: positive.length,
      positiveValue,
      negativeCount: negative.length,
      closedCount: closed.length,
      closedValue,
    };
  }, [deals]);

  const filtered = useMemo(() => {
    if (stageFilter === 'ALL') return deals;
    return deals.filter((d) => d.stage === stageFilter);
  }, [deals, stageFilter]);

  const openAdd = () => {
    setEditing(null);
    setCustomerId('');
    setCustomerName('');
    setCompanyName('');
    setContactNumber('');
    setProductRequirements('');
    setStage('New Opportunity');
    setBusinessValue('0');
    setCurrency('USD');
    setDealDate(new Date().toISOString().slice(0, 10));
    setNotes('');
    setError(null);
    setShowForm(true);
  };

  const openEdit = (d: BusinessDeal) => {
    setEditing(d);
    setCustomerId(d.customerId || '');
    setCustomerName(d.customerName);
    setCompanyName(d.companyName || '');
    setContactNumber(d.contactNumber || '');
    setProductRequirements(d.productRequirements);
    setStage(d.stage);
    setBusinessValue(String(d.businessValue || 0));
    setCurrency(d.currency || 'USD');
    setDealDate(d.dealDate);
    setNotes(d.notes || '');
    setError(null);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !productRequirements.trim()) {
      setError('Customer Name and Product Requirements are required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSaveDeal(
        {
          customerId,
          customerName: customerName.trim(),
          companyName: companyName.trim(),
          contactNumber: contactNumber.trim(),
          productRequirements: productRequirements.trim(),
          stage,
          businessValue: Math.max(0, Number(businessValue) || 0),
          currency: currency.trim() || 'USD',
          staffId: editing?.staffId || currentUser.uid,
          staffName: editing?.staffName || currentUser.displayName,
          dealDate,
          notes: notes.trim(),
        },
        editing || undefined
      );
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save deal.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Business & Closed Deals</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Positive opportunities and Closed Business are tracked and reported separately
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {(currentUser.role === 'ADMIN' || currentUser.canExport) && (
            <button
              type="button"
              onClick={() => exportDealsExcel(filtered)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              Export Excel
            </button>
          )}
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Add Opportunity
          </button>
        </div>
      </div>

      {/* Strict 4-card separation */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">New Opportunities</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{stats.opportunities}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">1. Positive (Not Closed)</p>
          <p className="text-2xl font-bold text-blue-700 tabular-nums mt-1">{stats.positiveCount}</p>
          <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-1">
            Pipeline: ${stats.positiveValue.toLocaleString()}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">2. Negative</p>
          <p className="text-2xl font-bold text-red-700 tabular-nums mt-1">{stats.negativeCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">3. Closed Business</p>
          <p className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">{stats.closedCount}</p>
          <p className="text-[11px] text-emerald-800 font-mono tabular-nums mt-1">
            Won Value: ${stats.closedValue.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Stage Filter */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg w-fit">
        {(['ALL', ...DEAL_STAGES] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStageFilter(st)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
              stageFilter === st
                ? 'bg-[#0B1F3A] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {st === 'ALL' ? 'All Stages' : st}
          </button>
        ))}
      </div>

      {/* Deals Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Customer & Company</th>
                <th className="px-4 py-3 font-medium">Product Requirements</th>
                <th className="px-4 py-3 font-medium">Stage</th>
                <th className="px-4 py-3 font-medium text-right">Value</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Staff</th>
                <th className="px-4 py-3 font-medium text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((d) => {
                const lockedForStaff =
                  d.stage === 'Closed Business' && currentUser.role !== 'ADMIN';
                return (
                  <tr key={d.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{d.customerName}</div>
                      <div className="text-xs text-slate-500">
                        {d.companyName || '—'} · <span className="font-mono">{d.contactNumber || '—'}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 max-w-sm">
                      {d.productRequirements}
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      <span
                        className={
                          d.stage === 'Closed Business'
                            ? 'text-emerald-700'
                            : d.stage === 'Positive'
                            ? 'text-blue-700'
                            : d.stage === 'Negative'
                            ? 'text-red-700'
                            : 'text-slate-700'
                        }
                      >
                        {d.stage}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-900">
                      {d.currency || 'USD'} {Number(d.businessValue || 0).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-600">{d.dealDate}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{d.staffName}</td>
                    <td className="px-4 py-3 text-right">
                      {!lockedForStaff ? (
                        <button
                          type="button"
                          onClick={() => openEdit(d)}
                          className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">Locked</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center">
                    <Briefcase className="w-6 h-6 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-medium text-slate-700">No business deals recorded</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-xl bg-white rounded-xl border border-slate-200 shadow-xl my-8">
            <div className="flex items-center justify-between px-6 py-4 bg-[#0B1F3A] text-white rounded-t-xl">
              <h3 className="text-base font-semibold">
                {editing ? 'Edit Business Deal' : 'New Business Opportunity'}
              </h3>
              <button type="button" onClick={() => setShowForm(false)} className="p-1.5 text-slate-300 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800">
                  {error}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Select Customer (Optional)
                </label>
                <select
                  value={customerId}
                  onChange={(e) => {
                    const found = customers.find((c) => c.id === e.target.value);
                    setCustomerId(e.target.value);
                    if (found) {
                      setCustomerName(found.customerName);
                      setCompanyName(found.companyName || '');
                      setContactNumber(found.mobileNumber);
                      if (!productRequirements && found.requirements) {
                        setProductRequirements(found.requirements);
                      }
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">— Enter Manually —</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.customerName} ({c.companyName || c.mobileNumber})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Customer Name *
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Company</label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Contact Number
                  </label>
                  <input
                    type="text"
                    value={contactNumber}
                    onChange={(e) => setContactNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Stage *</label>
                  <select
                    value={stage}
                    onChange={(e) => setStage(e.target.value as DealStage)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {DEAL_STAGES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Business Value
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={businessValue}
                    onChange={(e) => setBusinessValue(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date *</label>
                  <input
                    type="date"
                    value={dealDate}
                    onChange={(e) => setDealDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Product Requirements *
                </label>
                <textarea
                  rows={2}
                  value={productRequirements}
                  onChange={(e) => setProductRequirements(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
                >
                  {saving ? 'Saving...' : 'Save Deal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
