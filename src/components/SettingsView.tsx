import React, { useState } from 'react';
import { Save, UserPlus, DatabaseBackup, Shield, CheckCircle2 } from 'lucide-react';
import {
  AppSettings,
  AuditLog,
  BusinessDeal,
  CallRecord,
  Company,
  Customer,
  FollowUp,
  StaffInvite,
  StaffMember,
  VisitRecord,
  WhatsAppTemplate,
  WhatsAppTemplateCategory,
} from '../types/crm';
import {
  DEFAULT_SETTINGS,
  formatTimestamp,
  inviteStaffAdmin,
  logAudit,
  saveSettingsAdmin,
  saveWhatsAppTemplateAdmin,
  updateStaffMemberAdmin,
} from '../lib/crmService';
import { FIREBASE_PROJECT_ID, FIRESTORE_DATABASE_ID } from '../lib/firebase';

interface SettingsViewProps {
  currentUser: StaffMember;
  settings: AppSettings | null;
  staffList: StaffMember[];
  invites: StaffInvite[];
  templates: WhatsAppTemplate[];
  auditLogs: AuditLog[];
  fullBackupData: {
    customers: Customer[];
    calls: CallRecord[];
    visits: VisitRecord[];
    followups: FollowUp[];
    deals: BusinessDeal[];
    companies: Company[];
  };
  onReload: () => Promise<void>;
}

