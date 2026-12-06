import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  AppSettings,
  AuditLog,
  BusinessDeal,
  CallRecord,
  Company,
  Customer,
  DateFilterMode,
  FollowUp,
  StaffInvite,
  StaffMember,
  VisitRecord,
  WhatsAppTemplate,
} from '../types/crm';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'vnavidula@gmail.com';

export function cleanId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function clampStr(val: string | undefined | null, max: number): string {
  return String(val ?? '').trim().slice(0, max);
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[^\d+]/g, '').trim();
}

export function isWithinDateFilter(
  dateStr: string | undefined,
  mode: DateFilterMode,
  customStart?: string,
  customEnd?: string
): boolean {
  if (mode === 'ALL_TIME') return true;
  if (!dateStr) return false;
  const target = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(target.getTime())) return false;

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const today = new Date(`${todayStr}T00:00:00`);

  if (mode === 'DAILY') {
    return dateStr.slice(0, 10) === todayStr;
  }
  if (mode === 'WEEKLY') {
    const weekAgo = new Date(today);
    weekAgo.setDate(weekAgo.getDate() - 6);
    return target >= weekAgo && target <= today;
  }
  if (mode === 'MONTHLY') {
    return dateStr.slice(0, 7) === todayStr.slice(0, 7);
  }
  if (mode === 'CUSTOM') {
    if (customStart && dateStr.slice(0, 10) < customStart) return false;
    if (customEnd && dateStr.slice(0, 10) > customEnd) return false;
    return true;
  }
  return true;
}

export const DEFAULT_SETTINGS: Omit<AppSettings, 'id' | 'updatedBy' | 'createdAt' | 'updatedAt'> = {
  companyName: 'Call CRM Enterprise',
  companyPhone: '',
  companyEmail: '',
  companyAddress: '',
  companyLogoUrl: '',
  sim1Label: 'CMG',
  sim2Label: 'JE',
  threeCxEnabled: true,
  threeCxServerUrl: '',
  threeCxWebhookSecretConfigured: false,
  whatsappAccounts: [
    {
      id: 'JE',
      label: 'JE',
      appType: 'Regular WhatsApp',
      packageName: 'com.whatsapp',
      phoneNumber: '',
      available: true,
    },
    {
      id: 'RNLMVL_WP',
      label: 'RNLMVL WP',
      appType: 'WhatsApp Business',
      packageName: 'com.whatsapp.w4b',
      phoneNumber: '',
      available: true,
    },
    {
      id: 'CMG_WP',
      label: 'CMG WP',
      appType: 'WhatsApp Business',
      packageName: 'com.whatsapp.w4b',
      phoneNumber: '',
      available: true,
    },
  ],
  businessCategories: [
    'Manufacturing',
    'Wholesale & Distribution',
    'Retail & Trading',
    'Construction & Hardware',
    'Logistics & Supply Chain',
    'Services & Consulting',
  ],
  notificationsEnabled: true,
};

export const DEFAULT_WHATSAPP_TEMPLATES: Array<
  Pick<WhatsAppTemplate, 'id' | 'name' | 'category' | 'body' | 'isActive'>
> = [
  {
    id: 'tpl_welcome',
    name: 'Welcome Message',
    category: 'Welcome Message',
    body: 'Hello {{customerName}}, thank you for connecting with {{companyName}}. Let us know how our team can assist you today.',
    isActive: true,
  },
  {
    id: 'tpl_live_price',
    name: 'Live Price Message',
    category: 'Live Price Message',
    body: 'Hi {{customerName}}, here are our current live rates for your requirement ({{requirement}}). Please confirm quantity so we can lock in today’s quote.',
    isActive: true,
  },
  {
    id: 'tpl_product_info',
    name: 'Product Information',
    category: 'Product Information',
    body: 'Dear {{customerName}}, please find our product specifications and catalog summary for {{customerCompany}}. Reply if you need technical sheets or samples.',
    isActive: true,
  },
  {
    id: 'tpl_location',
    name: 'Location Details',
    category: 'Location Details',
    body: 'Hello {{customerName}}, our office address is: {{officeAddress}}. Please let us know when you plan to visit so we can welcome you.',
    isActive: true,
  },
  {
    id: 'tpl_followup',
    name: 'Follow-up Message',
    category: 'Follow-up Message',
    body: 'Hi {{customerName}}, following up on our recent conversation regarding {{requirement}}. Please share an update at your convenience.',
    isActive: true,
  },
  {
    id: 'tpl_custom',
    name: 'Custom Message',
    category: 'Custom Message',
    body: 'Hello {{customerName}}, ',
    isActive: true,
  },
];

