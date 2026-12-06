import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Search,
  Plus,
  Edit2,
  Trash2,
  MessageSquare,
  Upload,
  Download,
  History,
  X,
  ScanText,
} from 'lucide-react';
import {
  CallRecord,
  Company,
  Customer,
  CustomerStatus,
  FollowUp,
  StaffMember,
  VisitRecord,
} from '../types/crm';
import { normalizePhone } from '../lib/crmService';
import { exportCustomersExcel } from '../lib/reportGenerator';

interface CustomersViewProps {
  customers: Customer[];
  companies: Company[];
  calls: CallRecord[];
  visits: VisitRecord[];
  followups: FollowUp[];
  staffList: StaffMember[];
  currentUser: StaffMember;
  onSaveCustomer: (
    data: Partial<Customer> & { customerName: string; mobileNumber: string },
    existing?: Customer
  ) => Promise<void>;
  onDeleteCustomer: (customer: Customer) => Promise<void>;
  onOpenWhatsApp: (customer: Customer) => void;
  onOpenScanner: () => void;
}

interface ImportPreviewRow {
  rowIndex: number;
  customerName: string;
  companyName: string;
  mobileNumber: string;
  email: string;
  businessCategory: string;
  requirements: string;
  isDuplicate: boolean;
  overwriteApproved: boolean;
  error?: string;
}

const CUSTOMER_STATUSES: CustomerStatus[] = [
  'Lead',
  'Active',
  'Positive',
  'Negative',
  'Closed Business',
  'Inactive',
];

