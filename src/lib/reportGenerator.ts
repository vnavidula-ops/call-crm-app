import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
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

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function getDateRangeLabel(mode: DateFilterMode, start?: string, end?: string): string {
  const today = new Date().toISOString().slice(0, 10);
  if (mode === 'DAILY') return `Daily (${today})`;
  if (mode === 'WEEKLY') return `Last 7 Days (ending ${today})`;
  if (mode === 'MONTHLY') return `Monthly (${today.slice(0, 7)})`;
  if (mode === 'CUSTOM') return `Custom (${start || '...'} to ${end || '...'})`;
  return 'All Time';
}

function applyHeaderAndFooter(
  doc: jsPDF,
  title: string,
  dateRangeLabel: string,
  settings: AppSettings | null
) {
  const pageCount = doc.getNumberOfPages();
  const companyName = settings?.companyName || 'Call CRM';
  const generatedStr = new Date().toLocaleString();

  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    // Navy header band
    doc.setFillColor(11, 31, 58);
    doc.rect(0, 0, doc.internal.pageSize.getWidth(), 24, 'F');

    if (settings?.companyLogoUrl && settings.companyLogoUrl.startsWith('data:image/')) {
      try {
        doc.addImage(settings.companyLogoUrl, 'PNG', 12, 4, 16, 16);
      } catch {
        // Ignore malformed logo data URL
      }
    }

    const titleX = settings?.companyLogoUrl ? 32 : 14;
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text(companyName, titleX, 10);

    doc.setFontSize(9.5);
    doc.setFont('helvetica', 'normal');
    doc.text(`${title}  |  Range: ${dateRangeLabel}`, titleX, 17);

    doc.setFontSize(8);
    doc.text(
      `Generated: ${generatedStr}`,
      doc.internal.pageSize.getWidth() - 14,
      11,
      { align: 'right' }
    );

    // Footer with page number
    const pageH = doc.internal.pageSize.getHeight();
    doc.setDrawColor(226, 232, 240);
    doc.line(14, pageH - 12, doc.internal.pageSize.getWidth() - 14, pageH - 12);
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(8);
    doc.text(`${companyName} — Confidential CRM Report`, 14, pageH - 6);
    doc.text(
      `Page ${i} of ${pageCount}`,
      doc.internal.pageSize.getWidth() - 14,
      pageH - 6,
      { align: 'right' }
    );
  }
}

// REPORT 1: CALL RECORDS REPORT
export function generateCallRecordsPdf(params: {
  calls: CallRecord[];
  dateMode: DateFilterMode;
  customStart?: string;
  customEnd?: string;
  settings: AppSettings | null;
}) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const rangeLabel = getDateRangeLabel(params.dateMode, params.customStart, params.customEnd);

  const incoming = params.calls.filter((c) => c.direction === 'INCOMING').length;
  const outgoing = params.calls.filter((c) => c.direction === 'OUTGOING').length;
  const missed = params.calls.filter((c) => c.direction === 'MISSED' || c.callStatus === 'Missed Call').length;

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `Summary: Total Calls: ${params.calls.length}   |   Incoming: ${incoming}   |   Outgoing: ${outgoing}   |   Missed: ${missed}`,
    14,
    33
  );

  autoTable(doc, {
    startY: 38,
    margin: { top: 30, bottom: 18, left: 14, right: 14 },
    styles: { fontSize: 7.5, cellPadding: 2.2 },
    headStyles: { fillColor: [29, 78, 216], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    head: [[
      'Customer',
      'Company',
      'Phone Number',
      'Direction',
      'Source',
      'SIM Label',
      'Date',
      'Time',
      'Duration',
      'Staff',
      'Call Result',
      'Remarks',
    ]],
    body: params.calls.map((c) => [
      c.customerName,
      c.companyName || '—',
      c.phoneNumber,
      c.direction,
      c.callSource,
      c.simCompanyLabel || c.simSlot || '—',
      c.callDate,
      c.callTime,
      formatDuration(c.durationSeconds),
      c.staffName,
      c.callStatus,
      (c.remarks || '').slice(0, 65),
    ]),
  });

  applyHeaderAndFooter(doc, 'Report 1: Call Records Report', rangeLabel, params.settings);
  doc.save(`CallCRM_Call_Records_${new Date().toISOString().slice(0, 10)}.pdf`);
}

