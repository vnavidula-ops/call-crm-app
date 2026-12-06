import React, { useEffect, useMemo, useState } from 'react';
import { PhoneCall, Plus, Search, Edit2, RefreshCw, MessageSquare } from 'lucide-react';
import {
  AppSettings,
  CallPreviewDraft,
  CallRecord,
  CallSource,
  StaffMember,
  ThreeCxQueuedCall,
} from '../types/crm';
import { formatDuration } from '../lib/reportGenerator';

interface CallsViewProps {
  calls: CallRecord[];
  currentUser: StaffMember;
  settings: AppSettings | null;
  onOpenCallPreview: (draft: CallPreviewDraft, existingCall?: CallRecord) => void;
  onOpenWhatsApp: (phone: string, name: string, company?: string, req?: string) => void;
}

export const CallsView: React.FC<CallsViewProps> = ({
  calls,
  currentUser,
  settings,
  onOpenCallPreview,
  onOpenWhatsApp,
}) => {
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | CallSource>('ALL');
  const [threeCxQueue, setThreeCxQueue] = useState<ThreeCxQueuedCall[]>([]);
  const [loadingQueue, setLoadingQueue] = useState(false);

  const loadThreeCxQueue = async () => {
    setLoadingQueue(true);
    try {
      const res = await fetch('/api/3cx/queue');
      if (res.ok) {
        const data = await res.json();
        setThreeCxQueue(data.items || []);
      }
    } catch {
      // Non-fatal if offline
    } finally {
      setLoadingQueue(false);
    }
  };

  useEffect(() => {
    loadThreeCxQueue();
  }, []);

  // Deduplicate 3CX queued events against already-saved Firestore calls
  const unreviewedThreeCx = useMemo(() => {
    const savedKeys = new Set(calls.map((c) => c.dedupeKey).filter(Boolean));
    return threeCxQueue.filter((q) => !savedKeys.has(q.dedupeKey));
  }, [threeCxQueue, calls]);

  const filteredCalls = useMemo(() => {
    const q = search.trim().toLowerCase();
    return calls.filter((c) => {
      if (sourceFilter !== 'ALL' && c.callSource !== sourceFilter) return false;
      if (!q) return true;
      return (
        c.customerName.toLowerCase().includes(q) ||
        (c.companyName || '').toLowerCase().includes(q) ||
        c.phoneNumber.toLowerCase().includes(q) ||
        c.staffName.toLowerCase().includes(q)
      );
    });
  }, [calls, search, sourceFilter]);

  const handleReviewThreeCx = (item: ThreeCxQueuedCall) => {
    onOpenCallPreview({
      dedupeKey: item.dedupeKey,
      phoneNumber: item.phoneNumber,
      customerName: item.callerDisplayName || '',
      companyName: '',
      contactPerson: '',
      businessType: '',
      requirements: '',
      remarks: item.extension ? `3CX Ext ${item.extension}` : '',
      callStatus: item.callStatus,
      followUpDate: '',
      staffId: currentUser.uid,
      staffName: currentUser.displayName,
      callSource: '3CX',
      direction: item.direction,
      callDate: item.callDate,
      callTime: item.callTime,
      durationSeconds: item.durationSeconds,
    });
  };

  const handleLogManualCall = () => {
    const now = new Date();
    onOpenCallPreview({
      phoneNumber: '',
      customerName: '',
      companyName: '',
      contactPerson: '',
      businessType: '',
      requirements: '',
      remarks: '',
      callStatus: 'Follow-up Required',
      followUpDate: '',
      staffId: currentUser.uid,
      staffName: currentUser.displayName,
      callSource: 'SIM 1',
      direction: 'INCOMING',
      callDate: now.toISOString().slice(0, 10),
      callTime: now.toTimeString().slice(0, 5),
      durationSeconds: 0,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Call History & 3CX Queue</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            SIM 1 ({settings?.sim1Label || 'CMG'}) · SIM 2 ({settings?.sim2Label || 'JE'}) · 3CX Webhook & Manual Logs
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={loadThreeCxQueue}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingQueue ? 'animate-spin' : ''}`} />
            Sync 3CX Queue
          </button>
          <button
            type="button"
            onClick={handleLogManualCall}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Log Call
          </button>
        </div>
      </div>

      {/* Pending 3CX Webhook Events awaiting Staff Review (never auto-saved incomplete) */}
      {unreviewedThreeCx.length > 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-blue-950">
              Pending 3CX Calls Awaiting Review ({unreviewedThreeCx.length})
            </h3>
            <span className="text-xs text-blue-800">
              Review & confirm before saving to prevent incomplete records
            </span>
          </div>
          <div className="divide-y divide-blue-200/70 bg-white rounded-lg border border-blue-200">
            {unreviewedThreeCx.map((item) => (
              <div key={item.dedupeKey} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs">
                  <span className="font-mono font-semibold text-slate-900">{item.phoneNumber}</span>
                  <span className="mx-2 text-slate-300">·</span>
                  <span className="text-slate-700">{item.direction}</span>
                  <span className="mx-2 text-slate-300">·</span>
                  <span className="font-mono text-slate-600">
                    {item.callDate} {item.callTime}
                  </span>
                  <span className="mx-2 text-slate-300">·</span>
                  <span className="font-mono text-slate-600">{formatDuration(item.durationSeconds)}</span>
                  {item.extension && (
                    <>
                      <span className="mx-2 text-slate-300">·</span>
                      <span className="text-slate-600">Ext {item.extension}</span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleReviewThreeCx(item)}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-md"
                >
                  Review & Save
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search & Source Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by customer, company, phone, or staff..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
          {(['ALL', 'SIM 1', 'SIM 2', '3CX', 'MANUAL'] as const).map((src) => (
            <button
              key={src}
              type="button"
              onClick={() => setSourceFilter(src)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                sourceFilter === src
                  ? 'bg-[#0B1F3A] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {src === 'ALL' ? 'All Calls' : src}
            </button>
          ))}
        </div>
      </div>

      {/* Call Records Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Customer & Company</th>
                <th className="px-4 py-3 font-medium">Phone</th>
                <th className="px-4 py-3 font-medium">Source / SIM</th>
                <th className="px-4 py-3 font-medium">Direction</th>
                <th className="px-4 py-3 font-medium">Date & Time</th>
                <th className="px-4 py-3 font-medium text-right">Duration</th>
                <th className="px-4 py-3 font-medium">Result</th>
                <th className="px-4 py-3 font-medium">Staff</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCalls.map((call) => (
                <tr key={call.id} className="hover:bg-slate-50/80">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{call.customerName}</div>
                    <div className="text-xs text-slate-500">{call.companyName || 'No company'}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums">
                    {call.phoneNumber}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    {call.callSource}
                    {call.simCompanyLabel ? ` · ${call.simCompanyLabel}` : ''}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">{call.direction}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums">
                    {call.callDate} {call.callTime}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums">
                    {formatDuration(call.durationSeconds)}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-800">
                    {call.callStatus}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{call.staffName}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenWhatsApp(
                            call.phoneNumber,
                            call.customerName,
                            call.companyName,
                            call.requirements
                          )
                        }
                        title="Send WhatsApp"
                        className="p-1.5 rounded-md text-emerald-700 hover:bg-emerald-50"
                      >
                        <MessageSquare className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCallPreview(
                            {
                              id: call.id,
                              dedupeKey: call.dedupeKey,
                              customerId: call.customerId,
                              phoneNumber: call.phoneNumber,
                              customerName: call.customerName,
                              companyName: call.companyName || '',
                              contactPerson: call.contactPerson || '',
                              businessType: call.businessType || '',
                              requirements: call.requirements || '',
                              remarks: call.remarks || '',
                              callStatus: call.callStatus,
                              followUpDate: call.followUpDate || '',
                              staffId: call.staffId,
                              staffName: call.staffName,
                              callSource: call.callSource,
                              direction: call.direction,
                              callDate: call.callDate,
                              callTime: call.callTime,
                              durationSeconds: call.durationSeconds,
                            },
                            call
                          )
                        }
                        title="Edit Call Record"
                        className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredCalls.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-10 text-center">
                    <PhoneCall className="w-6 h-6 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm font-medium text-slate-700">No call records match</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Log a call or adjust your source/search filter.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
