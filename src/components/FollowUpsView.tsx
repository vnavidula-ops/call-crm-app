import React, { useMemo, useState } from 'react';
import { CalendarClock, Plus, Bell, Check, X, Download } from 'lucide-react';
import { Customer, FollowUp, FollowUpStatus, StaffMember } from '../types/crm';
import { exportFollowUpsExcel } from '../lib/reportGenerator';

interface FollowUpsViewProps {
  followups: FollowUp[];
  customers: Customer[];
  staffList: StaffMember[];
  currentUser: StaffMember;
  onSaveFollowUp: (
    data: Omit<FollowUp, 'id' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>,
    existing?: FollowUp
  ) => Promise<void>;
}

const FOLLOWUP_STATUSES: FollowUpStatus[] = ['Pending', 'Completed', 'Postponed', 'Cancelled'];

export const FollowUpsView: React.FC<FollowUpsViewProps> = ({
  followups,
  customers,
  staffList,
  currentUser,
  onSaveFollowUp,
}) => {
  const [bucket, setBucket] = useState<'TODAY' | 'UPCOMING' | 'OVERDUE' | 'ALL'>('TODAY');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<FollowUp | null>(null);

  const todayStr = new Date().toISOString().slice(0, 10);

  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [followUpDate, setFollowUpDate] = useState(todayStr);
  const [followUpTime, setFollowUpTime] = useState('10:00');
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [staffId, setStaffId] = useState(currentUser.uid);
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<FollowUpStatus>('Pending');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const counts = useMemo(() => {
    const today = followups.filter((f) => f.status === 'Pending' && f.followUpDate === todayStr).length;
    const upcoming = followups.filter((f) => f.status === 'Pending' && f.followUpDate > todayStr).length;
    const overdue = followups.filter((f) => f.status === 'Pending' && f.followUpDate < todayStr).length;
    return { today, upcoming, overdue, all: followups.length };
  }, [followups, todayStr]);

  const filtered = useMemo(() => {
    return followups.filter((f) => {
      if (bucket === 'TODAY') return f.status === 'Pending' && f.followUpDate === todayStr;
      if (bucket === 'UPCOMING') return f.status === 'Pending' && f.followUpDate > todayStr;
      if (bucket === 'OVERDUE') return f.status === 'Pending' && f.followUpDate < todayStr;
      return true;
    });
  }, [followups, bucket, todayStr]);

  const openAdd = () => {
    setEditing(null);
    setCustomerId('');
    setCustomerName('');
    setCompanyName('');
    setPhoneNumber('');
    setFollowUpDate(todayStr);
    setFollowUpTime('10:00');
    setReminderEnabled(true);
    setStaffId(currentUser.uid);
    setDescription('');
    setStatus('Pending');
    setError(null);
    setShowForm(true);
  };

  const openEdit = (f: FollowUp) => {
    setEditing(f);
    setCustomerId(f.customerId || '');
    setCustomerName(f.customerName);
    setCompanyName(f.companyName || '');
    setPhoneNumber(f.phoneNumber || '');
    setFollowUpDate(f.followUpDate);
    setFollowUpTime(f.followUpTime);
    setReminderEnabled(f.reminderEnabled);
    setStaffId(f.staffId);
    setDescription(f.description);
    setStatus(f.status);
    setError(null);
    setShowForm(true);
  };

  const requestNotificationPermission = async () => {
    if ('Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !description.trim()) {
      setError('Customer Name and Follow-up Description are required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (reminderEnabled) {
        await requestNotificationPermission();
      }
      const chosen = staffList.find((s) => s.uid === staffId) || currentUser;
      await onSaveFollowUp(
        {
          customerId,
          customerName: customerName.trim(),
          companyName: companyName.trim(),
          phoneNumber: phoneNumber.trim(),
          followUpDate,
          followUpTime,
          reminderEnabled,
          staffId: editing ? editing.staffId : chosen.uid,
          staffName: editing ? editing.staffName : chosen.displayName,
          description: description.trim(),
          status,
        },
        editing || undefined
      );
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save follow-up.');
    } finally {
      setSaving(false);
    }
  };

  const markStatus = async (f: FollowUp, nextStatus: FollowUpStatus) => {
    await onSaveFollowUp(
      {
        customerId: f.customerId,
        customerName: f.customerName,
        companyName: f.companyName,
        phoneNumber: f.phoneNumber,
        followUpDate: f.followUpDate,
        followUpTime: f.followUpTime,
        reminderEnabled: f.reminderEnabled,
        staffId: f.staffId,
        staffName: f.staffName,
        description: f.description,
        status: nextStatus,
      },
      f
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Smart Follow-up Schedule</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Track Today&apos;s, Upcoming, and Overdue follow-ups with reminder notifications
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {(currentUser.role === 'ADMIN' || currentUser.canExport) && (
            <button
              type="button"
              onClick={() => exportFollowUpsExcel(filtered)}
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
            Add Follow-up
          </button>
        </div>
      </div>

      {/* Bucket Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg w-fit">
        {(
          [
            ['TODAY', `Today (${counts.today})`],
            ['UPCOMING', `Upcoming (${counts.upcoming})`],
            ['OVERDUE', `Overdue (${counts.overdue})`],
            ['ALL', `All (${counts.all})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setBucket(key)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
              bucket === key
                ? key === 'OVERDUE'
                  ? 'bg-red-700 text-white'
                  : 'bg-[#0B1F3A] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Follow-up Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Customer & Company</th>
                <th className="px-4 py-3 font-medium">Date & Time</th>
                <th className="px-4 py-3 font-medium">Description</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Staff</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((f) => {
                const isOverdue = f.status === 'Pending' && f.followUpDate < todayStr;
                return (
                  <tr key={f.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{f.customerName}</div>
                      <div className="text-xs text-slate-500">
                        {f.companyName || '—'} · <span className="font-mono">{f.phoneNumber || '—'}</span>
                      </div>
                    </td>
                    <td className={`px-4 py-3 font-mono text-xs tabular-nums ${isOverdue ? 'text-red-700 font-semibold' : 'text-slate-700'}`}>
                      {f.followUpDate} {f.followUpTime}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 max-w-md">{f.description}</td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-800">{f.status}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">{f.staffName}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {f.status === 'Pending' && (
                          <button
                            type="button"
                            onClick={() => markStatus(f, 'Completed')}
                            title="Mark Completed"
                            className="px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100"
                          >
                            <Check className="w-3.5 h-3.5 inline mr-1" />
                            Done
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(f)}
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50"
                        >
                          Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center">
                    <CalendarClock className="w-6 h-6 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-medium text-slate-700">No follow-ups in this view</p>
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
                {editing ? 'Update Follow-up' : 'Schedule Smart Follow-up'}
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
                  Link Existing Customer (Optional)
                </label>
                <select
                  value={customerId}
                  onChange={(e) => {
                    const found = customers.find((c) => c.id === e.target.value);
                    setCustomerId(e.target.value);
                    if (found) {
                      setCustomerName(found.customerName);
                      setCompanyName(found.companyName || '');
                      setPhoneNumber(found.mobileNumber);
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Follow-up Date *
                  </label>
                  <input
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Follow-up Time *
                  </label>
                  <input
                    type="time"
                    value={followUpTime}
                    onChange={(e) => setFollowUpTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as FollowUpStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {FOLLOWUP_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Assigned Staff
                  </label>
                  <select
                    value={staffId}
                    disabled={currentUser.role !== 'ADMIN'}
                    onChange={(e) => setStaffId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white disabled:bg-slate-50"
                  >
                    {staffList.map((s) => (
                      <option key={s.uid} value={s.uid}>
                        {s.displayName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Follow-up Description *
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Call back with updated quotation and delivery timeline..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  required
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={reminderEnabled}
                  onChange={(e) => setReminderEnabled(e.target.checked)}
                />
                <Bell className="w-3.5 h-3.5 text-blue-700" />
                Enable reminder notification (Android WorkManager / Browser Alert)
              </label>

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
                  {saving ? 'Saving...' : 'Save Follow-up'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
