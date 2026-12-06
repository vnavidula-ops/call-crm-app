import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  AppSettings,
  BusinessDeal,
  CallRecord,
  Customer,
  DateFilterMode,
  FollowUp,
  StaffMember,
  VisitRecord,
} from '../types/crm';
import { isWithinDateFilter } from '../lib/crmService';

interface DashboardViewProps {
  currentUser: StaffMember;
  customers: Customer[];
  calls: CallRecord[];
  visits: VisitRecord[];
  followups: FollowUp[];
  deals: BusinessDeal[];
  staffList: StaffMember[];
  settings: AppSettings | null;
  onQuickAddCall: () => void;
  onQuickAddCustomer: () => void;
}

const CHART_COLORS = ['#1D4ED8', '#0B1F3A', '#0D9488', '#64748B'];

export const DashboardView: React.FC<DashboardViewProps> = ({
  currentUser,
  customers,
  calls,
  visits,
  followups,
  deals,
  staffList,
  settings,
  onQuickAddCall,
  onQuickAddCustomer,
}) => {
  const [dateMode, setDateMode] = useState<DateFilterMode>('MONTHLY');
  const todayStr = new Date().toISOString().slice(0, 10);

  const filteredCalls = useMemo(
    () => calls.filter((c) => isWithinDateFilter(c.callDate, dateMode)),
    [calls, dateMode]
  );

  const filteredVisits = useMemo(
    () => visits.filter((v) => isWithinDateFilter(v.visitDate, dateMode)),
    [visits, dateMode]
  );

  const filteredDeals = useMemo(
    () => deals.filter((d) => isWithinDateFilter(d.dealDate, dateMode)),
    [deals, dateMode]
  );

  const metrics = useMemo(() => {
    const incoming = filteredCalls.filter((c) => c.direction === 'INCOMING').length;
    const outgoing = filteredCalls.filter((c) => c.direction === 'OUTGOING').length;
    const missed = filteredCalls.filter(
      (c) => c.direction === 'MISSED' || c.callStatus === 'Missed Call'
    ).length;

    const todaysFollowups = followups.filter(
      (f) => f.status === 'Pending' && f.followUpDate === todayStr
    ).length;
    const overdueFollowups = followups.filter(
      (f) => f.status === 'Pending' && f.followUpDate < todayStr
    ).length;

    // Strictly separate Positive (pipeline) vs Negative vs Closed Business
    const positiveDeals = filteredDeals.filter((d) => d.stage === 'Positive').length;
    const negativeDeals = filteredDeals.filter((d) => d.stage === 'Negative').length;
    const closedDeals = filteredDeals.filter((d) => d.stage === 'Closed Business');
    const closedValue = closedDeals.reduce((sum, d) => sum + (Number(d.businessValue) || 0), 0);

    return {
      totalCustomers: customers.length,
      totalCalls: filteredCalls.length,
      incoming,
      outgoing,
      missed,
      totalVisits: filteredVisits.length,
      todaysFollowups,
      overdueFollowups,
      positiveDeals,
      negativeDeals,
      closedDealsCount: closedDeals.length,
      closedValue,
    };
  }, [customers.length, filteredCalls, filteredVisits.length, filteredDeals, followups, todayStr]);

  const sourceChartData = useMemo(() => {
    const sim1 = settings?.sim1Label || 'CMG';
    const sim2 = settings?.sim2Label || 'JE';
    const counts = {
      [`SIM 1 (${sim1})`]: 0,
      [`SIM 2 (${sim2})`]: 0,
      '3CX': 0,
      Manual: 0,
    };
    for (const c of filteredCalls) {
      if (c.callSource === 'SIM 1') counts[`SIM 1 (${sim1})`] += 1;
      else if (c.callSource === 'SIM 2') counts[`SIM 2 (${sim2})`] += 1;
      else if (c.callSource === '3CX') counts['3CX'] += 1;
      else counts['Manual'] += 1;
    }
    return Object.entries(counts).map(([name, count]) => ({ name, count }));
  }, [filteredCalls, settings]);

  const businessOutcomeData = useMemo(
    () => [
      { stage: 'Positive (Open)', count: metrics.positiveDeals },
      { stage: 'Negative', count: metrics.negativeDeals },
      { stage: 'Closed Business', count: metrics.closedDealsCount },
    ],
    [metrics]
  );

  const staffPerformanceRows = useMemo(() => {
    const map = new Map<
      string,
      { uid: string; name: string; calls: number; visits: number; positive: number; closed: number; value: number }
    >();
    for (const s of staffList) {
      map.set(s.uid, { uid: s.uid, name: s.displayName, calls: 0, visits: 0, positive: 0, closed: 0, value: 0 });
    }
    for (const c of filteredCalls) {
      const cur = map.get(c.staffId) || { uid: c.staffId, name: c.staffName, calls: 0, visits: 0, positive: 0, closed: 0, value: 0 };
      cur.calls += 1;
      map.set(c.staffId, cur);
    }
    for (const v of filteredVisits) {
      const cur = map.get(v.staffId) || { uid: v.staffId, name: v.staffName, calls: 0, visits: 0, positive: 0, closed: 0, value: 0 };
      cur.visits += 1;
      map.set(v.staffId, cur);
    }
    for (const d of filteredDeals) {
      const cur = map.get(d.staffId) || { uid: d.staffId, name: d.staffName, calls: 0, visits: 0, positive: 0, closed: 0, value: 0 };
      if (d.stage === 'Positive') cur.positive += 1;
      if (d.stage === 'Closed Business') {
        cur.closed += 1;
        cur.value += Number(d.businessValue) || 0;
      }
      map.set(d.staffId, cur);
    }
    return Array.from(map.values());
  }, [staffList, filteredCalls, filteredVisits, filteredDeals]);

  const simStats = useMemo(() => {
    const sim1 = filteredCalls.filter((c) => c.callSource === 'SIM 1').length;
    const sim2 = filteredCalls.filter((c) => c.callSource === 'SIM 2').length;
    const cx = filteredCalls.filter((c) => c.callSource === '3CX').length;
    return { sim1, sim2, cx };
  }, [filteredCalls]);

  return (
    <div className="space-y-6">
      {/* Period Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {currentUser.role === 'ADMIN' ? 'Executive Operations Overview' : 'My Performance Overview'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {currentUser.role === 'ADMIN'
              ? 'All 4 staff members · Live Firebase Firestore metrics'
              : `Scoped to ${currentUser.displayName} · Live Firebase Firestore metrics`}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg">
          {(['DAILY', 'WEEKLY', 'MONTHLY', 'ALL_TIME'] as DateFilterMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setDateMode(mode)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                dateMode === mode
                  ? 'bg-[#0B1F3A] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {mode === 'DAILY'
                ? 'Daily'
                : mode === 'WEEKLY'
                ? 'Weekly'
                : mode === 'MONTHLY'
                ? 'Monthly'
                : 'All Time'}
            </button>
          ))}
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Customers</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {metrics.totalCustomers}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Calls</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {metrics.totalCalls}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums mt-1">
            In {metrics.incoming} · Out {metrics.outgoing} · Miss {metrics.missed}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Visits</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {metrics.totalVisits}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Follow-ups</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {metrics.todaysFollowups}
          </p>
          <p className="text-[11px] text-red-700 tabular-nums mt-1">
            Overdue: {metrics.overdueFollowups}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Positive Pipeline</p>
          <p className="text-2xl font-bold text-blue-700 tabular-nums mt-1">
            {metrics.positiveDeals}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums mt-1">
            Negative: {metrics.negativeDeals}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Closed Business</p>
          <p className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">
            {metrics.closedDealsCount}
          </p>
          <p className="text-[11px] text-slate-600 font-mono tabular-nums mt-1">
            ${metrics.closedValue.toLocaleString()}
          </p>
        </div>
      </div>

      {/* SIM & Call Source Breakdown Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">SIM 1 ({settings?.sim1Label || 'CMG'})</p>
            <p className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">{simStats.sim1} calls</p>
          </div>
          <span className="text-xs font-mono text-slate-400">SIM_1</span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">SIM 2 ({settings?.sim2Label || 'JE'})</p>
            <p className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">{simStats.sim2} calls</p>
          </div>
          <span className="text-xs font-mono text-slate-400">SIM_2</span>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500">3CX VoIP Integration</p>
            <p className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">{simStats.cx} calls</p>
          </div>
          <span className="text-xs font-mono text-slate-400">3CX</span>
        </div>
      </div>

      {/* Empty State Prompt when no records yet */}
      {calls.length === 0 && customers.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Ready to capture CRM activity</h3>
            <p className="text-xs text-slate-500 mt-1">
              Log your first incoming call or add a customer record to populate analytics and reports.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onQuickAddCustomer}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Add First Customer
            </button>
            <button
              type="button"
              onClick={onQuickAddCall}
              className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
            >
              Log First Call
            </button>
          </div>
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-1">
            Business Outcomes (Positive vs Negative vs Closed)
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Positive opportunities remain strictly separated from Closed Business
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={businessOutcomeData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="stage" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="count" fill="#1D4ED8" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-1">
            Call Volume by Source & SIM
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Distribution across SIM 1, SIM 2, 3CX, and Manual entries
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={sourceChartData}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={84}
                  label={({ name, value }) => `${name}: ${value}`}
                >
                  {sourceChartData.map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Staff Performance Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Staff Performance Summary</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-5 py-3 font-medium">Staff Member</th>
                <th className="px-5 py-3 font-medium text-right">Calls</th>
                <th className="px-5 py-3 font-medium text-right">Visits</th>
                <th className="px-5 py-3 font-medium text-right">Positive</th>
                <th className="px-5 py-3 font-medium text-right">Closed Deals</th>
                <th className="px-5 py-3 font-medium text-right">Closed Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {staffPerformanceRows.map((row) => (
                <tr key={row.uid} className="hover:bg-slate-50/80">
                  <td className="px-5 py-3 font-medium text-slate-900">{row.name}</td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-700">{row.calls}</td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-700">{row.visits}</td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-blue-700">{row.positive}</td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-emerald-700">{row.closed}</td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-900">
                    ${row.value.toLocaleString()}
                  </td>
                </tr>
              ))}
              {staffPerformanceRows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-6 text-center text-xs text-slate-500">
                    No staff activity recorded in this period.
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