// REPORT 2: BUSINESS AND CLOSED DEALS REPORT
// Strictly separates Positive (not closed), Negative, and Closed Business!
export function generateBusinessDealsPdf(params: {
  deals: BusinessDeal[];
  dateMode: DateFilterMode;
  customStart?: string;
  customEnd?: string;
  settings: AppSettings | null;
}) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const rangeLabel = getDateRangeLabel(params.dateMode, params.customStart, params.customEnd);

  const positiveDeals = params.deals.filter((d) => d.stage === 'Positive');
  const negativeDeals = params.deals.filter((d) => d.stage === 'Negative');
  const closedDeals = params.deals.filter((d) => d.stage === 'Closed Business');
  const closedValue = closedDeals.reduce((sum, d) => sum + (Number(d.businessValue) || 0), 0);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(
    `Positive (Not Closed): ${positiveDeals.length}   |   Negative: ${negativeDeals.length}   |   Closed Business: ${closedDeals.length}   |   Closed Value: $${closedValue.toLocaleString()}`,
    14,
    33
  );

  autoTable(doc, {
    startY: 38,
    margin: { top: 30, bottom: 18, left: 14, right: 14 },
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [29, 78, 216], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    head: [[
      'Customer Name',
      'Company',
      'Contact Number',
      'Business Requirements',
      'Positive?',
      'Negative?',
      'Closed Business?',
      'Business Value',
      'Staff Member',
      'Date',
    ]],
    body: params.deals.map((d) => [
      d.customerName,
      d.companyName || '—',
      d.contactNumber || '—',
      (d.productRequirements || '').slice(0, 70),
      d.stage === 'Positive' ? 'Yes' : 'No',
      d.stage === 'Negative' ? 'Yes' : 'No',
      d.stage === 'Closed Business' ? 'YES (CLOSED)' : 'No',
      d.businessValue ? `${d.currency || 'USD'} ${Number(d.businessValue).toLocaleString()}` : '—',
      d.staffName,
      d.dealDate,
    ]),
  });

  applyHeaderAndFooter(doc, 'Report 2: Business & Closed Deals Report', rangeLabel, params.settings);
  doc.save(`CallCRM_Business_Deals_${new Date().toISOString().slice(0, 10)}.pdf`);
}