export async function logAudit(params: {
  entityType: string;
  entityId: string;
  action: AuditLog['action'];
  actorUid: string;
  actorName: string;
  summary: string;
  changes?: string;
}): Promise<void> {
  const id = cleanId('audit');
  const path = `audit_logs/${id}`;
  try {
    await setDoc(doc(db, 'audit_logs', id), {
      entityType: clampStr(params.entityType, 40),
      entityId: clampStr(params.entityId, 128),
      action: params.action,
      actorUid: clampStr(params.actorUid, 128),
      actorName: clampStr(params.actorName, 100) || 'Staff',
      summary: clampStr(params.summary, 500),
      ...(params.changes ? { changes: clampStr(params.changes, 2000) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function resolveOrBootstrapStaffProfile(user: User): Promise<StaffMember | null> {
  const emailLower = (user.email || '').trim().toLowerCase();
  const isBootstrapAdmin = emailLower === BOOTSTRAPPED_ADMIN_EMAIL;

  try {
    const staffRef = doc(db, 'staff', user.uid);
    const staffSnap = await getDoc(staffRef);
    if (staffSnap.exists()) {
      const data = staffSnap.data() as Omit<StaffMember, 'id'>;
      if (isBootstrapAdmin) {
        const adminRef = doc(db, 'admins', user.uid);
        const adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists()) {
          const adminPayload = {
            uid: user.uid,
            email: clampStr(emailLower, 160),
            displayName: clampStr(data.displayName || user.displayName || 'Administrator', 100),
            role: 'ADMIN' as const,
            extension3cx: clampStr(data.extension3cx || '100', 20),
            phone: clampStr(data.phone || '', 30),
            active: true,
            canExport: true,
            canImport: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(adminRef, adminPayload);
        }
        return { id: staffSnap.id, ...data, role: 'ADMIN', active: true };
      }
      return { id: staffSnap.id, ...data };
    }

    if (isBootstrapAdmin) {
      const displayName = clampStr(user.displayName || 'Administrator', 100);
      const adminPayload = {
        uid: user.uid,
        email: clampStr(emailLower, 160),
        displayName,
        role: 'ADMIN' as const,
        extension3cx: '100',
        phone: '',
        active: true,
        canExport: true,
        canImport: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'admins', user.uid), adminPayload);
      await setDoc(staffRef, adminPayload);
      return { id: user.uid, ...adminPayload };
    }

    // Check if an Admin pre-invited this email
    if (emailLower) {
      const inviteSnap = await getDoc(doc(db, 'staff_invites', emailLower));
      if (inviteSnap.exists()) {
        const invite = inviteSnap.data() as Omit<StaffInvite, 'id'>;
        const staffPayload = {
          uid: user.uid,
          email: clampStr(emailLower, 160),
          displayName: clampStr(invite.displayName || user.displayName || emailLower, 100),
          role: 'STAFF' as const,
          extension3cx: clampStr(invite.extension3cx || '', 20),
          phone: clampStr(invite.phone || '', 30),
          active: invite.active ?? true,
          canExport: invite.canExport ?? true,
          canImport: invite.canImport ?? false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(staffRef, staffPayload);
        return { id: user.uid, ...staffPayload };
      }
    }

    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `staff/${user.uid}`);
  }
}

export async function initializeDefaultsIfAdmin(actor: StaffMember): Promise<void> {
  if (actor.role !== 'ADMIN') return;

  const settingsRef = doc(db, 'settings', 'global');
  let settingsExists = false;
  try {
    const settingsSnap = await getDoc(settingsRef);
    settingsExists = settingsSnap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'settings/global');
  }

  if (!settingsExists) {
    try {
      await setDoc(settingsRef, {
        ...DEFAULT_SETTINGS,
        updatedBy: actor.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'settings/global');
    }
  }

  let hasTemplates = false;
  try {
    const tplSnap = await getDocs(query(collection(db, 'whatsapp_templates'), limit(1)));
    hasTemplates = !tplSnap.empty;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'whatsapp_templates');
  }

  if (!hasTemplates) {
    for (const tpl of DEFAULT_WHATSAPP_TEMPLATES) {
      try {
        await setDoc(doc(db, 'whatsapp_templates', tpl.id), {
          name: tpl.name,
          category: tpl.category,
          body: tpl.body,
          isActive: tpl.isActive,
          updatedBy: actor.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `whatsapp_templates/${tpl.id}`);
      }
    }
  }
}

export type CrmLivePatch = Partial<{
  customers: Customer[];
  calls: CallRecord[];
  visits: VisitRecord[];
  followups: FollowUp[];
  deals: BusinessDeal[];
  companies: Company[];
  staffList: StaffMember[];
  invites: StaffInvite[];
  settings: AppSettings | null;
  templates: WhatsAppTemplate[];
  auditLogs: AuditLog[];
}>;

/**
 * Live (real-time) listeners for every collection the signed-in user may read.
 * Anything written from the Android APK (or another browser) appears here instantly.
 * Returns one function that stops all listeners.
 */
export function subscribeCrmData(
  profile: StaffMember,
  onPatch: (patch: CrmLivePatch) => void,
  onError?: (path: string, err: unknown) => void
): () => void {
  const isAdmin = profile.role === 'ADMIN';
  const uid = profile.uid;
  const unsubs: Array<() => void> = [];

  function listen<T>(
    path: string,
    q: ReturnType<typeof query>,
    key: keyof CrmLivePatch
  ) {
    unsubs.push(
      onSnapshot(
        q,
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) })) as unknown as T[];
          onPatch({ [key]: rows } as CrmLivePatch);
        },
        (err) => onError?.(path, err)
      )
    );
  }

  listen<Customer>(
    'customers',
    isAdmin
      ? query(collection(db, 'customers'), orderBy('updatedAt', 'desc'), limit(250))
      : query(collection(db, 'customers'), where('assignedStaffId', '==', uid), limit(250)),
    'customers'
  );
  listen<CallRecord>(
    'calls',
    isAdmin
      ? query(collection(db, 'calls'), orderBy('updatedAt', 'desc'), limit(300))
      : query(collection(db, 'calls'), where('staffId', '==', uid), limit(300)),
    'calls'
  );
  listen<VisitRecord>(
    'visits',
    isAdmin
      ? query(collection(db, 'visits'), orderBy('updatedAt', 'desc'), limit(250))
      : query(collection(db, 'visits'), where('staffId', '==', uid), limit(250)),
    'visits'
  );
  listen<FollowUp>(
    'followups',
    isAdmin
      ? query(collection(db, 'followups'), orderBy('followUpDate', 'asc'), limit(250))
      : query(collection(db, 'followups'), where('staffId', '==', uid), limit(250)),
    'followups'
  );
  listen<BusinessDeal>(
    'deals',
    isAdmin
      ? query(collection(db, 'deals'), orderBy('updatedAt', 'desc'), limit(250))
      : query(collection(db, 'deals'), where('staffId', '==', uid), limit(250)),
    'deals'
  );
  listen<Company>(
    'companies',
    isAdmin
      ? query(collection(db, 'companies'), limit(200))
      : query(collection(db, 'companies'), where('createdBy', '==', uid), limit(200)),
    'companies'
  );
  listen<WhatsAppTemplate>(
    'whatsapp_templates',
    isAdmin
      ? query(collection(db, 'whatsapp_templates'), limit(50))
      : query(collection(db, 'whatsapp_templates'), where('isActive', '==', true), limit(50)),
    'templates'
  );

  unsubs.push(
    onSnapshot(
      doc(db, 'settings', 'global'),
      (snap) =>
        onPatch({
          settings: snap.exists() ? ({ id: snap.id, ...(snap.data() as object) } as unknown as AppSettings) : null,
        }),
      (err) => onError?.('settings/global', err)
    )
  );

  if (isAdmin) {
    listen<StaffMember>('staff', query(collection(db, 'staff'), limit(20)), 'staffList');
    listen<StaffInvite>('staff_invites', query(collection(db, 'staff_invites'), limit(20)), 'invites');
    listen<AuditLog>(
      'audit_logs',
      query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(150)),
      'auditLogs'
    );
  } else {
    unsubs.push(
      onSnapshot(
        doc(db, 'staff', uid),
        (snap) =>
          onPatch({
            staffList: snap.exists()
              ? [{ id: snap.id, ...(snap.data() as object) } as unknown as StaffMember]
              : [],
          }),
        (err) => onError?.(`staff/${uid}`, err)
      )
    );
  }

  return () => unsubs.forEach((u) => u());
}

