import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  LayoutDashboard,
  PhoneCall,
  Users,
  MapPin,
  CalendarClock,
  Briefcase,
  FileBarChart,
  Settings,
  Smartphone,
  Plus,
  LogOut,
  ScanText,
  Menu,
  X,
  ChevronDown,
} from 'lucide-react';
import { auth, signOut, testConnection } from './lib/firebase';
import {
  deleteCustomerAdminOnly,
  ensureCompanyExists,
  fetchAllCrmData,
  initializeDefaultsIfAdmin,
  resolveOrBootstrapStaffProfile,
  subscribeCrmData,
  saveBusinessDeal,
  saveCallRecord,
  saveCustomer,
  saveFollowUp,
  saveVisitRecord,
} from './lib/crmService';
import {
  AppSettings,
  AuditLog,
  BusinessDeal,
  CallPreviewDraft,
  CallRecord,
  Company,
  Customer,
  FollowUp,
  StaffInvite,
  StaffMember,
  VisitRecord,
  WhatsAppTemplate,
} from './types/crm';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { DashboardView } from './components/DashboardView';
import { CallsView } from './components/CallsView';
import { CustomersView } from './components/CustomersView';
import { VisitsView } from './components/VisitsView';
import { FollowUpsView } from './components/FollowUpsView';
import { BusinessDealsView } from './components/BusinessDealsView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { AndroidStudioView } from './components/AndroidStudioView';
import { CallPreviewModal } from './components/CallPreviewModal';
import { WhatsAppDispatcherModal } from './components/WhatsAppDispatcherModal';
import { BusinessCardScannerModal } from './components/BusinessCardScannerModal';

type NavTab =
  | 'dashboard'
  | 'calls'
  | 'customers'
  | 'visits'
  | 'followups'
  | 'business'
  | 'reports'
  | 'settings'
  | 'android';

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'calls', label: 'Calls', icon: PhoneCall },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'visits', label: 'Visits', icon: MapPin },
  { id: 'followups', label: 'Follow-ups', icon: CalendarClock },
  { id: 'business', label: 'Business', icon: Briefcase },
  { id: 'reports', label: 'Reports', icon: FileBarChart },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'android', label: 'Android APK', icon: Smartphone },
];

function CallCrmWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [staffProfile, setStaffProfile] = useState<StaffMember | null>(null);
  const [pendingMsg, setPendingMsg] = useState<string | null>(null);
  const [startupError, setStartupError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickMenuOpen, setQuickMenuOpen] = useState(false);
  const [loadingData, setLoadingData] = useState(false);

  // CRM State synced with Firestore
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [calls, setCalls] = useState<CallRecord[]>([]);
  const [visits, setVisits] = useState<VisitRecord[]>([]);
  const [followups, setFollowups] = useState<FollowUp[]>([]);
  const [deals, setDeals] = useState<BusinessDeal[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [invites, setInvites] = useState<StaffInvite[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // Modals
  const [callPreviewState, setCallPreviewState] = useState<{
    draft: CallPreviewDraft;
    existingCall?: CallRecord;
  } | null>(null);
  const [whatsAppState, setWhatsAppState] = useState<{
    customer?: Customer | null;
    phone?: string;
    name?: string;
    company?: string;
    req?: string;
  } | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  const loadWorkspaceData = useCallback(async (profile: StaffMember) => {
    setLoadingData(true);
    try {
      const data = await fetchAllCrmData(profile);
      setCustomers(data.customers);
      setCalls(data.calls);
      setVisits(data.visits);
      setFollowups(data.followups);
      setDeals(data.deals);
      setCompanies(data.companies);
      setStaffList(data.staffList);
      setInvites(data.invites);
      setSettings(data.settings);
      setTemplates(data.templates);
      setAuditLogs(data.auditLogs);
    } finally {
      setLoadingData(false);
    }
  }, []);

  // LIVE SYNC: every change made from the Android APK / another browser shows up here instantly.
  useEffect(() => {
    if (!staffProfile) return;
    setLoadingData(true);
    const stop = subscribeCrmData(
      staffProfile,
      (patch) => {
        if (patch.customers) setCustomers(patch.customers);
        if (patch.calls) setCalls(patch.calls);
        if (patch.visits) setVisits(patch.visits);
        if (patch.followups) setFollowups(patch.followups);
        if (patch.deals) setDeals(patch.deals);
        if (patch.companies) setCompanies(patch.companies);
        if (patch.staffList) setStaffList(patch.staffList);
        if (patch.invites) setInvites(patch.invites);
        if (patch.settings !== undefined) setSettings(patch.settings);
        if (patch.templates) setTemplates(patch.templates);
        if (patch.auditLogs) setAuditLogs(patch.auditLogs);
        setLoadingData(false);
      },
      (path, err) => {
        console.error('Live sync error on', path, err);
        setLoadingData(false);
      }
    );
    return stop;
  }, [staffProfile?.uid, staffProfile?.role]);

  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setStartupError(null);
      if (!user) {
        setStaffProfile(null);
        setPendingMsg(null);
        setAuthReady(true);
        return;
      }

      if (!user.emailVerified) {
        setStaffProfile(null);
        setPendingMsg('Your email address is not verified yet. Please verify your email or sign in with Google.');
        setAuthReady(true);
        return;
      }

      try {
        const profile = await resolveOrBootstrapStaffProfile(user);
        if (!profile) {
          setStaffProfile(null);
          setPendingMsg(
            `Signed in as ${user.email}, which is not yet added to the 4-member Call CRM team. Ask your administrator to add this email under Settings > Staff Accounts.`
          );
          setAuthReady(true);
          return;
        }

        if (!profile.active) {
          setStaffProfile(null);
          setPendingMsg(`Staff account ${profile.email} has been disabled by an administrator.`);
          setAuthReady(true);
          return;
        }

        setPendingMsg(null);
        setStaffProfile(profile);
        await initializeDefaultsIfAdmin(profile);
        await loadWorkspaceData(profile);
      } catch (err) {
        setStartupError(err instanceof Error ? err.message : String(err));
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, [loadWorkspaceData]);

  const handleSaveCallPreview = async (draft: CallPreviewDraft, createNewCompany: boolean) => {
    if (!staffProfile) return;
    if (draft.companyName.trim() && (createNewCompany || !companies.some((c) => c.name.toLowerCase() === draft.companyName.trim().toLowerCase()))) {
      await ensureCompanyExists(draft.companyName.trim(), staffProfile, companies, draft.businessType);
    }

    // Create or update customer record cleanly with latest reviewed info
    let customerId = draft.customerId || '';
    const existingCust = customers.find((c) => c.id === customerId);
    customerId = await saveCustomer(
      {
        customerName: draft.customerName,
        companyName: draft.companyName,
        contactPerson: draft.contactPerson || draft.customerName,
        mobileNumber: draft.phoneNumber,
        whatsappNumber: existingCust?.whatsappNumber || draft.phoneNumber,
        businessCategory: draft.businessType,
        requirements: draft.requirements,
        remarks: draft.remarks,
        assignedStaffId: draft.staffId,
        assignedStaffName: draft.staffName,
        customerStatus:
          draft.callStatus === 'Closed Business'
            ? 'Closed Business'
            : draft.callStatus === 'Positive'
            ? 'Positive'
            : draft.callStatus === 'Negative'
            ? 'Negative'
            : existingCust?.customerStatus || 'Active',
        lastContactDate: draft.callDate,
      },
      staffProfile,
      existingCust
    );

    const simLabel =
      draft.callSource === 'SIM 1'
        ? settings?.sim1Label || 'CMG'
        : draft.callSource === 'SIM 2'
        ? settings?.sim2Label || 'JE'
        : draft.callSource === '3CX'
        ? '3CX VoIP'
        : 'Manual';

    await saveCallRecord(
      {
        dedupeKey: draft.dedupeKey,
        customerId,
        customerName: draft.customerName,
        companyName: draft.companyName,
        contactPerson: draft.contactPerson,
        phoneNumber: draft.phoneNumber,
        businessType: draft.businessType,
        direction: draft.direction,
        callSource: draft.callSource,
        simSlot: draft.callSource,
        simCompanyLabel: simLabel,
        callDate: draft.callDate,
        callTime: draft.callTime,
        durationSeconds: draft.durationSeconds,
        staffId: draft.staffId,
        staffName: draft.staffName,
        requirements: draft.requirements,
        remarks: draft.remarks,
        callStatus: draft.callStatus,
        followUpDate: draft.followUpDate,
      },
      staffProfile,
      callPreviewState?.existingCall
    );

    // If a follow-up date was set and this is a new call, schedule the follow-up automatically
    if (draft.followUpDate && !callPreviewState?.existingCall) {
      await saveFollowUp(
        {
          customerId,
          customerName: draft.customerName,
          companyName: draft.companyName,
          phoneNumber: draft.phoneNumber,
          followUpDate: draft.followUpDate,
          followUpTime: '10:00',
          reminderEnabled: true,
          staffId: draft.staffId,
          staffName: draft.staffName,
          description: draft.remarks || draft.requirements || `Follow-up after ${draft.callSource} call`,
          status: 'Pending',
        },
        staffProfile
      );
    }

    // Clear from 3CX queue if applicable
    if (draft.dedupeKey && draft.dedupeKey.startsWith('3cx_')) {
      fetch(`/api/3cx/queue/${encodeURIComponent(draft.dedupeKey)}`, { method: 'DELETE' }).catch(() => {});
    }

    setCallPreviewState(null);
    await loadWorkspaceData(staffProfile);
  };

  const openBlankCallPreview = () => {
    if (!staffProfile) return;
    const now = new Date();
    setCallPreviewState({
      draft: {
        phoneNumber: '',
        customerName: '',
        companyName: '',
        contactPerson: '',
        businessType: '',
        requirements: '',
        remarks: '',
        callStatus: 'Follow-up Required',
        followUpDate: '',
        staffId: staffProfile.uid,
        staffName: staffProfile.displayName,
        callSource: 'SIM 1',
        direction: 'INCOMING',
        callDate: now.toISOString().slice(0, 10),
        callTime: now.toTimeString().slice(0, 5),
        durationSeconds: 0,
      },
    });
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0B1F3A] flex items-center justify-center text-white text-sm">
        Connecting to Call CRM...
      </div>
    );
  }

  if (startupError) {
    return (
      <div className="min-h-screen bg-[#F4F6FA] flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8 space-y-4">
          <h2 className="text-lg font-bold text-slate-900">Unable to Load Workspace</h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Call CRM encountered an error while loading your Firebase session or data:
          </p>
          <pre className="text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg p-3 text-red-800 overflow-x-auto max-h-48 whitespace-pre-wrap">
            {startupError}
          </pre>
          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !staffProfile) {
    return (
      <AuthScreen
        pendingAccessMessage={pendingMsg}
        onSignedOutPending={firebaseUser ? () => signOut(auth) : undefined}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6FA] flex flex-col lg:flex-row">
      {/* Dark Navy Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#0B1F3A] text-white flex flex-col transition-transform lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {settings?.companyLogoUrl ? (
              <img
                src={settings.companyLogoUrl}
                alt="Company logo"
                className="w-8 h-8 rounded bg-white object-contain p-0.5"
              />
            ) : (
              <div className="w-8 h-8 rounded-lg bg-[#1D4ED8] flex items-center justify-center">
                <PhoneCall className="w-4 h-4 text-white" />
              </div>
            )}
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight truncate">
                {settings?.companyName || 'Call CRM'}
              </div>
              <div className="text-[11px] text-slate-300 truncate">
                {staffProfile.role} · {staffProfile.displayName}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1 text-slate-300 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#1D4ED8] text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2">
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 bg-white/10 hover:bg-white/15 rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 rounded-lg border border-slate-200 text-slate-700"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm font-semibold text-slate-900 capitalize">
              Call CRM / {NAV_ITEMS.find((n) => n.id === activeTab)?.label}
            </div>
            {loadingData && <span className="text-xs text-slate-400">Syncing...</span>}
          </div>

          {/* Prominent Quick-Action Button */}
          <div className="relative flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
            >
              <ScanText className="w-3.5 h-3.5" />
              Scan Card
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setQuickMenuOpen(!quickMenuOpen)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Quick Action
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {quickMenuOpen && (
                <div className="absolute right-0 mt-2 w-48 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-50 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      openBlankCallPreview();
                    }}
                    className="w-full text-left px-4 py-2 hover:bg-slate-50 text-slate-800 font-medium"
                  >
                    Add / Review Call
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      setActiveTab('customers');
                    }}
                    className="w-full text-left px-4 py-2 hover:bg-slate-50 text-slate-800 font-medium"
                  >
                    Add Customer
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      setActiveTab('visits');
                    }}
                    className="w-full text-left px-4 py-2 hover:bg-slate-50 text-slate-800 font-medium"
                  >
                    Add Visit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      setActiveTab('followups');
                    }}
                    className="w-full text-left px-4 py-2 hover:bg-slate-50 text-slate-800 font-medium"
                  >
                    Add Follow-up
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickMenuOpen(false);
                      setScannerOpen(true);
                    }}
                    className="w-full text-left px-4 py-2 hover:bg-slate-50 text-slate-800 font-medium"
                  >
                    Scan Business Card
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              currentUser={staffProfile}
              customers={customers}
              calls={calls}
              visits={visits}
              followups={followups}
              deals={deals}
              staffList={staffList}
              settings={settings}
              onQuickAddCall={openBlankCallPreview}
              onQuickAddCustomer={() => setActiveTab('customers')}
            />
          )}

          {activeTab === 'calls' && (
            <CallsView
              calls={calls}
              currentUser={staffProfile}
              settings={settings}
              onOpenCallPreview={(draft, existingCall) =>
                setCallPreviewState({ draft, existingCall })
              }
              onOpenWhatsApp={(phone, name, company, req) =>
                setWhatsAppState({ phone, name, company, req })
              }
            />
          )}

          {activeTab === 'customers' && (
            <CustomersView
              customers={customers}
              companies={companies}
              calls={calls}
              visits={visits}
              followups={followups}
              staffList={staffList}
              currentUser={staffProfile}
              onSaveCustomer={async (data, existing) => {
                if (data.companyName?.trim()) {
                  await ensureCompanyExists(
                    data.companyName,
                    staffProfile,
                    companies,
                    data.businessCategory
                  );
                }
                await saveCustomer(data, staffProfile, existing);
                await loadWorkspaceData(staffProfile);
              }}
              onDeleteCustomer={async (cust) => {
                await deleteCustomerAdminOnly(cust, staffProfile);
                await loadWorkspaceData(staffProfile);
              }}
              onOpenWhatsApp={(cust) => setWhatsAppState({ customer: cust })}
              onOpenScanner={() => setScannerOpen(true)}
            />
          )}

          {activeTab === 'visits' && (
            <VisitsView
              visits={visits}
              customers={customers}
              staffList={staffList}
              currentUser={staffProfile}
              onSaveVisit={async (data, existing) => {
                await saveVisitRecord(data, staffProfile, existing);
                await loadWorkspaceData(staffProfile);
              }}
            />
          )}

          {activeTab === 'followups' && (
            <FollowUpsView
              followups={followups}
              customers={customers}
              staffList={staffList}
              currentUser={staffProfile}
              onSaveFollowUp={async (data, existing) => {
                await saveFollowUp(data, staffProfile, existing);
                await loadWorkspaceData(staffProfile);
              }}
            />
          )}

          {activeTab === 'business' && (
            <BusinessDealsView
              deals={deals}
              customers={customers}
              currentUser={staffProfile}
              onSaveDeal={async (data, existing) => {
                await saveBusinessDeal(data, staffProfile, existing);
                await loadWorkspaceData(staffProfile);
              }}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView
              calls={calls}
              visits={visits}
              deals={deals}
              staffList={staffList}
              settings={settings}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              currentUser={staffProfile}
              settings={settings}
              staffList={staffList}
              invites={invites}
              templates={templates}
              auditLogs={auditLogs}
              fullBackupData={{
                customers,
                calls,
                visits,
                followups,
                deals,
                companies,
              }}
              onReload={() => loadWorkspaceData(staffProfile)}
            />
          )}

          {activeTab === 'android' && <AndroidStudioView />}
        </main>
      </div>

      {/* Modals */}
      {callPreviewState && (
        <CallPreviewModal
          draft={callPreviewState.draft}
          customers={customers}
          companies={companies}
          staffList={staffList}
          currentUser={staffProfile}
          settings={settings}
          onClose={() => setCallPreviewState(null)}
          onSave={handleSaveCallPreview}
        />
      )}

      {whatsAppState && (
        <WhatsAppDispatcherModal
          customer={whatsAppState.customer}
          initialPhone={whatsAppState.phone}
          initialName={whatsAppState.name}
          initialCompany={whatsAppState.company}
          initialRequirement={whatsAppState.req}
          settings={settings}
          templates={templates}
          onClose={() => setWhatsAppState(null)}
        />
      )}

      {scannerOpen && (
        <BusinessCardScannerModal
          currentUser={staffProfile}
          onClose={() => setScannerOpen(false)}
          onSaveCustomer={async (data) => {
            if (data.companyName?.trim()) {
              await ensureCompanyExists(data.companyName, staffProfile, companies);
            }
            await saveCustomer(data, staffProfile);
            await loadWorkspaceData(staffProfile);
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CallCrmWorkspace />
    </ErrorBoundary>
  );
}