export const CustomersView: React.FC<CustomersViewProps> = ({
  customers,
  companies,
  calls,
  visits,
  followups,
  staffList,
  currentUser,
  onSaveCustomer,
  onDeleteCustomer,
  onOpenWhatsApp,
  onOpenScanner,
}) => {
  const [search, setSearch] = useState('');
  const [companyFilter, setCompanyFilter] = useState('ALL');
  const [staffFilter, setStaffFilter] = useState('ALL');
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [historyCustomer, setHistoryCustomer] = useState<Customer | null>(null);

  // Import preview state
  const [importRows, setImportRows] = useState<ImportPreviewRow[] | null>(null);
  const [importing, setImporting] = useState(false);

  // Form fields
  const [customerName, setCustomerName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [businessCategory, setBusinessCategory] = useState('');
  const [requirements, setRequirements] = useState('');
  const [remarks, setRemarks] = useState('');
  const [customerStatus, setCustomerStatus] = useState<CustomerStatus>('Lead');
  const [assignedStaffId, setAssignedStaffId] = useState(currentUser.uid);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const openAddForm = () => {
    setEditingCustomer(null);
    setCustomerName('');
    setCompanyName('');
    setContactPerson('');
    setMobileNumber('');
    setWhatsappNumber('');
    setEmail('');
    setAddress('');
    setBusinessCategory('');
    setRequirements('');
    setRemarks('');
    setCustomerStatus('Lead');
    setAssignedStaffId(currentUser.uid);
    setFormError(null);
    setShowForm(true);
  };

  const openEditForm = (c: Customer) => {
    setEditingCustomer(c);
    setCustomerName(c.customerName);
    setCompanyName(c.companyName || '');
    setContactPerson(c.contactPerson || '');
    setMobileNumber(c.mobileNumber);
    setWhatsappNumber(c.whatsappNumber || c.mobileNumber);
    setEmail(c.email || '');
    setAddress(c.address || '');
    setBusinessCategory(c.businessCategory || '');
    setRequirements(c.requirements || '');
    setRemarks(c.remarks || '');
    setCustomerStatus(c.customerStatus);
    setAssignedStaffId(c.assignedStaffId);
    setFormError(null);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !mobileNumber.trim()) {
      setFormError('Customer Name and Mobile Number are required.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const assigned = staffList.find((s) => s.uid === assignedStaffId) || currentUser;
      await onSaveCustomer(
        {
          customerName: customerName.trim(),
          companyName: companyName.trim(),
          contactPerson: contactPerson.trim(),
          mobileNumber: mobileNumber.trim(),
          whatsappNumber: whatsappNumber.trim() || mobileNumber.trim(),
          email: email.trim(),
          address: address.trim(),
          businessCategory: businessCategory.trim(),
          requirements: requirements.trim(),
          remarks: remarks.trim(),
          customerStatus,
          assignedStaffId: assigned.uid,
          assignedStaffName: assigned.displayName,
        },
        editingCustomer || undefined
      );
      setShowForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save customer.');
    } finally {
      setSaving(false);
    }
  };

  const uniqueCompanies = useMemo(() => {
    const set = new Set<string>();
    companies.forEach((c) => c.name && set.add(c.name));
    customers.forEach((c) => c.companyName && set.add(c.companyName));
    return Array.from(set).sort();
  }, [companies, customers]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (companyFilter !== 'ALL' && (c.companyName || '') !== companyFilter) return false;
      if (staffFilter !== 'ALL' && c.assignedStaffId !== staffFilter) return false;
      if (!q) return true;
      return (
        c.customerName.toLowerCase().includes(q) ||
        (c.companyName || '').toLowerCase().includes(q) ||
        c.mobileNumber.toLowerCase().includes(q) ||
        (c.whatsappNumber || '').toLowerCase().includes(q)
      );
    });
  }, [customers, search, companyFilter, staffFilter]);

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const data = new Uint8Array(evt.target?.result as ArrayBuffer);
      const wb = XLSX.read(data, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);
      const existingPhones = new Set(customers.map((c) => normalizePhone(c.mobileNumber)));

      const parsed: ImportPreviewRow[] = rows.map((r, idx) => {
        const name = String(r['Customer Name'] || r['customerName'] || r['Name'] || '').trim();
        const company = String(r['Company Name'] || r['companyName'] || r['Company'] || '').trim();
        const phone = String(r['Mobile Number'] || r['Phone'] || r['mobileNumber'] || '').trim();
        const mail = String(r['Email'] || r['email'] || '').trim();
        const cat = String(r['Business Category'] || r['Category'] || '').trim();
        const req = String(r['Requirements'] || r['requirements'] || '').trim();
        const norm = normalizePhone(phone);
        const isDuplicate = Boolean(norm && existingPhones.has(norm));
        const error = !name
          ? 'Missing Customer Name'
          : !norm || norm.length < 3
          ? 'Invalid Phone Number'
          : undefined;

        return {
          rowIndex: idx + 1,
          customerName: name,
          companyName: company,
          mobileNumber: phone,
          email: mail,
          businessCategory: cat,
          requirements: req,
          isDuplicate,
          overwriteApproved: false,
          error,
        };
      });
      setImportRows(parsed);
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const commitImport = async () => {
    if (!importRows) return;
    setImporting(true);
    try {
      for (const row of importRows) {
        if (row.error) continue;
        const norm = normalizePhone(row.mobileNumber);
        const existingMatch = customers.find((c) => normalizePhone(c.mobileNumber) === norm);
        if (existingMatch && !row.overwriteApproved) {
          continue; // Never overwrite without explicit admin approval
        }
        await onSaveCustomer(
          {
            customerName: row.customerName,
            companyName: row.companyName,
            mobileNumber: row.mobileNumber,
            email: row.email,
            businessCategory: row.businessCategory,
            requirements: row.requirements,
            customerStatus: existingMatch?.customerStatus || 'Lead',
            assignedStaffId: existingMatch?.assignedStaffId || currentUser.uid,
            assignedStaffName: existingMatch?.assignedStaffName || currentUser.displayName,
          },
          existingMatch
        );
      }
      setImportRows(null);
    } finally {
      setImporting(false);
    }
  };

  const customerHistory = useMemo(() => {
    if (!historyCustomer) return { calls: [], visits: [], followups: [] };
    const normPhone = normalizePhone(historyCustomer.mobileNumber);
    return {
      calls: calls.filter(
        (c) => c.customerId === historyCustomer.id || normalizePhone(c.phoneNumber) === normPhone
      ),
      visits: visits.filter(
        (v) => v.customerId === historyCustomer.id || v.customerName === historyCustomer.customerName
      ),
      followups: followups.filter(
        (f) => f.customerId === historyCustomer.id || normalizePhone(f.phoneNumber || '') === normPhone
      ),
    };
  }, [historyCustomer, calls, visits, followups]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Customers & Companies</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Dynamic company assignment · Complete call, visit, and follow-up history
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {(currentUser.role === 'ADMIN' || currentUser.canExport) && (
            <button
              type="button"
              onClick={() => exportCustomersExcel(filteredCustomers)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              Export Excel
            </button>
          )}
          {currentUser.role === 'ADMIN' && (
            <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Import Excel / CSV
              <input type="file" accept=".xlsx,.xls,.csv" onChange={handleImportFile} className="hidden" />
            </label>
          )}
          <button
            type="button"
            onClick={onOpenScanner}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            <ScanText className="w-3.5 h-3.5" />
            Scan Card
          </button>
          <button
            type="button"
            onClick={openAddForm}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Add Customer
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by customer name or phone..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
          />
        </div>
        <select
          value={companyFilter}
          onChange={(e) => setCompanyFilter(e.target.value)}
          className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
        >
          <option value="ALL">All Companies</option>
          {uniqueCompanies.map((cmp) => (
            <option key={cmp} value={cmp}>
              {cmp}
            </option>
          ))}
        </select>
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

      {/* Customer Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Customer</th>
                <th className="px-4 py-3 font-medium">Company</th>
                <th className="px-4 py-3 font-medium">Mobile / WhatsApp</th>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Assigned Staff</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCustomers.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/80">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{c.customerName}</div>
                    <div className="text-xs text-slate-500">
                      {c.customerIdCode ? `${c.customerIdCode} · ` : ''}
                      {c.contactPerson || '—'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">{c.companyName || '—'}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-700 tabular-nums">
                    <div>{c.mobileNumber}</div>
                    {c.whatsappNumber && c.whatsappNumber !== c.mobileNumber && (
                      <div className="text-slate-400">WA: {c.whatsappNumber}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{c.businessCategory || '—'}</td>
                  <td className="px-4 py-3 text-xs font-medium text-slate-800">{c.customerStatus}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{c.assignedStaffName}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setHistoryCustomer(c)}
                        title="View Complete History"
                        className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100"
                      >
                        <History className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenWhatsApp(c)}
                        title="Send WhatsApp"
                        className="p-1.5 rounded-md text-emerald-700 hover:bg-emerald-50"
                      >
                        <MessageSquare className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditForm(c)}
                        title="Edit Customer"
                        className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      {currentUser.role === 'ADMIN' && (
                        <button
                          type="button"
                          onClick={() => onDeleteCustomer(c)}
                          title="Delete Customer (Admin Only)"
                          className="p-1.5 rounded-md text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredCustomers.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-xs text-slate-500">
                    No customers found. Add a customer or scan a business card to begin.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Customer Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 shadow-xl my-8">
            <div className="flex items-center justify-between px-6 py-4 bg-[#0B1F3A] text-white rounded-t-xl">
              <h3 className="text-base font-semibold">
                {editingCustomer ? 'Edit Customer Record' : 'Add New Customer'}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800">
                  {formError}
                </div>
              )}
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
                    Company Name (Editable anytime)
                  </label>
                  <input
                    type="text"
                    list="customer-companies-list"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Select or type company name"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                  <datalist id="customer-companies-list">
                    {uniqueCompanies.map((cmp) => (
                      <option key={cmp} value={cmp} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mobile Number *
                  </label>
                  <input
                    type="text"
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    WhatsApp Number
                  </label>
                  <input
                    type="text"
                    value={whatsappNumber}
                    onChange={(e) => setWhatsappNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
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
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Business Category
                  </label>
                  <input
                    type="text"
                    value={businessCategory}
                    onChange={(e) => setBusinessCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Customer Status
                  </label>
                  <select
                    value={customerStatus}
                    onChange={(e) => setCustomerStatus(e.target.value as CustomerStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {CUSTOMER_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Assigned Staff
                  </label>
                  <select
                    value={assignedStaffId}
                    disabled={currentUser.role !== 'ADMIN'}
                    onChange={(e) => setAssignedStaffId(e.target.value)}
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Requirements
                  </label>
                  <textarea
                    rows={2}
                    value={requirements}
                    onChange={(e) => setRequirements(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Remarks</label>
                  <textarea
                    rows={2}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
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
                  {saving ? 'Saving...' : 'Save Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Preview Modal */}
      {importRows && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-4xl bg-white rounded-xl border border-slate-200 shadow-xl my-8">
            <div className="flex items-center justify-between px-6 py-4 bg-[#0B1F3A] text-white rounded-t-xl">
              <div>
                <h3 className="text-base font-semibold">Import Preview & Duplicate Verification</h3>
                <p className="text-xs text-slate-300">
                  Existing records are protected and never overwritten unless explicitly approved
                </p>
              </div>
              <button type="button" onClick={() => setImportRows(null)} className="p-1.5 text-slate-300 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 max-h-[65vh] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2">#</th>
                    <th className="px-3 py-2">Customer Name</th>
                    <th className="px-3 py-2">Company</th>
                    <th className="px-3 py-2">Mobile</th>
                    <th className="px-3 py-2">Validation / Duplicate</th>
                    <th className="px-3 py-2">Overwrite Existing?</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {importRows.map((row, i) => (
                    <tr key={row.rowIndex}>
                      <td className="px-3 py-2 font-mono">{row.rowIndex}</td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          value={row.customerName}
                          onChange={(e) => {
                            const next = [...importRows];
                            next[i] = { ...row, customerName: e.target.value, error: e.target.value.trim() ? undefined : 'Missing Customer Name' };
                            setImportRows(next);
                          }}
                          className="w-full px-2 py-1 border border-slate-200 rounded"
                        />
                      </td>
                      <td className="px-3 py-2">{row.companyName || '—'}</td>
                      <td className="px-3 py-2 font-mono">{row.mobileNumber}</td>
                      <td className="px-3 py-2">
                        {row.error ? (
                          <span className="text-red-700 font-medium">{row.error}</span>
                        ) : row.isDuplicate ? (
                          <span className="text-amber-700 font-medium">Duplicate phone detected</span>
                        ) : (
                          <span className="text-emerald-700 font-medium">New record ready</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {row.isDuplicate ? (
                          <label className="inline-flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={row.overwriteApproved}
                              onChange={(e) => {
                                const next = [...importRows];
                                next[i] = { ...row, overwriteApproved: e.target.checked };
                                setImportRows(next);
                              }}
                            />
                            <span>Approve Update</span>
                          </label>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setImportRows(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={importing}
                onClick={commitImport}
                className="px-5 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
              >
                {importing ? 'Importing...' : 'Commit Valid Records'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Customer Complete History Drawer/Modal */}
      {historyCustomer && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-3xl bg-white rounded-xl border border-slate-200 shadow-xl my-8">
            <div className="flex items-center justify-between px-6 py-4 bg-[#0B1F3A] text-white rounded-t-xl">
              <div>
                <h3 className="text-base font-semibold">{historyCustomer.customerName}</h3>
                <p className="text-xs text-slate-300">
                  {historyCustomer.companyName || 'No Company'} · {historyCustomer.mobileNumber}
                </p>
              </div>
              <button type="button" onClick={() => setHistoryCustomer(null)} className="p-1.5 text-slate-300 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
              {historyCustomer.businessCardImageUrl && (
                <div>
                  <h4 className="text-xs font-semibold text-slate-700 mb-2">Attached Business Card</h4>
                  <img
                    src={historyCustomer.businessCardImageUrl}
                    alt="Business card"
                    className="max-h-40 rounded-lg border border-slate-200"
                  />
                </div>
              )}

              <div>
                <h4 className="text-xs font-semibold text-slate-700 mb-2">
                  Previous Calls ({customerHistory.calls.length})
                </h4>
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                  {customerHistory.calls.map((c) => (
                    <div key={c.id} className="p-3 flex justify-between gap-4">
                      <div>
                        <span className="font-medium text-slate-900">{c.callSource} {c.direction}</span>
                        <span className="mx-2 text-slate-300">·</span>
                        <span>{c.callStatus}</span>
                        {c.remarks && <p className="text-slate-600 mt-1">{c.remarks}</p>}
                      </div>
                      <span className="font-mono text-slate-500 shrink-0">{c.callDate} {c.callTime}</span>
                    </div>
                  ))}
                  {customerHistory.calls.length === 0 && (
                    <p className="p-3 text-slate-500">No calls logged for this customer yet.</p>
                  )}
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-700 mb-2">
                  Visit History ({customerHistory.visits.length})
                </h4>
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                  {customerHistory.visits.map((v) => (
                    <div key={v.id} className="p-3 flex justify-between gap-4">
                      <div>
                        <span className="font-medium text-slate-900">{v.location}</span>
                        <span className="mx-2 text-slate-300">·</span>
                        <span>{v.visitResult}</span>
                        {v.discussionDetails && <p className="text-slate-600 mt-1">{v.discussionDetails}</p>}
                      </div>
                      <span className="font-mono text-slate-500 shrink-0">{v.visitDate}</span>
                    </div>
                  ))}
                  {customerHistory.visits.length === 0 && (
                    <p className="p-3 text-slate-500">No visits logged for this customer yet.</p>
                  )}
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-700 mb-2">
                  Follow-ups ({customerHistory.followups.length})
                </h4>
                <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                  {customerHistory.followups.map((f) => (
                    <div key={f.id} className="p-3 flex justify-between gap-4">
                      <div>
                        <span className="font-medium text-slate-900">{f.status}</span>
                        <span className="mx-2 text-slate-300">·</span>
                        <span>{f.description}</span>
                      </div>
                      <span className="font-mono text-slate-500 shrink-0">{f.followUpDate} {f.followUpTime}</span>
                    </div>
                  ))}
                  {customerHistory.followups.length === 0 && (
                    <p className="p-3 text-slate-500">No follow-ups scheduled for this customer yet.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