// Fetch helpers strictly scoped by role (Staff queries enforce where(staffId == uid) so rules pass!)
export async function fetchAllCrmData(profile: StaffMember): Promise<{
  customers: Customer[];
  calls: CallRecord[];
  visits: VisitRecord[];
  followups: FollowUp[];
  deals: BusinessDeal[];
  companies: Company[];
  staffList: StaffMember[];
  invites: StaffInvite[];
  settings: AppSettings | null;
  templates: WhatsAppTemplate[];
  auditLogs: AuditLog[];
}> {
  const isAdmin = profile.role === 'ADMIN';
  const uid = profile.uid;

  async function runScoped<T>(op: OperationType, path: string, fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      handleFirestoreError(err, op, path);
    }
  }

  const customersQ = isAdmin
    ? query(collection(db, 'customers'), orderBy('updatedAt', 'desc'), limit(250))
    : query(collection(db, 'customers'), where('assignedStaffId', '==', uid), limit(250));

  const callsQ = isAdmin
    ? query(collection(db, 'calls'), orderBy('updatedAt', 'desc'), limit(300))
    : query(collection(db, 'calls'), where('staffId', '==', uid), limit(300));

  const visitsQ = isAdmin
    ? query(collection(db, 'visits'), orderBy('updatedAt', 'desc'), limit(250))
    : query(collection(db, 'visits'), where('staffId', '==', uid), limit(250));

  const followupsQ = isAdmin
    ? query(collection(db, 'followups'), orderBy('followUpDate', 'asc'), limit(250))
    : query(collection(db, 'followups'), where('staffId', '==', uid), limit(250));

  const dealsQ = isAdmin
    ? query(collection(db, 'deals'), orderBy('updatedAt', 'desc'), limit(250))
    : query(collection(db, 'deals'), where('staffId', '==', uid), limit(250));

  const companiesQ = isAdmin
    ? query(collection(db, 'companies'), limit(200))
    : query(collection(db, 'companies'), where('createdBy', '==', uid), limit(200));

  const templatesQ = isAdmin
    ? query(collection(db, 'whatsapp_templates'), limit(50))
    : query(collection(db, 'whatsapp_templates'), where('isActive', '==', true), limit(50));

  const [
    customersSnap,
    callsSnap,
    visitsSnap,
    followupsSnap,
    dealsSnap,
    companiesSnap,
    templatesSnap,
    settingsSnap,
    staffRes,
    invitesRes,
    auditRes,
  ] = await Promise.all([
    runScoped(OperationType.LIST, 'customers', () => getDocs(customersQ)),
    runScoped(OperationType.LIST, 'calls', () => getDocs(callsQ)),
    runScoped(OperationType.LIST, 'visits', () => getDocs(visitsQ)),
    runScoped(OperationType.LIST, 'followups', () => getDocs(followupsQ)),
    runScoped(OperationType.LIST, 'deals', () => getDocs(dealsQ)),
    runScoped(OperationType.LIST, 'companies', () => getDocs(companiesQ)),
    runScoped(OperationType.LIST, 'whatsapp_templates', () => getDocs(templatesQ)),
    runScoped(OperationType.GET, 'settings/global', () => getDoc(doc(db, 'settings', 'global'))),
    isAdmin
      ? runScoped(OperationType.LIST, 'staff', () => getDocs(query(collection(db, 'staff'), limit(20))))
      : runScoped(OperationType.GET, `staff/${uid}`, () => getDoc(doc(db, 'staff', uid))),
    isAdmin
      ? runScoped(OperationType.LIST, 'staff_invites', () => getDocs(query(collection(db, 'staff_invites'), limit(20))))
      : Promise.resolve(null),
    isAdmin
      ? runScoped(OperationType.LIST, 'audit_logs', () => getDocs(query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(150))))
      : Promise.resolve(null),
  ]);

  const customers = customersSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Customer, 'id'>) }));
  const calls = callsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CallRecord, 'id'>) }));
  const visits = visitsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VisitRecord, 'id'>) }));
  const followups = followupsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FollowUp, 'id'>) }));
  const deals = dealsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BusinessDeal, 'id'>) }));
  const companies = companiesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Company, 'id'>) }));
  const templates = templatesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WhatsAppTemplate, 'id'>) }));

  const settings = settingsSnap.exists()
    ? ({ id: settingsSnap.id, ...(settingsSnap.data() as Omit<AppSettings, 'id'>) })
    : null;

  let staffList: StaffMember[] = [];
  if ('docs' in staffRes) {
    staffList = staffRes.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StaffMember, 'id'>) }));
  } else if (staffRes.exists()) {
    staffList = [{ id: staffRes.id, ...(staffRes.data() as Omit<StaffMember, 'id'>) }];
  }

  const invites: StaffInvite[] = invitesRes
    ? invitesRes.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StaffInvite, 'id'>) }))
    : [];

  const auditLogs: AuditLog[] = auditRes
    ? auditRes.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }))
    : [];

  return {
    customers,
    calls,
    visits,
    followups,
    deals,
    companies,
    staffList,
    invites,
    settings,
    templates,
    auditLogs,
  };
}

