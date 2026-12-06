import React, { useMemo, useState } from 'react';
import { FileText, Download, Table2 } from 'lucide-react';
import {
  AppSettings,
  BusinessDeal,
  CallRecord,
  DateFilterMode,
  StaffMember,
  VisitRecord,
} from '../types/crm';
import { isWithinDateFilter } from '../lib/crmService';
import {
  exportCallsExcel,
  exportDealsExcel,
  generateBusinessDealsPdf,
  generateCallRecordsPdf,
  generateManagementSummaryPdf,
} from '../lib/reportGenerator';

interface ReportsViewProps {
  calls: CallRecord[];
  visits: VisitRecord[];
  deals: BusinessDeal[];
  staffList: StaffMember[];
  settings: AppSettings | null;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  calls,
  visits,
  deals,
  staffList,
  settings,
}) => {
  const [dateMode, setDateMode] = useState<DateFilterMode>('MONTHLY');
  const [customStart, setCustomStart] = useState(
    new Date(new Date().setDate(1)).toISOString().slice(0, 10)
  );
  const [customEnd, setCustomEnd] = useState(new Date().toISOString().slice(0, 10));

  const filteredCalls = useMemo(
    () => calls.filter((c) => isWithinDateFilter(c.callDate, dateMode, customStart, customEnd)),
    [calls, dateMode, customStart, customEnd]
  );

  const filteredVisits = useMemo(
    () => visits.filter((v) => isWithinDateFilter(v.visitDate, dateMode, customStart, customEnd)),
    [visits, dateMode, customStart, customEnd]
  );

  const filteredDeals = useMemo(
    () => deals.filter((d) => isWithinDateFilter(d.dealDate, dateMode, customStart, customEnd)),
    [deals, dateMode, customStart, customEnd]
  );

  const dealCounts = useMemo(
    () => ({
      positive: filteredDeals.filter((d) => d.stage === 'Positive').length,
      negative: filteredDeals.filter((d) => d.stage === 'Negative').length,
      closed: filteredDeals.filter((d) => d.stage === 'Closed Business').length,
    }),
    [filteredDeals]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Advanced Reporting System</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Generate three independent management PDF reports and Excel exports from live Firebase data
          </p>
        </div>
      </div>

      {/* Report Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Report Date Range Filter</h3>
            <p className="text-xs text-slate-500">Applies independently to all three reports below</p>
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['DAILY', 'Daily'],
                ['WEEKLY', 'Weekly'],
                ['MONTHLY', 'Monthly'],
                ['CUSTOM', 'Custom Range'],
                ['ALL_TIME', 'All Time'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setDateMode(mode)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                  dateMode === mode
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {dateMode === 'CUSTOM' && (
          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Start Date</label>
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">End Date</label>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>
        )}
      </div>

      {/* Three Independent PDF Reports */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Report 1 */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 text-[#0B1F3A] mb-3">
              <FileText className="w-5 h-5 text-[#1D4ED8]" />
              <h3 className="text-base font-bold text-slate-900">Report 1: Call Records</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed mb-4">
              Detailed log with Customer, Company, Phone, Direction, Call Source, SIM Label, Date, Time, Duration, Staff, Call Result, and Remarks.
            </p>
            <div className="border-t border-slate-100 pt-3 text-xs text-slate-700 space-y-1 font-mono tabular-nums">
              <div>Matching Calls: {filteredCalls.length}</div>
              <div>
                In: {filteredCalls.filter((c) => c.direction === 'INCOMING').length} · Out:{' '}
                {filteredCalls.filter((c) => c.direction === 'OUTGOING').length} · Missed:{' '}
                {filteredCalls.filter((c) => c.direction === 'MISSED').length}
              </div>
            </div>
          </div>
          <div className="mt-6 flex flex-col gap-2">
            <button
              type="button"
              onClick={() =>
                generateCallRecordsPdf({
                  calls: filteredCalls,
                  dateMode,
                  customStart,
                  customEnd,
                  settings,
                })
              }
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
            >
              <Download className="w-4 h-4" />
              Download Call Records PDF
            </button>
            <button
              type="button"
              onClick={() => exportCallsExcel(filteredCalls)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              <Table2 className="w-4 h-4" />
              Export Calls Excel (.xlsx)
            </button>
          </div>
        </div>

        {/* Report 2 */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 text-[#0B1F3A] mb-3">
              <FileText className="w-5 h-5 text-[#1D4ED8]" />
              <h3 className="text-base font-bold text-slate-900">Report 2: Business & Deals</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed mb-4">
              Tracks Business Requirements, Positive Customers, Negative Customers, Closed Business, Business Value, and Staff. Positive-but-Not-Closed is never classified as Closed Business.
            </p>
            <div className="border-t border-slate-100 pt-3 text-xs text-slate-700 space-y-1 font-mono tabular-nums">
              <div>Positive (Not Closed): {dealCounts.positive}</div>
              <div>Negative: {dealCounts.negative} · Closed: {dealCounts.closed}</div>
            </div>
          </div>
          <div className="mt-6 flex flex-col gap-2">
            <button
              type="button"
              onClick={() =>
                generateBusinessDealsPdf({
                  deals: filteredDeals,
                  dateMode,
                  customStart,
                  customEnd,
                  settings,
                })
              }
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
            >
              <Download className="w-4 h-4" />
              Download Business & Deals PDF
            </button>
            <button
              type="button"
              onClick={() => exportDealsExcel(filteredDeals)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              <Table2 className="w-4 h-4" />
              Export Deals Excel (.xlsx)
            </button>
          </div>
        </div>

        {/* Report 3 */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5 text-[#0B1F3A] mb-3">
              <FileText className="w-5 h-5 text-[#1D4ED8]" />
              <h3 className="text-base font-bold text-slate-900">Report 3: Management Summary</h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed mb-4">
              Executive overview of Total/Incoming/Outgoing/Missed calls, Total Visits, Positive vs Negative vs Closed Business, Staff Performance, Company Performance, and Call Source Statistics.
            </p>
            <div className="border-t border-slate-100 pt-3 text-xs text-slate-700 space-y-1 font-mono tabular-nums">
              <div>Calls: {filteredCalls.length} · Visits: {filteredVisits.length}</div>
              <div>Staff Active: {staffList.length}</div>
            </div>
          </div>
          <div className="mt-6 flex flex-col gap-2">
            <button
              type="button"
              onClick={() =>
                generateManagementSummaryPdf({
                  calls: filteredCalls,
                  visits: filteredVisits,
                  deals: filteredDeals,
                  staffList,
                  dateMode,
                  customStart,
                  customEnd,
                  settings,
                })
              }
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-lg"
            >
              <Download className="w-4 h-4" />
              Download Management Summary PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
