package com.callcrm.app.data

import android.content.Context
import android.util.Log
import com.callcrm.app.CallCrmApplication
import com.callcrm.app.model.*
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class FirestoreRepository(appContext: Context) {
    private val firebaseApp = CallCrmApplication.firebaseApp(appContext)
    val auth: FirebaseAuth = FirebaseAuth.getInstance(firebaseApp)
    val db: FirebaseFirestore =
        FirebaseFirestore.getInstance(firebaseApp, CallCrmApplication.FIRESTORE_DATABASE_ID)

    companion object {
        private const val TAG = "CallCRM"
        val VALID_CALL_STATUSES = listOf(
            "Positive", "Negative", "Follow-up Required",
            "Closed Business", "No Answer", "Missed Call"
        )
    }

    private fun todayDate(): String =
        SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

    private fun genId(prefix: String): String =
        "${prefix}_${System.currentTimeMillis()}_${(1000..9999).random()}"

    fun normalizePhone(phone: String): String =
        phone.replace(Regex("[^\\d+]"), "").trim()

    suspend fun getCurrentStaffProfile(): StaffMember? {
        val user = auth.currentUser ?: return null
        val snap = db.collection("staff").document(user.uid).get().await()
        if (snap.exists()) {
            return snap.toObject(StaffMember::class.java)?.copy(id = snap.id)
        }
        val email = user.email?.trim()?.lowercase(Locale.US) ?: return null
        val invite = db.collection("staff_invites").document(email).get().await()
        if (invite.exists()) {
            val payload = hashMapOf(
                "uid" to user.uid,
                "email" to email,
                "displayName" to (invite.getString("displayName") ?: email),
                "role" to "STAFF",
                "extension3cx" to (invite.getString("extension3cx") ?: ""),
                "phone" to (invite.getString("phone") ?: ""),
                "active" to (invite.getBoolean("active") ?: true),
                "canExport" to (invite.getBoolean("canExport") ?: true),
                "canImport" to (invite.getBoolean("canImport") ?: false),
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            db.collection("staff").document(user.uid).set(payload).await()
            return StaffMember(
                id = user.uid,
                uid = user.uid,
                email = email,
                displayName = payload["displayName"] as String,
                role = "STAFF",
                active = true
            )
        }
        return null
    }

    suspend fun lookupCustomerByPhone(phoneNumber: String, staff: StaffMember): Customer? {
        val norm = normalizePhone(phoneNumber)
        if (norm.isEmpty()) return null
        val customers = fetchCustomers(staff)
        return customers.firstOrNull {
            normalizePhone(it.mobileNumber) == norm || normalizePhone(it.whatsappNumber) == norm
        }
    }

    // ---------- Query builders (same scoping as the web app so Firestore rules pass) ----------
    private fun customersQuery(staff: StaffMember): Query =
        if (staff.role == "ADMIN") db.collection("customers").orderBy("updatedAt", Query.Direction.DESCENDING).limit(250)
        else db.collection("customers").whereEqualTo("assignedStaffId", staff.uid).limit(250)

    private fun callsQuery(staff: StaffMember): Query =
        if (staff.role == "ADMIN") db.collection("calls").orderBy("updatedAt", Query.Direction.DESCENDING).limit(300)
        else db.collection("calls").whereEqualTo("staffId", staff.uid).limit(300)

    private fun visitsQuery(staff: StaffMember): Query =
        if (staff.role == "ADMIN") db.collection("visits").orderBy("updatedAt", Query.Direction.DESCENDING).limit(250)
        else db.collection("visits").whereEqualTo("staffId", staff.uid).limit(250)

    private fun followUpsQuery(staff: StaffMember): Query =
        if (staff.role == "ADMIN") db.collection("followups").orderBy("followUpDate", Query.Direction.ASCENDING).limit(250)
        else db.collection("followups").whereEqualTo("staffId", staff.uid).limit(250)

    private fun dealsQuery(staff: StaffMember): Query =
        if (staff.role == "ADMIN") db.collection("deals").orderBy("updatedAt", Query.Direction.DESCENDING).limit(250)
        else db.collection("deals").whereEqualTo("staffId", staff.uid).limit(250)

    private fun companiesQuery(staff: StaffMember): Query =
        if (staff.role == "ADMIN") db.collection("companies").limit(200)
        else db.collection("companies").whereEqualTo("createdBy", staff.uid).limit(200)

    private fun templatesQuery(staff: StaffMember): Query =
        if (staff.role == "ADMIN") db.collection("whatsapp_templates").limit(50)
        else db.collection("whatsapp_templates").whereEqualTo("isActive", true).limit(50)

    // ---------- LIVE listeners: web and APK always show the same data in real time ----------
    private fun <T> observe(query: Query, mapper: (DocumentSnapshot) -> T?): Flow<List<T>> = callbackFlow {
        val registration = query.addSnapshotListener { snap, err ->
            if (err != null) {
                Log.e(TAG, "Live listener error: ${err.message}", err)
                return@addSnapshotListener
            }
            if (snap != null) trySend(snap.documents.mapNotNull(mapper))
        }
        awaitClose { registration.remove() }
    }

    fun observeCustomers(staff: StaffMember): Flow<List<Customer>> =
        observe(customersQuery(staff)) { it.toObject(Customer::class.java)?.copy(id = it.id) }

    fun observeCalls(staff: StaffMember): Flow<List<CallRecord>> =
        observe(callsQuery(staff)) { it.toObject(CallRecord::class.java)?.copy(id = it.id) }

    fun observeVisits(staff: StaffMember): Flow<List<VisitRecord>> =
        observe(visitsQuery(staff)) { it.toObject(VisitRecord::class.java)?.copy(id = it.id) }

    fun observeFollowUps(staff: StaffMember): Flow<List<FollowUp>> =
        observe(followUpsQuery(staff)) { it.toObject(FollowUp::class.java)?.copy(id = it.id) }

    fun observeDeals(staff: StaffMember): Flow<List<BusinessDeal>> =
        observe(dealsQuery(staff)) { it.toObject(BusinessDeal::class.java)?.copy(id = it.id) }

    fun observeCompanies(staff: StaffMember): Flow<List<Company>> =
        observe(companiesQuery(staff)) { it.toObject(Company::class.java)?.copy(id = it.id) }

    fun observeTemplates(staff: StaffMember): Flow<List<WhatsAppTemplate>> =
        observe(templatesQuery(staff)) { it.toObject(WhatsAppTemplate::class.java)?.copy(id = it.id) }

    fun observeSettings(): Flow<AppSettings> = callbackFlow {
        val registration = db.collection("settings").document("global").addSnapshotListener { snap, err ->
            if (err != null) {
                Log.e(TAG, "Settings listener error: ${err.message}", err)
                return@addSnapshotListener
            }
            trySend(snap?.toObject(AppSettings::class.java) ?: AppSettings())
        }
        awaitClose { registration.remove() }
    }

    suspend fun fetchCustomers(staff: StaffMember): List<Customer> {
        val query = if (staff.role == "ADMIN") {
            db.collection("customers").orderBy("updatedAt", Query.Direction.DESCENDING).limit(250)
        } else {
            db.collection("customers").whereEqualTo("assignedStaffId", staff.uid).limit(250)
        }
        return query.get().await().documents.mapNotNull { doc ->
            doc.toObject(Customer::class.java)?.copy(id = doc.id)
        }
    }

    suspend fun fetchCalls(staff: StaffMember): List<CallRecord> {
        val query = if (staff.role == "ADMIN") {
            db.collection("calls").orderBy("updatedAt", Query.Direction.DESCENDING).limit(300)
        } else {
            db.collection("calls").whereEqualTo("staffId", staff.uid).limit(300)
        }
        return query.get().await().documents.mapNotNull { doc ->
            doc.toObject(CallRecord::class.java)?.copy(id = doc.id)
        }
    }

    suspend fun fetchVisits(staff: StaffMember): List<VisitRecord> {
        val query = if (staff.role == "ADMIN") {
            db.collection("visits").orderBy("updatedAt", Query.Direction.DESCENDING).limit(250)
        } else {
            db.collection("visits").whereEqualTo("staffId", staff.uid).limit(250)
        }
        return query.get().await().documents.mapNotNull { doc ->
            doc.toObject(VisitRecord::class.java)?.copy(id = doc.id)
        }
    }

    suspend fun fetchFollowUps(staff: StaffMember): List<FollowUp> {
        val query = if (staff.role == "ADMIN") {
            db.collection("followups").orderBy("followUpDate", Query.Direction.ASCENDING).limit(250)
        } else {
            db.collection("followups").whereEqualTo("staffId", staff.uid).limit(250)
        }
        return query.get().await().documents.mapNotNull { doc ->
            doc.toObject(FollowUp::class.java)?.copy(id = doc.id)
        }
    }

    suspend fun fetchDeals(staff: StaffMember): List<BusinessDeal> {
        val query = if (staff.role == "ADMIN") {
            db.collection("deals").orderBy("updatedAt", Query.Direction.DESCENDING).limit(250)
        } else {
            db.collection("deals").whereEqualTo("staffId", staff.uid).limit(250)
        }
        return query.get().await().documents.mapNotNull { doc ->
            doc.toObject(BusinessDeal::class.java)?.copy(id = doc.id)
        }
    }

    suspend fun fetchCompanies(staff: StaffMember): List<Company> {
        return companiesQuery(staff).get().await().documents.mapNotNull { doc ->
            doc.toObject(Company::class.java)?.copy(id = doc.id)
        }
    }

    suspend fun fetchSettings(): AppSettings {
        val snap = db.collection("settings").document("global").get().await()
        return snap.toObject(AppSettings::class.java) ?: AppSettings()
    }

    suspend fun fetchWhatsAppTemplates(staff: StaffMember): List<WhatsAppTemplate> {
        return templatesQuery(staff).get().await().documents.mapNotNull { doc ->
            doc.toObject(WhatsAppTemplate::class.java)?.copy(id = doc.id)
        }
    }

    suspend fun saveReviewedCallAndCustomer(
        rawDraft: CallPreviewDraft,
        actor: StaffMember,
        settings: AppSettings,
        knownCompanyNames: List<String> = emptyList()
    ) {
        // Firestore rules only accept these exact status values; never send anything else.
        val draft = rawDraft.copy(
            callStatus = if (rawDraft.callStatus in VALID_CALL_STATUSES) rawDraft.callStatus else "Follow-up Required"
        )
        // Deduplicate by dedupeKey to prevent duplicate 3CX or dual-source call records
        if (draft.dedupeKey.isNotBlank()) {
            val existing = fetchCalls(actor).any { it.dedupeKey == draft.dedupeKey }
            if (existing) return
        }

        val companyAlreadyExists = knownCompanyNames.any { it.equals(draft.companyName.trim(), ignoreCase = true) }
        if (draft.companyName.isNotBlank() && !companyAlreadyExists) {
            val cmpId = genId("cmp")
            db.collection("companies").document(cmpId).set(
                hashMapOf(
                    "name" to draft.companyName.take(150),
                    "businessCategory" to draft.businessType.take(100),
                    "createdBy" to actor.uid,
                    "updatedBy" to actor.uid,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
        }

        val customerId = draft.customerId.ifBlank { genId("cust") }
        val isNewCustomer = draft.customerId.isBlank()
        val today = draft.callDate.ifBlank { todayDate() }
        val customerStatus = when (draft.callStatus) {
            "Closed Business" -> "Closed Business"
            "Positive" -> "Positive"
            "Negative" -> "Negative"
            else -> "Active"
        }
        // Fields a normal staff member is allowed to change on an EXISTING customer
        // (assignedStaffId / assignedStaffName must not be sent on update - Firestore rules block it).
        val customerPayload = hashMapOf<String, Any>(
            "customerName" to draft.customerName.take(120),
            "companyName" to draft.companyName.take(150),
            "contactPerson" to draft.contactPerson.ifBlank { draft.customerName }.take(120),
            "mobileNumber" to draft.phoneNumber.take(30),
            "businessCategory" to draft.businessType.take(100),
            "requirements" to draft.requirements.take(1000),
            "remarks" to draft.remarks.take(1000),
            "lastContactDate" to today,
            "customerStatus" to customerStatus,
            "updatedBy" to actor.uid,
            "updatedAt" to FieldValue.serverTimestamp()
        )
        if (isNewCustomer) {
            customerPayload["whatsappNumber"] = draft.phoneNumber.take(30)
            customerPayload["assignedStaffId"] = draft.staffId.ifBlank { actor.uid }
            customerPayload["assignedStaffName"] = draft.staffName.ifBlank { actor.displayName }.take(100)
            customerPayload["firstContactDate"] = today
            customerPayload["createdBy"] = actor.uid
            customerPayload["createdAt"] = FieldValue.serverTimestamp()
            db.collection("customers").document(customerId).set(customerPayload).await()
        } else {
            db.collection("customers").document(customerId).update(customerPayload).await()
        }

        val simLabel = when (draft.callSource) {
            "SIM 1" -> settings.sim1Label
            "SIM 2" -> settings.sim2Label
            "3CX" -> "3CX VoIP"
            else -> "Manual"
        }

        val callId = genId("call")
        val dedupe = draft.dedupeKey.ifBlank {
            "${draft.callSource}_${normalizePhone(draft.phoneNumber)}_${draft.callDate}_${draft.callTime}"
        }
        db.collection("calls").document(callId).set(
            hashMapOf(
                "dedupeKey" to dedupe.take(160),
                "customerId" to customerId,
                "customerName" to draft.customerName.take(120),
                "companyName" to draft.companyName.take(150),
                "contactPerson" to draft.contactPerson.take(120),
                "phoneNumber" to draft.phoneNumber.take(30),
                "businessType" to draft.businessType.take(100),
                "direction" to draft.direction,
                "callSource" to draft.callSource,
                "simSlot" to draft.callSource,
                "simCompanyLabel" to simLabel.take(60),
                "callDate" to draft.callDate.ifBlank { todayDate() },
                "callTime" to draft.callTime.ifBlank { "09:00" },
                "durationSeconds" to draft.durationSeconds.coerceIn(0, 86400),
                "staffId" to draft.staffId.ifBlank { actor.uid },
                "staffName" to draft.staffName.ifBlank { actor.displayName }.take(100),
                "requirements" to draft.requirements.take(1000),
                "remarks" to draft.remarks.take(1000),
                "callStatus" to draft.callStatus,
                "followUpDate" to draft.followUpDate.take(30),
                "createdBy" to actor.uid,
                "updatedBy" to actor.uid,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        ).await()

        if (draft.followUpDate.isNotBlank()) {
            val fuId = genId("fu")
            db.collection("followups").document(fuId).set(
                hashMapOf(
                    "customerId" to customerId,
                    "customerName" to draft.customerName.take(120),
                    "companyName" to draft.companyName.take(150),
                    "phoneNumber" to draft.phoneNumber.take(30),
                    "followUpDate" to draft.followUpDate.take(20),
                    "followUpTime" to "10:00",
                    "reminderEnabled" to true,
                    "staffId" to draft.staffId.ifBlank { actor.uid },
                    "staffName" to draft.staffName.ifBlank { actor.displayName }.take(100),
                    "description" to (draft.remarks.ifBlank { draft.requirements.ifBlank { "Call follow-up" } }).take(1000),
                    "status" to "Pending",
                    "createdBy" to actor.uid,
                    "updatedBy" to actor.uid,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
        }

        runCatching {
            writeAudit("call", callId, "CREATE", actor, "Saved ${draft.callSource} call for ${draft.customerName}")
        }.onFailure { Log.w(TAG, "Audit log skipped: ${it.message}") }
    }

    suspend fun writeAudit(
        entityType: String,
        entityId: String,
        action: String,
        actor: StaffMember,
        summary: String
    ) {
        val logId = genId("audit")
        db.collection("audit_logs").document(logId).set(
            hashMapOf(
                "entityType" to entityType.take(40),
                "entityId" to entityId.take(128),
                "action" to action,
                "actorUid" to actor.uid,
                "actorName" to actor.displayName.take(100),
                "summary" to summary.take(500),
                "createdAt" to FieldValue.serverTimestamp()
            )
        ).await()
    }
}