// REPORT 3: MANAGEMENT SUMMARY REPORT
export function generateManagementSummaryPdf(params: {
  calls: CallRecord[];
  visits: VisitRecord[];
  deals: BusinessDeal[];
  staffList: StaffMember[];
  dateMode: DateFilterMode;
  customStart?: string;
  customEnd?: string;
  settings: AppSettings | null;
}) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const rangeLabel = getDateRangeLabel(params.dateMode, params.customStart, params.customEnd);

  const totalCalls = params.calls.length;
  const incoming = params.calls.filter((c) => c.direction === 'INCOMING').length;
  const outgoing = params.calls.filter((c) => c.direction === 'OUTGOING').length;
  const missed = params.calls.filter((c) => c.direction === 'MISSED' || c.callStatus === 'Missed Call').length;
  const totalVisits = params.visits.length;

  const positiveCount = params.deals.filter((d) => d.stage === 'Positive').length;
  const negativeCount = params.deals.filter((d) => d.stage === 'Negative').length;
  const closedDeals = params.deals.filter((d) => d.stage === 'Closed Business');
  const closedValue = closedDeals.reduce((sum, d) => sum + (Number(d.businessValue) || 0), 0);

  // Executive KPI Summary Table
  autoTable(doc, {
    startY: 32,
    margin: { top: 30, bottom: 18, left: 14, right: 14 },
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: [11, 31, 58], textColor: 255 },
    head: [['Key Management Metric', 'Count / Value', 'Notes']],
    body: [
      ['Total Calls Logged', String(totalCalls), 'SIM 1, SIM 2, 3CX, and Manual entries'],
      ['Total Incoming Calls', String(incoming), 'Inbound customer inquiries'],
      ['Total Outgoing Calls', String(outgoing), 'Outbound follow-ups & sales'],
      ['Total Missed Calls', String(missed), 'Requires callback'],
      ['Total Field & Office Visits', String(totalVisits), 'Logged visits'],
      ['Positive Customers (Pipeline)', String(positiveCount), 'Separate from Closed Business'],
      ['Negative Customers', String(negativeCount), 'Declined / not interested'],
      ['Closed Business Deals', String(closedDeals.length), `Total Value: $${closedValue.toLocaleString()}`],
    ],
  });

  // Staff Performance Table
  const staffMap = new Map<string, { name: string; calls: number; visits: number; positive: number; closed: number; value: number }>();
  for (const s of params.staffList) {
    staffMap.set(s.uid, { name: s.displayName, calls: 0, visits: 0, positive: 0, closed: 0, value: 0 });
  }
  for (const c of params.calls) {
    const entry = staffMap.get(c.staffId) || { name: c.staffName, calls: 0, visits: 0, positive: 0, closed: 0, value: 0 };
    entry.calls += 1;
    staffMap.set(c.staffId, entry);
  }
  for (const v of params.visits) {
    const entry = staffMap.get(v.staffId) || { name: v.staffName, calls: 0, visits: 0, positive: 0, closed: 0, value: 0 };
    entry.visits += 1;
    staffMap.set(v.staffId, entry);
  }
  for (const d of params.deals) {
    const entry = staffMap.get(d.staffId) || { name: d.staffName, calls: 0, visits: 0, positive: 0, closed: 0, value: 0 };
    if (d.stage === 'Positive') entry.positive += 1;
    if (d.stage === 'Closed Business') {
      entry.closed += 1;
      entry.value += Number(d.businessValue) || 0;
    }
    staffMap.set(d.staffId, entry);
  }

  const afterKpiY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  autoTable(doc, {
    startY: afterKpiY,
    margin: { top: 30, bottom: 18, left: 14, right: 14 },
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [29, 78, 216], textColor: 255 },
    head: [['Staff Member', 'Calls', 'Visits', 'Positive', 'Closed Deals', 'Closed Value']],
    body: Array.from(staffMap.values()).map((r) => [
      r.name,
      String(r.calls),
      String(r.visits),
      String(r.positive),
      String(r.closed),
      `$${r.value.toLocaleString()}`,
    ]),
  });

  // Call Source Statistics
  const sourceCounts: Record<string, number> = { 'SIM 1': 0, 'SIM 2': 0, '3CX': 0, MANUAL: 0 };
  for (const c of params.calls) {
    sourceCounts[c.callSource] = (sourceCounts[c.callSource] || 0) + 1;
  }

  const afterStaffY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  autoTable(doc, {
    startY: afterStaffY,
    margin: { top: 30, bottom: 18, left: 14, right: 14 },
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [30, 41, 59], textColor: 255 },
    head: [['Call Source', 'Label', 'Total Calls']],
    body: [
      ['SIM 1', params.settings?.sim1Label || 'CMG', String(sourceCounts['SIM 1'] || 0)],
      ['SIM 2', params.settings?.sim2Label || 'JE', String(sourceCounts['SIM 2'] || 0)],
      ['3CX', '3CX VoIP / Webhook', String(sourceCounts['3CX'] || 0)],
      ['MANUAL', 'Manual Entry', String(sourceCounts['MANUAL'] || 0)],
    ],
  });

  // Company Performance (top companies by calls & deals)
  const companyMap = new Map<string, { name: string; calls: number; positive: number; closed: number }>();
  for (const c of params.calls) {
    const key = (c.companyName || 'Unassigned').trim() || 'Unassigned';
    const cur = companyMap.get(key) || { name: key, calls: 0, positive: 0, closed: 0 };
    cur.calls += 1;
    companyMap.set(key, cur);
  }
  for (const d of params.deals) {
    const key = (d.companyName || 'Unassigned').trim() || 'Unassigned';
    const cur = companyMap.get(key) || { name: key, calls: 0, positive: 0, closed: 0 };
    if (d.stage === 'Positive') cur.positive += 1;
    if (d.stage === 'Closed Business') cur.closed += 1;
    companyMap.set(key, cur);
  }

  const afterSourceY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  autoTable(doc, {
    startY: afterSourceY,
    margin: { top: 30, bottom: 18, left: 14, right: 14 },
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [29, 78, 216], textColor: 255 },
    head: [['Company', 'Total Calls', 'Positive Deals', 'Closed Deals']],
    body: Array.from(companyMap.values())
      .sort((a, b) => b.calls - a.calls)
      .slice(0, 20)
      .map((r) => [r.name, String(r.calls), String(r.positive), String(r.closed)]),
  });

  applyHeaderAndFooter(doc, 'Report 3: Management Summary Report', rangeLabel, params.settings);
  doc.save(`CallCRM_Management_Summary_${new Date().toISOString().slice(0, 10)}.pdf`);
}