const TEMPLATE_CATEGORIES: WhatsAppTemplateCategory[] = [
  'Welcome Message',
  'Live Price Message',
  'Product Information',
  'Location Details',
  'Follow-up Message',
  'Custom Message',
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentUser,
  settings,
  staffList,
  invites,
  templates,
  auditLogs,
  fullBackupData,
  onReload,
}) => {
  const isAdmin = currentUser.role === 'ADMIN';

  const [companyName, setCompanyName] = useState(
    settings?.companyName || DEFAULT_SETTINGS.companyName
  );
  const [companyPhone, setCompanyPhone] = useState(settings?.companyPhone || '');
  const [companyEmail, setCompanyEmail] = useState(settings?.companyEmail || '');
  const [companyAddress, setCompanyAddress] = useState(settings?.companyAddress || '');
  const [companyLogoUrl, setCompanyLogoUrl] = useState(settings?.companyLogoUrl || '');
  const [sim1Label, setSim1Label] = useState(settings?.sim1Label || 'CMG');
  const [sim2Label, setSim2Label] = useState(settings?.sim2Label || 'JE');
  const [threeCxEnabled, setThreeCxEnabled] = useState(settings?.threeCxEnabled ?? true);
  const [threeCxServerUrl, setThreeCxServerUrl] = useState(settings?.threeCxServerUrl || '');
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    settings?.notificationsEnabled ?? true
  );
  const [whatsappAccounts, setWhatsappAccounts] = useState(
    settings?.whatsappAccounts?.length ? settings.whatsappAccounts : DEFAULT_SETTINGS.whatsappAccounts
  );

  // Staff invite state
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteExt, setInviteExt] = useState('');
  const [invitePhone, setInvitePhone] = useState('');

  // Template editor state
  const [tplName, setTplName] = useState('');
  const [tplCategory, setTplCategory] = useState<WhatsAppTemplateCategory>('Welcome Message');
  const [tplBody, setTplBody] = useState('');

  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = img.width > 240 ? 240 / img.width : 1;
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setCompanyLogoUrl(canvas.toDataURL('image/png'));
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      await saveSettingsAdmin(
        {
          companyName,
          companyPhone,
          companyEmail,
          companyAddress,
          companyLogoUrl,
          sim1Label,
          sim2Label,
          threeCxEnabled,
          threeCxServerUrl,
          notificationsEnabled,
          whatsappAccounts,
        },
        currentUser,
        settings
      );
      await onReload();
      setStatusMsg('System settings saved to Firebase.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleInviteStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (staffList.length + invites.length >= 4) {
      setError('Call CRM is configured for 4 staff members total. Deactivate an existing account before adding another.');
      return;
    }
    if (!inviteEmail.trim() || !inviteName.trim()) {
      setError('Staff email and display name are required.');
      return;
    }
    setError(null);
    setStatusMsg(null);
    try {
      await inviteStaffAdmin(
        {
          email: inviteEmail.trim().toLowerCase(),
          displayName: inviteName.trim(),
          role: 'STAFF',
          extension3cx: inviteExt.trim(),
          phone: invitePhone.trim(),
          active: true,
          canExport: true,
          canImport: false,
        },
        currentUser
      );
      setInviteEmail('');
      setInviteName('');
      setInviteExt('');
      setInvitePhone('');
      await onReload();
      setStatusMsg('Staff invite created. When they sign in with Google, their STAFF role activates automatically.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to invite staff.');
    }
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !tplName.trim() || !tplBody.trim()) return;
    try {
      await saveWhatsAppTemplateAdmin(
        {
          id: '',
          name: tplName.trim(),
          category: tplCategory,
          body: tplBody.trim(),
          isActive: true,
        },
        currentUser
      );
      setTplName('');
      setTplBody('');
      await onReload();
      setStatusMsg('WhatsApp template saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save template.');
    }
  };

  const handleDownloadBackup = async () => {
    const backupPayload = {
      exportedAt: new Date().toISOString(),
      firebaseProject: FIREBASE_PROJECT_ID,
      firestoreDatabaseId: FIRESTORE_DATABASE_ID,
      exportedBy: currentUser.email,
      data: {
        ...fullBackupData,
        settings,
        templates,
        staffList,
      },
    };
    const blob = new Blob([JSON.stringify(backupPayload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CallCRM_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);

    await logAudit({
      entityType: 'backup',
      entityId: 'json_export',
      action: 'BACKUP',
      actorUid: currentUser.uid,
      actorName: currentUser.displayName,
      summary: `Exported full JSON database backup (${fullBackupData.customers.length} customers, ${fullBackupData.calls.length} calls)`,
    });
    await onReload();
  };

  if (!isAdmin) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl">
        <div className="flex items-center gap-3 text-slate-900 mb-3">
          <Shield className="w-5 h-5 text-[#1D4ED8]" />
          <h2 className="text-lg font-bold">Staff Account Preferences</h2>
        </div>
        <p className="text-sm text-slate-600 mb-4">
          Signed in as <strong>{currentUser.displayName}</strong> ({currentUser.email}) · Role: STAFF.
        </p>
        <div className="text-xs text-slate-600 space-y-1.5 border-t border-slate-100 pt-4">
          <div>SIM 1 Company Mapping: <strong>{settings?.sim1Label || 'CMG'}</strong></div>
          <div>SIM 2 Company Mapping: <strong>{settings?.sim2Label || 'JE'}</strong></div>
          <div>3CX Integration: <strong>{settings?.threeCxEnabled ? 'Enabled' : 'Disabled'}</strong></div>
          <div>3CX Webhook Endpoint: <span className="font-mono">{window.location.origin}/api/webhooks/3cx</span></div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Admin Settings, Security & Backup</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Project: <span className="font-mono">{FIREBASE_PROJECT_ID}</span> · Database:{' '}
            <span className="font-mono">{FIRESTORE_DATABASE_ID}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={handleDownloadBackup}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-lg"
        >
          <DatabaseBackup className="w-4 h-4" />
          Download Full JSON Backup
        </button>
      </div>

      {statusMsg && (
        <div className="flex items-center gap-2 px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          {statusMsg}
        </div>
      )}
      {error && (
        <div className="px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
          {error}
        </div>
      )}

      {/* Company, SIM Mapping, 3CX, WhatsApp Availability */}
      <form onSubmit={handleSaveSettings} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <h3 className="text-sm font-semibold text-slate-900">
          Company Profile, SIM Company Labels & Integrations
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Company Name</label>
            <input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Company Phone</label>
            <input
              type="text"
              value={companyPhone}
              onChange={(e) => setCompanyPhone(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Company Email</label>
            <input
              type="email"
              value={companyEmail}
              onChange={(e) => setCompanyEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Office Address</label>
            <input
              type="text"
              value={companyAddress}
              onChange={(e) => setCompanyAddress(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              SIM 1 Company Label
            </label>
            <input
              type="text"
              value={sim1Label}
              onChange={(e) => setSim1Label(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              SIM 2 Company Label
            </label>
            <input
              type="text"
              value={sim2Label}
              onChange={(e) => setSim2Label(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              3CX Server URL (Optional)
            </label>
            <input
              type="text"
              value={threeCxServerUrl}
              onChange={(e) => setThreeCxServerUrl(e.target.value)}
              placeholder="https://pbx.yourcompany.com"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              3CX Webhook Ingestion Endpoint
            </label>
            <input
              type="text"
              readOnly
              value={`${window.location.origin}/api/webhooks/3cx`}
              className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-600"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6 pt-2">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={threeCxEnabled}
              onChange={(e) => setThreeCxEnabled(e.target.checked)}
            />
            Enable 3CX Integration
          </label>
          <label className="inline-flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={notificationsEnabled}
              onChange={(e) => setNotificationsEnabled(e.target.checked)}
            />
            Enable Follow-up Reminders
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
            Upload Company Logo (for PDFs)
            <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
          </label>
          {companyLogoUrl && (
            <img src={companyLogoUrl} alt="Company logo" className="h-8 rounded border border-slate-200" />
          )}
        </div>

        {/* 3 WhatsApp Accounts */}
        <div className="pt-4 border-t border-slate-100">
          <h4 className="text-xs font-semibold text-slate-700 mb-3">
            Company WhatsApp Accounts (JE, RNLMVL WP, CMG WP)
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {whatsappAccounts.map((acc, idx) => (
              <div key={acc.id} className="p-3 rounded-lg border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900">{acc.label}</span>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600">
                    <input
                      type="checkbox"
                      checked={acc.available}
                      onChange={(e) => {
                        const next = [...whatsappAccounts];
                        next[idx] = { ...acc, available: e.target.checked };
                        setWhatsappAccounts(next);
                      }}
                    />
                    Available
                  </label>
                </div>
                <p className="text-[11px] text-slate-500">
                  {acc.appType} · <span className="font-mono">{acc.packageName}</span>
                </p>
                <input
                  type="text"
                  value={acc.phoneNumber}
                  onChange={(e) => {
                    const next = [...whatsappAccounts];
                    next[idx] = { ...acc, phoneNumber: e.target.value };
                    setWhatsappAccounts(next);
                  }}
                  placeholder="Account Phone (optional)"
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Global Settings'}
          </button>
        </div>
      </form>

      {/* Staff Accounts (4-member team) */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Staff Accounts & Access Control ({staffList.length} active / 4 max)
            </h3>
            <p className="text-xs text-slate-500">
              Staff only see their own customers, calls, visits, follow-ups, and deals enforced by Firestore rules
            </p>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-2.5 font-medium">Name</th>
                <th className="px-4 py-2.5 font-medium">Email</th>
                <th className="px-4 py-2.5 font-medium">Role</th>
                <th className="px-4 py-2.5 font-medium">3CX Ext</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium text-right">Toggle Active</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {staffList.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-2.5 font-medium text-slate-900">{s.displayName}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-600">{s.email}</td>
                  <td className="px-4 py-2.5 font-semibold text-slate-800">{s.role}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-600">{s.extension3cx || '—'}</td>
                  <td className="px-4 py-2.5">{s.active ? 'Active' : 'Disabled'}</td>
                  <td className="px-4 py-2.5 text-right">
                    {s.uid !== currentUser.uid ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await updateStaffMemberAdmin(s, { active: !s.active }, currentUser);
                          await onReload();
                        }}
                        className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-50"
                      >
                        {s.active ? 'Disable' : 'Activate'}
                      </button>
                    ) : (
                      <span className="text-slate-400">Current Admin</span>
                    )}
                  </td>
                </tr>
              ))}
              {invites.map((inv) => (
                <tr key={inv.id} className="bg-slate-50/50">
                  <td className="px-4 py-2.5 text-slate-700">{inv.displayName} (Invited)</td>
                  <td className="px-4 py-2.5 font-mono text-slate-600">{inv.email}</td>
                  <td className="px-4 py-2.5">{inv.role}</td>
                  <td className="px-4 py-2.5 font-mono">{inv.extension3cx || '—'}</td>
                  <td className="px-4 py-2.5 text-amber-700">Awaiting First Sign-in</td>
                  <td className="px-4 py-2.5 text-right">—</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <form onSubmit={handleInviteStaff} className="grid grid-cols-1 sm:grid-cols-5 gap-3 pt-2">
          <input
            type="text"
            value={inviteName}
            onChange={(e) => setInviteName(e.target.value)}
            placeholder="Staff Full Name"
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
            required
          />
          <input
            type="email"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            placeholder="Google Email Address"
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
            required
          />
          <input
            type="text"
            value={inviteExt}
            onChange={(e) => setInviteExt(e.target.value)}
            placeholder="3CX Ext (e.g. 102)"
            className="px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
          />
          <input
            type="text"
            value={invitePhone}
            onChange={(e) => setInvitePhone(e.target.value)}
            placeholder="Mobile Number"
            className="px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0B1F3A] hover:bg-[#132E54] rounded-lg"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Add Staff
          </button>
        </form>
      </div>

      {/* WhatsApp Templates Manager */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h3 className="text-sm font-semibold text-slate-900">WhatsApp Message Templates</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {templates.map((t) => (
            <div key={t.id} className="p-3.5 rounded-lg border border-slate-200 text-xs space-y-1">
              <div className="font-semibold text-slate-900">
                {t.name} <span className="text-slate-400 font-normal">· {t.category}</span>
              </div>
              <p className="text-slate-600">{t.body}</p>
            </div>
          ))}
        </div>
        <form onSubmit={handleSaveTemplate} className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
          <input
            type="text"
            value={tplName}
            onChange={(e) => setTplName(e.target.value)}
            placeholder="Template Title"
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg"
          />
          <select
            value={tplCategory}
            onChange={(e) => setTplCategory(e.target.value as WhatsAppTemplateCategory)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            {TEMPLATE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={tplBody}
            onChange={(e) => setTplBody(e.target.value)}
            placeholder="Message body ({{customerName}}, {{requirement}})"
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg sm:col-span-2"
          />
          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg sm:w-fit"
          >
            Add Template
          </button>
        </form>
      </div>

      {/* Audit Logs */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Immutable Security & Audit Trail ({auditLogs.length})
          </h3>
        </div>
        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs">
          {auditLogs.map((log) => (
            <div key={log.id} className="px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-mono font-semibold text-slate-800">{log.action}</span>
                <span className="mx-2 text-slate-300">·</span>
                <span className="text-slate-900">{log.summary}</span>
                <span className="mx-2 text-slate-300">·</span>
                <span className="text-slate-500">by {log.actorName}</span>
              </div>
              <span className="font-mono text-slate-400">{formatTimestamp(log.createdAt)}</span>
            </div>
          ))}
          {auditLogs.length === 0 && (
            <p className="px-5 py-6 text-center text-slate-500">No audit events logged yet.</p>
          )}
        </div>
      </div>
    </div>
  );
};
