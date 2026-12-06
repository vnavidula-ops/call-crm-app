package com.callcrm.app.model

import com.google.firebase.Timestamp

data class StaffMember(
    val id: String = "",
    val uid: String = "",
    val email: String = "",
    val displayName: String = "",
    val role: String = "STAFF", // ADMIN or STAFF
    val extension3cx: String = "",
    val phone: String = "",
    val active: Boolean = true,
    val canExport: Boolean = true,
    val canImport: Boolean = false
)

data class Company(
    val id: String = "",
    val name: String = "",
    val businessCategory: String = "",
    val phone: String = "",
    val email: String = "",
    val address: String = ""
)

data class Customer(
    val id: String = "",
    val customerIdCode: String = "",
    val customerName: String = "",
    val companyName: String = "",
    val contactPerson: String = "",
    val mobileNumber: String = "",
    val whatsappNumber: String = "",
    val email: String = "",
    val address: String = "",
    val businessCategory: String = "",
    val requirements: String = "",
    val remarks: String = "",
    val assignedStaffId: String = "",
    val assignedStaffName: String = "",
    val firstContactDate: String = "",
    val lastContactDate: String = "",
    val customerStatus: String = "Lead",
    val businessCardImageUrl: String = ""
)

data class CallRecord(
    val id: String = "",
    val dedupeKey: String = "",
    val customerId: String = "",
    val customerName: String = "",
    val companyName: String = "",
    val contactPerson: String = "",
    val phoneNumber: String = "",
    val businessType: String = "",
    val direction: String = "INCOMING", // INCOMING, OUTGOING, MISSED
    val callSource: String = "SIM 1",   // SIM 1, SIM 2, 3CX, MANUAL
    val simSlot: String = "SIM 1",
    val simCompanyLabel: String = "CMG",
    val callDate: String = "",
    val callTime: String = "",
    val durationSeconds: Int = 0,
    val staffId: String = "",
    val staffName: String = "",
    val requirements: String = "",
    val remarks: String = "",
    val callStatus: String = "Follow-up Required",
    val followUpDate: String = ""
)

data class VisitRecord(
    val id: String = "",
    val customerId: String = "",
    val customerName: String = "",
    val companyName: String = "",
    val contactPerson: String = "",
    val visitDate: String = "",
    val visitTime: String = "",
    val location: String = "",
    val staffId: String = "",
    val staffName: String = "",
    val businessRequirement: String = "",
    val discussionDetails: String = "",
    val visitResult: String = "Positive",
    val nextFollowUpDate: String = "",
    val remarks: String = "",
    val photoUrl: String = ""
)

data class FollowUp(
    val id: String = "",
    val customerId: String = "",
    val customerName: String = "",
    val companyName: String = "",
    val phoneNumber: String = "",
    val followUpDate: String = "",
    val followUpTime: String = "",
    val reminderEnabled: Boolean = true,
    val staffId: String = "",
    val staffName: String = "",
    val description: String = "",
    val status: String = "Pending" // Pending, Completed, Postponed, Cancelled
)

data class BusinessDeal(
    val id: String = "",
    val customerId: String = "",
    val customerName: String = "",
    val companyName: String = "",
    val contactNumber: String = "",
    val productRequirements: String = "",
    val stage: String = "New Opportunity", // New Opportunity, Positive, Negative, Closed Business
    val businessValue: Double = 0.0,
    val currency: String = "USD",
    val staffId: String = "",
    val staffName: String = "",
    val dealDate: String = "",
    val notes: String = ""
)

data class WhatsAppAccount(
    val id: String,
    val label: String,
    val appType: String,
    val packageName: String,
    val available: Boolean = true
)

data class WhatsAppTemplate(
    val id: String = "",
    val name: String = "",
    val category: String = "Welcome Message",
    val body: String = "",
    val isActive: Boolean = true
)

data class AppSettings(
    val companyName: String = "Call CRM",
    val companyPhone: String = "",
    val companyEmail: String = "",
    val companyAddress: String = "",
    val sim1Label: String = "CMG",
    val sim2Label: String = "JE",
    val threeCxEnabled: Boolean = true,
    val threeCxServerUrl: String = "",
    val notificationsEnabled: Boolean = true
)

data class CallPreviewDraft(
    val dedupeKey: String = "",
    val customerId: String = "",
    val phoneNumber: String = "",
    val customerName: String = "",
    val companyName: String = "",
    val contactPerson: String = "",
    val businessType: String = "",
    val requirements: String = "",
    val remarks: String = "",
    val callStatus: String = "Follow-up Required",
    val followUpDate: String = "",
    val staffId: String = "",
    val staffName: String = "",
    val callSource: String = "SIM 1",
    val direction: String = "INCOMING",
    val callDate: String = "",
    val callTime: String = "",
    val durationSeconds: Int = 0,
    val suggestedPreviousCompany: String = ""
)