// Excel Export Helpers
export function exportToExcel(filename: string, sheetName: string, rows: Record<string, unknown>[]) {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename);
}

export function exportCustomersExcel(customers: Customer[]) {
  exportToExcel(
    `CallCRM_Customers_${new Date().toISOString().slice(0, 10)}.xlsx`,
    'Customers',
    customers.map((c) => ({
      'Customer ID': c.customerIdCode || c.id,
      'Customer Name': c.customerName,
      'Company Name': c.companyName || '',
      'Contact Person': c.contactPerson || '',
      'Mobile Number': c.mobileNumber,
      'WhatsApp Number': c.whatsappNumber || '',
      Email: c.email || '',
      Address: c.address || '',
      'Business Category': c.businessCategory || '',
      Requirements: c.requirements || '',
      Remarks: c.remarks || '',
      'Assigned Staff': c.assignedStaffName,
      'First Contact Date': c.firstContactDate || '',
      'Last Contact Date': c.lastContactDate || '',
      Status: c.customerStatus,
    }))
  );
}

export function exportCallsExcel(calls: CallRecord[]) {
  exportToExcel(
    `CallCRM_Calls_${new Date().toISOString().slice(0, 10)}.xlsx`,
    'Calls',
    calls.map((c) => ({
      Customer: c.customerName,
      Company: c.companyName || '',
      'Phone Number': c.phoneNumber,
      Direction: c.direction,
      'Call Source': c.callSource,
      'SIM Label': c.simCompanyLabel || c.simSlot || '',
      Date: c.callDate,
      Time: c.callTime,
      'Duration (sec)': c.durationSeconds,
      'Staff Member': c.staffName,
      Requirements: c.requirements || '',
      Remarks: c.remarks || '',
      'Call Result': c.callStatus,
      'Follow-up Date': c.followUpDate || '',
    }))
  );
}

export function exportVisitsExcel(visits: VisitRecord[]) {
  exportToExcel(
    `CallCRM_Visits_${new Date().toISOString().slice(0, 10)}.xlsx`,
    'Visits',
    visits.map((v) => ({
      'Customer Name': v.customerName,
      Company: v.companyName || '',
      'Contact Person': v.contactPerson || '',
      'Visit Date': v.visitDate,
      'Visit Time': v.visitTime,
      Location: v.location,
      'Staff Member': v.staffName,
      'Business Requirement': v.businessRequirement || '',
      'Discussion Details': v.discussionDetails || '',
      'Visit Result': v.visitResult,
      'Next Follow-up': v.nextFollowUpDate || '',
      Remarks: v.remarks || '',
    }))
  );
}

export function exportFollowUpsExcel(followups: FollowUp[]) {
  exportToExcel(
    `CallCRM_FollowUps_${new Date().toISOString().slice(0, 10)}.xlsx`,
    'FollowUps',
    followups.map((f) => ({
      'Customer Name': f.customerName,
      Company: f.companyName || '',
      'Phone Number': f.phoneNumber || '',
      Date: f.followUpDate,
      Time: f.followUpTime,
      'Staff Member': f.staffName,
      Description: f.description,
      Status: f.status,
      Reminder: f.reminderEnabled ? 'Enabled' : 'Off',
    }))
  );
}

export function exportDealsExcel(deals: BusinessDeal[]) {
  exportToExcel(
    `CallCRM_BusinessDeals_${new Date().toISOString().slice(0, 10)}.xlsx`,
    'BusinessDeals',
    deals.map((d) => ({
      'Customer Name': d.customerName,
      Company: d.companyName || '',
      'Contact Number': d.contactNumber || '',
      'Product Requirements': d.productRequirements,
      Stage: d.stage,
      'Business Value': d.businessValue,
      Currency: d.currency || 'USD',
      'Staff Member': d.staffName,
      Date: d.dealDate,
      Notes: d.notes || '',
    }))
  );
}
