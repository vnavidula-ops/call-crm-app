import React, { useMemo, useState } from 'react';
import { MapPin, Plus, Search, Edit2, X, Camera, Download } from 'lucide-react';
import { Customer, StaffMember, VisitRecord, VisitResult } from '../types/crm';
import { exportVisitsExcel } from '../lib/reportGenerator';

interface VisitsViewProps {
  visits: VisitRecord[];
  customers: Customer[];
  staffList: StaffMember[];
  currentUser: StaffMember;
  onSaveVisit: (
    data: Omit<VisitRecord, 'id' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>,
    existing?: VisitRecord
  ) => Promise<void>;
}

const VISIT_RESULTS: VisitResult[] = [
  'Positive',
  'Negative',
  'Follow-up Required',
  'Closed Business',
];

export const VisitsView: React.FC<VisitsViewProps> = ({
  visits,
  customers,
  staffList,
  currentUser,
  onSaveVisit,
}) => {
  const [search, setSearch] = useState('');
  const [staffFilter, setStaffFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<VisitRecord | null>(null);

  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [visitDate, setVisitDate] = useState(new Date().toISOString().slice(0, 10));
  const [visitTime, setVisitTime] = useState('10:00');
  const [location, setLocation] = useState('');
  const [businessRequirement, setBusinessRequirement] = useState('');
  const [discussionDetails, setDiscussionDetails] = useState('');
  const [visitResult, setVisitResult] = useState<VisitResult>('Positive');
  const [nextFollowUpDate, setNextFollowUpDate] = useState('');
  const [remarks, setRemarks] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openAdd = () => {
    setEditing(null);
    setCustomerId('');
    setCustomerName('');
    setCompanyName('');
    setContactPerson('');
    setVisitDate(new Date().toISOString().slice(0, 10));
    setVisitTime(new Date().toTimeString().slice(0, 5));
    setLocation('');
    setBusinessRequirement('');
    setDiscussionDetails('');
    setVisitResult('Positive');
    setNextFollowUpDate('');
    setRemarks('');
    setPhotoUrl('');
    setError(null);
    setShowForm(true);
  };

  const openEdit = (v: VisitRecord) => {
    setEditing(v);
    setCustomerId(v.customerId || '');
    setCustomerName(v.customerName);
    setCompanyName(v.companyName || '');
    setContactPerson(v.contactPerson || '');
    setVisitDate(v.visitDate);
    setVisitTime(v.visitTime);
    setLocation(v.location);
    setBusinessRequirement(v.businessRequirement || '');
    setDiscussionDetails(v.discussionDetails || '');
    setVisitResult(v.visitResult);
    setNextFollowUpDate(v.nextFollowUpDate || '');
    setRemarks(v.remarks || '');
    setPhotoUrl(v.photoUrl || '');
    setError(null);
    setShowForm(true);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = img.width > 640 ? 640 / img.width : 1;
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setPhotoUrl(canvas.toDataURL('image/jpeg', 0.7).slice(0, 118000));
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !location.trim()) {
      setError('Customer Name and Visit Location are required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSaveVisit(
        {
          customerId,
          customerName: customerName.trim(),
          companyName: companyName.trim(),
          contactPerson: contactPerson.trim(),
          visitDate,
          visitTime,
          location: location.trim(),
          staffId: editing?.staffId || currentUser.uid,
          staffName: editing?.staffName || currentUser.displayName,
          businessRequirement: businessRequirement.trim(),
          discussionDetails: discussionDetails.trim(),
          visitResult,
          nextFollowUpDate,
          remarks: remarks.trim(),
          photoUrl,
        },
        editing || undefined
      );
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save visit.');
    } finally {
      setSaving(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visits.filter((v) => {
      if (staffFilter !== 'ALL' && v.staffId !== staffFilter) return false;
      if (dateFilter && v.visitDate !== dateFilter) return false;
      if (!q) return true;
      return (
        v.customerName.toLowerCase().includes(q) ||
        (v.companyName || '').toLowerCase().includes(q) ||
        v.location.toLowerCase().includes(q)
      );
    });
  }, [visits, search, staffFilter, dateFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Visit Management</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Track field and office meetings with discussion logs and visit photographs
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {(currentUser.role === 'ADMIN' || currentUser.canExport) && (
            <button
              type="button"
              onClick={() => exportVisitsExcel(filtered)}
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
            Add Visit
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer, company, or location..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
          />
        </div>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg"
        />
        {currentUser.role === 'ADMIN' && (
          <select
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
          >
            <option value="ALL">All Staff Members</option>
            {staffList.map((s) => (
              <option key={s.uid} value={s.uid}>
                {s.displayName}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Customer & Company</th>
                <th className="px-4 py-3 font-medium">Location</th>
                <th className="px-4 py-3 font-medium">Date & Time</th>
                <th className="px-4 py-3 font-medium">Result</th>
                <th className="px-4 py-3 font-medium">Next Follow-up</th>
                <th className="px-4 py-3 font-medium">Staff</th>
                <th className="px-4 py-3 font-medium text-right">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50/80">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{v.customerName}</div>
                    <div className="text-xs text-slate-500">{v.companyName || '—'}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">{v.location}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                    {v.visitDate} {v.visitTime}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-800">{v.visitResult}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600">
                    {v.nextFollowUpDate || '—'}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{v.staffName}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEdit(v)}
                      className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center">
                    <MapPin className="w-6 h-6 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-medium text-slate-700">No visits recorded</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 shadow-xl my-8">
            <div className="flex items-center justify-between px-6 py-4 bg-[#0B1F3A] text-white rounded-t-xl">
              <h3 className="text-base font-semibold">
                {editing ? 'Edit Visit Log' : 'Record Customer Visit'}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Select Existing Customer (Optional)
                  </label>
                  <select
                    value={customerId}
                    onChange={(e) => {
                      const found = customers.find((c) => c.id === e.target.value);
                      setCustomerId(e.target.value);
                      if (found) {
                        setCustomerName(found.customerName);
                        setCompanyName(found.companyName || '');
                        setContactPerson(found.contactPerson || '');
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">— Type Manually Below —</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.customerName} ({c.companyName || c.mobileNumber})
                      </option>
                    ))}
                  </select>
                </div>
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
                    Contact Person
                  </label>
                  <input
                    type="text"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Visit Date *</label>
                  <input
                    type="date"
                    value={visitDate}
                    onChange={(e) => setVisitDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Visit Time *</label>
                  <input
                    type="time"
                    value={visitTime}
                    onChange={(e) => setVisitTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                    required
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Visit Location *
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="Site address, industrial zone, or office location"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Visit Result
                  </label>
                  <select
                    value={visitResult}
                    onChange={(e) => setVisitResult(e.target.value as VisitResult)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {VISIT_RESULTS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Next Follow-up Date
                  </label>
                  <input
                    type="date"
                    value={nextFollowUpDate}
                    onChange={(e) => setNextFollowUpDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Business Requirement
                </label>
                <input
                  type="text"
                  value={businessRequirement}
                  onChange={(e) => setBusinessRequirement(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Discussion Details
                </label>
                <textarea
                  rows={3}
                  value={discussionDetails}
                  onChange={(e) => setDiscussionDetails(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
                  <Camera className="w-4 h-4" />
                  {photoUrl ? 'Replace Visit Photo' : 'Attach Visit Photo'}
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                </label>
                {photoUrl && (
                  <img src={photoUrl} alt="Visit attachment" className="h-12 rounded border border-slate-200" />
                )}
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
                  {saving ? 'Saving...' : 'Save Visit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
