import { Timestamp } from 'firebase/firestore';

export type UserRole = 'ADMIN' | 'STAFF';

export type CallDirection = 'INCOMING' | 'OUTGOING' | 'MISSED';
export type CallSource = 'SIM 1' | 'SIM 2' | '3CX' | 'MANUAL';
export type CallStatus =
  | 'Positive'
  | 'Negative'
  | 'Follow-up Required'
  | 'Closed Business'
  | 'No Answer'
  | 'Missed Call';

export type VisitResult =
  | 'Positive'
  | 'Negative'
  | 'Follow-up Required'
  | 'Closed Business';

export type FollowUpStatus = 'Pending' | 'Completed' | 'Postponed' | 'Cancelled';
export type DealStage = 'New Opportunity' | 'Positive' | 'Negative' | 'Closed Business';
export type CustomerStatus =
  | 'Lead'
  | 'Active'
  | 'Positive'
  | 'Negative'
  | 'Closed Business'
  | 'Inactive';

export type WhatsAppTemplateCategory =
  | 'Welcome Message'
  | 'Live Price Message'
  | 'Product Information'
  | 'Location Details'
  | 'Follow-up Message'
  | 'Custom Message';

export type DateFilterMode = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'CUSTOM' | 'ALL_TIME';

export interface StaffMember {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  extension3cx?: string;
  phone?: string;
  active: boolean;
  canExport?: boolean;
  canImport?: boolean;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface StaffInvite {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  extension3cx?: string;
  phone?: string;
  active: boolean;
  canExport?: boolean;
  canImport?: boolean;
  createdBy: string;
}

export interface Company {
  id: string;
  name: string;
  businessCategory?: string;
  phone?: string;
  email?: string;
  address?: string;
  createdBy: string;
  updatedBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface Customer {
  id: string;
  customerIdCode?: string;
  customerName: string;
  companyName?: string;
  contactPerson?: string;
  mobileNumber: string;
  whatsappNumber?: string;
  email?: string;
  address?: string;
  businessCategory?: string;
  requirements?: string;
  remarks?: string;
  assignedStaffId: string;
  assignedStaffName: string;
  firstContactDate?: string;
  lastContactDate?: string;
  customerStatus: CustomerStatus;
  businessCardImageUrl?: string;
  createdBy: string;
  updatedBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface CallRecord {
  id: string;
  dedupeKey?: string;
  customerId?: string;
  customerName: string;
  companyName?: string;
  contactPerson?: string;
  phoneNumber: string;
  businessType?: string;
  direction: CallDirection;
  callSource: CallSource;
  simSlot?: string;
  simCompanyLabel?: string;
  callDate: string;
  callTime: string;
  durationSeconds: number;
  staffId: string;
  staffName: string;
  requirements?: string;
  remarks?: string;
  callStatus: CallStatus;
  followUpDate?: string;
  createdBy: string;
  updatedBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface VisitRecord {
  id: string;
  customerId?: string;
  customerName: string;
  companyName?: string;
  contactPerson?: string;
  visitDate: string;
  visitTime: string;
  location: string;
  staffId: string;
  staffName: string;
  businessRequirement?: string;
  discussionDetails?: string;
  visitResult: VisitResult;
  nextFollowUpDate?: string;
  remarks?: string;
  photoUrl?: string;
  createdBy: string;
  updatedBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface FollowUp {
  id: string;
  customerId?: string;
  customerName: string;
  companyName?: string;
  phoneNumber?: string;
  followUpDate: string;
  followUpTime: string;
  reminderEnabled: boolean;
  staffId: string;
  staffName: string;
  description: string;
  status: FollowUpStatus;
  createdBy: string;
  updatedBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface BusinessDeal {
  id: string;
  customerId?: string;
  customerName: string;
  companyName?: string;
  contactNumber?: string;
  productRequirements: string;
  stage: DealStage;
  businessValue: number;
  currency?: string;
  staffId: string;
  staffName: string;
  dealDate: string;
  notes?: string;
  createdBy: string;
  updatedBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface WhatsAppAccountConfig {
  id: 'JE' | 'RNLMVL_WP' | 'CMG_WP';
  label: string;
  appType: 'Regular WhatsApp' | 'WhatsApp Business';
  packageName: string;
  phoneNumber: string;
  available: boolean;
}

export interface WhatsAppTemplate {
  id: string;
  name: string;
  category: WhatsAppTemplateCategory;
  body: string;
  isActive: boolean;
  updatedBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface AppSettings {
  id: string;
  companyName: string;
  companyPhone?: string;
  companyEmail?: string;
  companyAddress?: string;
  companyLogoUrl?: string;
  sim1Label: string;
  sim2Label: string;
  threeCxEnabled: boolean;
  threeCxServerUrl?: string;
  threeCxWebhookSecretConfigured?: boolean;
  whatsappAccounts: WhatsAppAccountConfig[];
  businessCategories: string[];
  notificationsEnabled: boolean;
  updatedBy: string;
  createdAt?: Timestamp | unknown;
  updatedAt?: Timestamp | unknown;
}

export interface AuditLog {
  id: string;
  entityType: string;
  entityId: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'IMPORT' | 'BACKUP';
  actorUid: string;
  actorName: string;
  summary: string;
  changes?: string;
  createdAt?: Timestamp | unknown;
}

export interface ThreeCxQueuedCall {
  dedupeKey: string;
  phoneNumber: string;
  direction: CallDirection;
  callDate: string;
  callTime: string;
  durationSeconds: number;
  callStatus: CallStatus;
  extension: string;
  callerDisplayName?: string;
  receivedAt: string;
}

export interface CallPreviewDraft {
  id?: string;
  dedupeKey?: string;
  customerId?: string;
  phoneNumber: string;
  customerName: string;
  companyName: string;
  contactPerson: string;
  businessType: string;
  requirements: string;
  remarks: string;
  callStatus: CallStatus;
  followUpDate: string;
  staffId: string;
  staffName: string;
  callSource: CallSource;
  direction: CallDirection;
  callDate: string;
  callTime: string;
  durationSeconds: number;
  suggestedPreviousCompany?: string;
}