export async function ensureCompanyExists(
  companyName: string,
  actor: StaffMember,
  existingCompanies: Company[],
  businessCategory?: string
): Promise<void> {
  const trimmed = clampStr(companyName, 150);
  if (!trimmed) return;
  const found = existingCompanies.find((c) => c.name.toLowerCase() === trimmed.toLowerCase());
  if (found) return;

  const id = cleanId('cmp');
  try {
    await setDoc(doc(db, 'companies', id), {
      name: trimmed,
      businessCategory: clampStr(businessCategory || '', 100),
      createdBy: actor.uid,
      updatedBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `companies/${id}`);
  }
}

export async function saveCustomer(
  data: Partial<Customer> & { customerName: string; mobileNumber: string },
  actor: StaffMember,
  existingCustomer?: Customer
): Promise<string> {
  const id = existingCustomer?.id || cleanId('cust');
  const isUpdate = Boolean(existingCustomer);

  const payload = {
    customerIdCode: clampStr(data.customerIdCode || existingCustomer?.customerIdCode || id.slice(-8).toUpperCase(), 40),
    customerName: clampStr(data.customerName, 120),
    companyName: clampStr(data.companyName || '', 150),
    contactPerson: clampStr(data.contactPerson || data.customerName, 120),
    mobileNumber: clampStr(data.mobileNumber, 30),
    whatsappNumber: clampStr(data.whatsappNumber || data.mobileNumber, 30),
    email: clampStr(data.email || '', 160),
    address: clampStr(data.address || '', 300),
    businessCategory: clampStr(data.businessCategory || '', 100),
    requirements: clampStr(data.requirements || '', 1000),
    remarks: clampStr(data.remarks || '', 1000),
    assignedStaffId: isUpdate
      ? (actor.role === 'ADMIN' ? (data.assignedStaffId || existingCustomer!.assignedStaffId) : existingCustomer!.assignedStaffId)
      : (actor.role === 'ADMIN' ? (data.assignedStaffId || actor.uid) : actor.uid),
    assignedStaffName: clampStr(
      data.assignedStaffName || existingCustomer?.assignedStaffName || actor.displayName,
      100
    ),
    firstContactDate: clampStr(
      data.firstContactDate || existingCustomer?.firstContactDate || new Date().toISOString().slice(0, 10),
      30
    ),
    lastContactDate: clampStr(data.lastContactDate || new Date().toISOString().slice(0, 10), 30),
    customerStatus: data.customerStatus || existingCustomer?.customerStatus || 'Lead',
    ...(data.businessCardImageUrl || existingCustomer?.businessCardImageUrl
      ? { businessCardImageUrl: clampStr(data.businessCardImageUrl || existingCustomer?.businessCardImageUrl, 120000) }
      : {}),
    createdBy: existingCustomer?.createdBy || actor.uid,
    updatedBy: actor.uid,
    createdAt: existingCustomer?.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isUpdate) {
      await updateDoc(doc(db, 'customers', id), payload);
    } else {
      await setDoc(doc(db, 'customers', id), payload);
    }
    await logAudit({
      entityType: 'customer',
      entityId: id,
      action: isUpdate ? 'UPDATE' : 'CREATE',
      actorUid: actor.uid,
      actorName: actor.displayName,
      summary: `${isUpdate ? 'Updated' : 'Created'} customer ${payload.customerName} (${payload.companyName || 'No Company'})`,
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.CREATE, `customers/${id}`);
  }
}

export async function deleteCustomerAdminOnly(customer: Customer, actor: StaffMember): Promise<void> {
  if (actor.role !== 'ADMIN') {
    throw new Error('Only administrators can delete customer records.');
  }
  try {
    await deleteDoc(doc(db, 'customers', customer.id));
    await logAudit({
      entityType: 'customer',
      entityId: customer.id,
      action: 'DELETE',
      actorUid: actor.uid,
      actorName: actor.displayName,
      summary: `Admin deleted customer ${customer.customerName} (${customer.mobileNumber})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `customers/${customer.id}`);
  }
}

export async function saveCallRecord(
  data: Omit<CallRecord, 'id' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>,
  actor: StaffMember,
  existingCall?: CallRecord
): Promise<string> {
  const id = existingCall?.id || cleanId('call');
  const isUpdate = Boolean(existingCall);

  const payload = {
    dedupeKey: clampStr(
      data.dedupeKey || existingCall?.dedupeKey || `${data.callSource}_${normalizePhone(data.phoneNumber)}_${data.callDate}_${data.callTime}`,
      160
    ),
    customerId: clampStr(data.customerId || existingCall?.customerId || '', 128),
    customerName: clampStr(data.customerName, 120),
    companyName: clampStr(data.companyName || '', 150),
    contactPerson: clampStr(data.contactPerson || '', 120),
    phoneNumber: clampStr(data.phoneNumber, 30),
    businessType: clampStr(data.businessType || '', 100),
    direction: data.direction,
    callSource: data.callSource,
    simSlot: clampStr(data.simSlot || data.callSource, 30),
    simCompanyLabel: clampStr(data.simCompanyLabel || '', 60),
    callDate: clampStr(data.callDate, 20),
    callTime: clampStr(data.callTime, 20),
    durationSeconds: Math.max(0, Math.min(86400, Math.round(Number(data.durationSeconds) || 0))),
    staffId: isUpdate
      ? (actor.role === 'ADMIN' ? data.staffId : existingCall!.staffId)
      : (actor.role === 'ADMIN' ? (data.staffId || actor.uid) : actor.uid),
    staffName: clampStr(data.staffName || actor.displayName, 100),
    requirements: clampStr(data.requirements || '', 1000),
    remarks: clampStr(data.remarks || '', 1000),
    callStatus: data.callStatus,
    followUpDate: clampStr(data.followUpDate || '', 30),
    createdBy: existingCall?.createdBy || actor.uid,
    updatedBy: actor.uid,
    createdAt: existingCall?.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isUpdate) {
      await updateDoc(doc(db, 'calls', id), payload);
    } else {
      await setDoc(doc(db, 'calls', id), payload);
    }
    await logAudit({
      entityType: 'call',
      entityId: id,
      action: isUpdate ? 'UPDATE' : 'CREATE',
      actorUid: actor.uid,
      actorName: actor.displayName,
      summary: `${isUpdate ? 'Updated' : 'Logged'} ${payload.callSource} ${payload.direction} call for ${payload.customerName} (${payload.callStatus})`,
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.CREATE, `calls/${id}`);
  }
}

export async function saveVisitRecord(
  data: Omit<VisitRecord, 'id' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>,
  actor: StaffMember,
  existingVisit?: VisitRecord
): Promise<string> {
  const id = existingVisit?.id || cleanId('visit');
  const isUpdate = Boolean(existingVisit);

  const payload = {
    customerId: clampStr(data.customerId || existingVisit?.customerId || '', 128),
    customerName: clampStr(data.customerName, 120),
    companyName: clampStr(data.companyName || '', 150),
    contactPerson: clampStr(data.contactPerson || '', 120),
    visitDate: clampStr(data.visitDate, 20),
    visitTime: clampStr(data.visitTime, 20),
    location: clampStr(data.location, 250),
    staffId: isUpdate
      ? (actor.role === 'ADMIN' ? data.staffId : existingVisit!.staffId)
      : (actor.role === 'ADMIN' ? (data.staffId || actor.uid) : actor.uid),
    staffName: clampStr(data.staffName || actor.displayName, 100),
    businessRequirement: clampStr(data.businessRequirement || '', 1000),
    discussionDetails: clampStr(data.discussionDetails || '', 2000),
    visitResult: data.visitResult,
    nextFollowUpDate: clampStr(data.nextFollowUpDate || '', 30),
    remarks: clampStr(data.remarks || '', 1000),
    ...(data.photoUrl || existingVisit?.photoUrl
      ? { photoUrl: clampStr(data.photoUrl || existingVisit?.photoUrl, 120000) }
      : {}),
    createdBy: existingVisit?.createdBy || actor.uid,
    updatedBy: actor.uid,
    createdAt: existingVisit?.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isUpdate) {
      await updateDoc(doc(db, 'visits', id), payload);
    } else {
      await setDoc(doc(db, 'visits', id), payload);
    }
    await logAudit({
      entityType: 'visit',
      entityId: id,
      action: isUpdate ? 'UPDATE' : 'CREATE',
      actorUid: actor.uid,
      actorName: actor.displayName,
      summary: `${isUpdate ? 'Updated' : 'Recorded'} visit to ${payload.customerName} (${payload.location})`,
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.CREATE, `visits/${id}`);
  }
}

export async function saveFollowUp(
  data: Omit<FollowUp, 'id' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>,
  actor: StaffMember,
  existingFollowUp?: FollowUp
): Promise<string> {
  const id = existingFollowUp?.id || cleanId('fu');
  const isUpdate = Boolean(existingFollowUp);

  const payload = {
    customerId: clampStr(data.customerId || existingFollowUp?.customerId || '', 128),
    customerName: clampStr(data.customerName, 120),
    companyName: clampStr(data.companyName || '', 150),
    phoneNumber: clampStr(data.phoneNumber || '', 30),
    followUpDate: clampStr(data.followUpDate, 20),
    followUpTime: clampStr(data.followUpTime, 20),
    reminderEnabled: Boolean(data.reminderEnabled),
    staffId: isUpdate
      ? (actor.role === 'ADMIN' ? data.staffId : existingFollowUp!.staffId)
      : (actor.role === 'ADMIN' ? (data.staffId || actor.uid) : actor.uid),
    staffName: clampStr(data.staffName || actor.displayName, 100),
    description: clampStr(data.description, 1000),
    status: data.status,
    createdBy: existingFollowUp?.createdBy || actor.uid,
    updatedBy: actor.uid,
    createdAt: existingFollowUp?.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isUpdate) {
      await updateDoc(doc(db, 'followups', id), payload);
    } else {
      await setDoc(doc(db, 'followups', id), payload);
    }
    await logAudit({
      entityType: 'followup',
      entityId: id,
      action: isUpdate ? 'UPDATE' : 'CREATE',
      actorUid: actor.uid,
      actorName: actor.displayName,
      summary: `${isUpdate ? 'Updated' : 'Scheduled'} follow-up for ${payload.customerName} (${payload.status})`,
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.CREATE, `followups/${id}`);
  }
}

export async function saveBusinessDeal(
  data: Omit<BusinessDeal, 'id' | 'createdBy' | 'updatedBy' | 'createdAt' | 'updatedAt'>,
  actor: StaffMember,
  existingDeal?: BusinessDeal
): Promise<string> {
  const id = existingDeal?.id || cleanId('deal');
  const isUpdate = Boolean(existingDeal);

  const payload = {
    customerId: clampStr(data.customerId || existingDeal?.customerId || '', 128),
    customerName: clampStr(data.customerName, 120),
    companyName: clampStr(data.companyName || '', 150),
    contactNumber: clampStr(data.contactNumber || '', 30),
    productRequirements: clampStr(data.productRequirements, 1000),
    stage: data.stage,
    businessValue: Math.max(0, Number(data.businessValue) || 0),
    currency: clampStr(data.currency || 'USD', 10),
    staffId: isUpdate
      ? (actor.role === 'ADMIN' ? data.staffId : existingDeal!.staffId)
      : (actor.role === 'ADMIN' ? (data.staffId || actor.uid) : actor.uid),
    staffName: clampStr(data.staffName || actor.displayName, 100),
    dealDate: clampStr(data.dealDate, 20),
    notes: clampStr(data.notes || '', 1000),
    createdBy: existingDeal?.createdBy || actor.uid,
    updatedBy: actor.uid,
    createdAt: existingDeal?.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isUpdate) {
      await updateDoc(doc(db, 'deals', id), payload);
    } else {
      await setDoc(doc(db, 'deals', id), payload);
    }
    await logAudit({
      entityType: 'deal',
      entityId: id,
      action: isUpdate ? 'UPDATE' : 'CREATE',
      actorUid: actor.uid,
      actorName: actor.displayName,
      summary: `${isUpdate ? 'Updated' : 'Recorded'} deal for ${payload.customerName} — Stage: ${payload.stage}`,
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, isUpdate ? OperationType.UPDATE : OperationType.CREATE, `deals/${id}`);
  }
}

export async function saveSettingsAdmin(
  settings: Partial<AppSettings>,
  actor: StaffMember,
  existingSettings: AppSettings | null
): Promise<void> {
  if (actor.role !== 'ADMIN') throw new Error('Only administrators can update settings.');
  const payload = {
    companyName: clampStr(settings.companyName || existingSettings?.companyName || 'Call CRM', 150),
    companyPhone: clampStr(settings.companyPhone ?? existingSettings?.companyPhone ?? '', 40),
    companyEmail: clampStr(settings.companyEmail ?? existingSettings?.companyEmail ?? '', 160),
    companyAddress: clampStr(settings.companyAddress ?? existingSettings?.companyAddress ?? '', 300),
    companyLogoUrl: clampStr(settings.companyLogoUrl ?? existingSettings?.companyLogoUrl ?? '', 120000),
    sim1Label: clampStr(settings.sim1Label || existingSettings?.sim1Label || 'CMG', 60),
    sim2Label: clampStr(settings.sim2Label || existingSettings?.sim2Label || 'JE', 60),
    threeCxEnabled: settings.threeCxEnabled ?? existingSettings?.threeCxEnabled ?? true,
    threeCxServerUrl: clampStr(settings.threeCxServerUrl ?? existingSettings?.threeCxServerUrl ?? '', 300),
    threeCxWebhookSecretConfigured: settings.threeCxWebhookSecretConfigured ?? false,
    whatsappAccounts: settings.whatsappAccounts || existingSettings?.whatsappAccounts || DEFAULT_SETTINGS.whatsappAccounts,
    businessCategories: (settings.businessCategories || existingSettings?.businessCategories || DEFAULT_SETTINGS.businessCategories).slice(0, 40),
    notificationsEnabled: settings.notificationsEnabled ?? existingSettings?.notificationsEnabled ?? true,
    updatedBy: actor.uid,
    createdAt: existingSettings?.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingSettings) {
      await updateDoc(doc(db, 'settings', 'global'), payload);
    } else {
      await setDoc(doc(db, 'settings', 'global'), payload);
    }
    await logAudit({
      entityType: 'settings',
      entityId: 'global',
      action: 'UPDATE',
      actorUid: actor.uid,
      actorName: actor.displayName,
      summary: `Updated global CRM settings (SIM 1: ${payload.sim1Label}, SIM 2: ${payload.sim2Label})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/global');
  }
}

export async function saveWhatsAppTemplateAdmin(
  tpl: Omit<WhatsAppTemplate, 'createdAt' | 'updatedAt' | 'updatedBy'>,
  actor: StaffMember,
  existingTpl?: WhatsAppTemplate
): Promise<void> {
  if (actor.role !== 'ADMIN') throw new Error('Only administrators can manage WhatsApp templates.');
  const id = existingTpl?.id || tpl.id || cleanId('tpl');
  const payload = {
    name: clampStr(tpl.name, 80),
    category: tpl.category,
    body: clampStr(tpl.body, 2000),
    isActive: Boolean(tpl.isActive),
    updatedBy: actor.uid,
    createdAt: existingTpl?.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    if (existingTpl) {
      await updateDoc(doc(db, 'whatsapp_templates', id), payload);
    } else {
      await setDoc(doc(db, 'whatsapp_templates', id), payload);
    }
    await logAudit({
      entityType: 'whatsapp_template',
      entityId: id,
      action: existingTpl ? 'UPDATE' : 'CREATE',
      actorUid: actor.uid,
      actorName: actor.displayName,
      summary: `${existingTpl ? 'Updated' : 'Created'} WhatsApp template ${payload.name}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `whatsapp_templates/${id}`);
  }
}

export async function inviteStaffAdmin(
  invite: Omit<StaffInvite, 'id' | 'createdBy'>,
  actor: StaffMember
): Promise<void> {
  if (actor.role !== 'ADMIN') throw new Error('Only administrators can invite staff.');
  const emailLower = invite.email.trim().toLowerCase();
  try {
    await setDoc(doc(db, 'staff_invites', emailLower), {
      email: clampStr(emailLower, 160),
      displayName: clampStr(invite.displayName, 100),
      role: invite.role,
      extension3cx: clampStr(invite.extension3cx || '', 20),
      phone: clampStr(invite.phone || '', 30),
      active: Boolean(invite.active),
      canExport: Boolean(invite.canExport),
      canImport: Boolean(invite.canImport),
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logAudit({
      entityType: 'staff_invite',
      entityId: emailLower,
      action: 'CREATE',
      actorUid: actor.uid,
      actorName: actor.displayName,
      summary: `Invited staff member ${invite.displayName} (${emailLower}) as ${invite.role}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `staff_invites/${emailLower}`);
  }
}

export async function updateStaffMemberAdmin(
  staff: StaffMember,
  updates: Partial<StaffMember>,
  actor: StaffMember
): Promise<void> {
  if (actor.role !== 'ADMIN') throw new Error('Only administrators can update staff accounts.');
  try {
    await updateDoc(doc(db, 'staff', staff.id), {
      uid: staff.uid,
      email: staff.email,
      displayName: clampStr(updates.displayName ?? staff.displayName, 100),
      role: updates.role ?? staff.role,
      extension3cx: clampStr(updates.extension3cx ?? staff.extension3cx ?? '', 20),
      phone: clampStr(updates.phone ?? staff.phone ?? '', 30),
      active: updates.active ?? staff.active,
      canExport: updates.canExport ?? staff.canExport ?? true,
      canImport: updates.canImport ?? staff.canImport ?? false,
      createdAt: staff.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logAudit({
      entityType: 'staff',
      entityId: staff.id,
      action: 'UPDATE',
      actorUid: actor.uid,
      actorName: actor.displayName,
      summary: `Updated staff account ${staff.displayName} (active=${updates.active ?? staff.active})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `staff/${staff.id}`);
  }
}

export function formatTimestamp(ts: unknown): string {
  if (!ts) return '—';
  if (ts instanceof Timestamp) {
    return ts.toDate().toLocaleString();
  }
  if (typeof ts === 'object' && ts !== null && 'seconds' in ts) {
    return new Date((ts as { seconds: number }).seconds * 1000).toLocaleString();
  }
  return String(ts);
}
