package com.callcrm.app.ui

import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.callcrm.app.data.FirestoreRepository
import com.callcrm.app.model.*
import com.callcrm.app.reports.PdfReportGenerator
import com.callcrm.app.ui.theme.NavyPrimary
import com.callcrm.app.ui.theme.ProfessionalBlue
import com.callcrm.app.whatsapp.WhatsAppDispatchResult
import com.callcrm.app.whatsapp.WhatsAppDispatcher
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.launch

enum class CrmScreen(val label: String) {
    DASHBOARD("Dashboard"),
    CALLS("Calls"),
    CUSTOMERS("Customers"),
    VISITS("Visits"),
    FOLLOWUPS("Follow-ups"),
    BUSINESS("Business"),
    REPORTS("Reports"),
    SETTINGS("Settings")
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CallCrmApp(
    repository: FirestoreRepository,
    incomingCallDraft: CallPreviewDraft?,
    onClearIncomingCallDraft: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var currentUser by remember { mutableStateOf<StaffMember?>(null) }
    var loadingAuth by remember { mutableStateOf(true) }
    var emailInput by remember { mutableStateOf("") }
    var passwordInput by remember { mutableStateOf("") }
    var authError by remember { mutableStateOf<String?>(null) }

    var activeScreen by remember { mutableStateOf(CrmScreen.DASHBOARD) }
    var customers by remember { mutableStateOf<List<Customer>>(emptyList()) }
    var calls by remember { mutableStateOf<List<CallRecord>>(emptyList()) }
    var visits by remember { mutableStateOf<List<VisitRecord>>(emptyList()) }
    var followups by remember { mutableStateOf<List<FollowUp>>(emptyList()) }
    var deals by remember { mutableStateOf<List<BusinessDeal>>(emptyList()) }
    var companies by remember { mutableStateOf<List<Company>>(emptyList()) }
    var settings by remember { mutableStateOf(AppSettings()) }
    var templates by remember { mutableStateOf<List<WhatsAppTemplate>>(emptyList()) }

    var activeCallPreview by remember { mutableStateOf<CallPreviewDraft?>(null) }
    var activeWhatsAppCustomer by remember { mutableStateOf<Pair<String, String>?>(null) }

    LaunchedEffect(Unit) {
        try {
            currentUser = repository.getCurrentStaffProfile()
        } catch (e: Exception) {
            authError = e.message
        }
        loadingAuth = false
    }

    // LIVE SYNC: whatever the web CRM (or another phone) writes shows up here instantly,
    // and whatever this phone saves shows up on the web instantly.
    LaunchedEffect(currentUser?.uid) {
        val staff = currentUser ?: return@LaunchedEffect
        coroutineScope {
            launch { repository.observeCustomers(staff).catch { }.collect { customers = it } }
            launch { repository.observeCalls(staff).catch { }.collect { calls = it } }
            launch { repository.observeVisits(staff).catch { }.collect { visits = it } }
            launch { repository.observeFollowUps(staff).catch { }.collect { followups = it } }
            launch { repository.observeDeals(staff).catch { }.collect { deals = it } }
            launch { repository.observeCompanies(staff).catch { }.collect { companies = it } }
            launch { repository.observeTemplates(staff).catch { }.collect { templates = it } }
            launch { repository.observeSettings().catch { }.collect { settings = it } }
        }
    }

    LaunchedEffect(incomingCallDraft, currentUser) {
        val staff = currentUser
        if (incomingCallDraft != null && staff != null) {
            val matched = runCatching { repository.lookupCustomerByPhone(incomingCallDraft.phoneNumber, staff) }.getOrNull()
            activeCallPreview = incomingCallDraft.copy(
                customerId = matched?.id ?: "",
                customerName = matched?.customerName ?: "",
                companyName = matched?.companyName ?: "",
                contactPerson = matched?.contactPerson ?: "",
                businessType = matched?.businessCategory ?: "",
                requirements = matched?.requirements ?: "",
                staffId = matched?.assignedStaffId?.ifBlank { staff.uid } ?: staff.uid,
                staffName = matched?.assignedStaffName?.ifBlank { staff.displayName } ?: staff.displayName,
                suggestedPreviousCompany = matched?.companyName ?: ""
            )
            onClearIncomingCallDraft()
        }
    }

    if (loadingAuth) {
        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            CircularProgressIndicator(color = ProfessionalBlue)
        }
        return
    }

    if (currentUser == null) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(NavyPrimary)
                .padding(24.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Card(
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("Call CRM", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
                    Text("Sign in with your authorized team account", style = MaterialTheme.typography.bodySmall, color = Color.Gray)
                    if (authError != null) {
                        Text(authError!!, color = Color(0xFFB91C1C), style = MaterialTheme.typography.bodySmall)
                    }
                    OutlinedTextField(
                        value = emailInput,
                        onValueChange = { emailInput = it },
                        label = { Text("Staff Email") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = passwordInput,
                        onValueChange = { passwordInput = it },
                        label = { Text("Password") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    Button(
                        onClick = {
                            scope.launch {
                                try {
                                    authError = null
                                    repository.auth.signInWithEmailAndPassword(emailInput.trim(), passwordInput)
                                        .addOnSuccessListener {
                                            scope.launch {
                                                val profile = repository.getCurrentStaffProfile()
                                                if (profile == null) {
                                                    authError = "Account not registered in Call CRM staff list."
                                                } else {
                                                    currentUser = profile
                                                }
                                            }
                                        }
                                        .addOnFailureListener { e ->
                                            authError = e.message ?: "Sign-in failed"
                                        }
                                } catch (e: Exception) {
                                    authError = e.message
                                }
                            }
                        },
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(containerColor = ProfessionalBlue)
                    ) {
                        Text("Sign In")
                    }
                }
            }
        }
        return
    }

    val staff = currentUser!!

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("Call CRM", color = Color.White, fontWeight = FontWeight.Bold)
                        Text("${staff.role} · ${staff.displayName}", color = Color(0xFFCBD5E1), style = MaterialTheme.typography.labelSmall)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = NavyPrimary),
                actions = {
                    IconButton(onClick = {
                        activeCallPreview = CallPreviewDraft(
                            staffId = staff.uid,
                            staffName = staff.displayName,
                            callSource = "SIM 1",
                            direction = "INCOMING"
                        )
                    }) {
                        Icon(Icons.Default.AddCall, contentDescription = "Log Call", tint = Color.White)
                    }
                    IconButton(onClick = {
                        repository.auth.signOut()
                        currentUser = null
                    }) {
                        Icon(Icons.Default.Logout, contentDescription = "Sign Out", tint = Color.White)
                    }
                }
            )
        },
        bottomBar = {
            NavigationBar(containerColor = NavyPrimary) {
                listOf(
                    CrmScreen.DASHBOARD to Icons.Default.Dashboard,
                    CrmScreen.CALLS to Icons.Default.Call,
                    CrmScreen.CUSTOMERS to Icons.Default.People,
                    CrmScreen.VISITS to Icons.Default.Place,
                    CrmScreen.REPORTS to Icons.Default.Assessment
                ).forEach { (screen, icon) ->
                    NavigationBarItem(
                        selected = activeScreen == screen,
                        onClick = { activeScreen = screen },
                        icon = { Icon(icon, contentDescription = screen.label) },
                        label = { Text(screen.label, maxLines = 1) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = Color.White,
                            selectedTextColor = Color.White,
                            unselectedIconColor = Color(0xFF94A3B8),
                            unselectedTextColor = Color(0xFF94A3B8),
                            indicatorColor = ProfessionalBlue
                        )
                    )
                }
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(16.dp)
        ) {
            // Secondary Module Switcher for Follow-ups, Business, Settings
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.padding(bottom = 12.dp)
            ) {
                listOf(CrmScreen.FOLLOWUPS, CrmScreen.BUSINESS, CrmScreen.SETTINGS).forEach { scr ->
                    FilterChip(
                        selected = activeScreen == scr,
                        onClick = { activeScreen = scr },
                        label = { Text(scr.label) }
                    )
                }
            }

            when (activeScreen) {
                CrmScreen.DASHBOARD -> {
                    val closedCount = deals.count { it.stage == "Closed Business" }
                    val positiveCount = deals.count { it.stage == "Positive" }
                    val negativeCount = deals.count { it.stage == "Negative" }
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text("Operations Summary", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
                            StatCard("Customers", customers.size.toString(), Modifier.weight(1f))
                            StatCard("Calls", calls.size.toString(), Modifier.weight(1f))
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
                            StatCard("Visits", visits.size.toString(), Modifier.weight(1f))
                            StatCard("Follow-ups", followups.count { it.status == "Pending" }.toString(), Modifier.weight(1f))
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
                            StatCard("Positive", positiveCount.toString(), Modifier.weight(1f))
                            StatCard("Negative", negativeCount.toString(), Modifier.weight(1f))
                            StatCard("Closed", closedCount.toString(), Modifier.weight(1f))
                        }
                    }
                }
                CrmScreen.CALLS -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(calls) { c ->
                            Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                                Column(Modifier.padding(12.dp)) {
                                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text("${c.customerName} (${c.companyName.ifBlank { "No Company" }})", fontWeight = FontWeight.SemiBold)
                                        Text("${c.callSource} · ${c.callStatus}", style = MaterialTheme.typography.labelSmall, color = ProfessionalBlue)
                                    }
                                    Text("${c.phoneNumber} · ${c.direction} · ${c.callDate} ${c.callTime} (${c.durationSeconds}s)", style = MaterialTheme.typography.bodySmall, color = Color.Gray)
                                    TextButton(onClick = { activeWhatsAppCustomer = c.phoneNumber to c.customerName }) {
                                        Text("Send WhatsApp")
                                    }
                                }
                            }
                        }
                    }
                }
                CrmScreen.CUSTOMERS -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(customers) { cust ->
                            Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                                Column(Modifier.padding(12.dp)) {
                                    Text(cust.customerName, fontWeight = FontWeight.SemiBold)
                                    Text("${cust.companyName.ifBlank { "No Company" }} · ${cust.mobileNumber}", style = MaterialTheme.typography.bodySmall, color = Color.Gray)
                                    TextButton(onClick = { activeWhatsAppCustomer = cust.mobileNumber to cust.customerName }) {
                                        Text("WhatsApp")
                                    }
                                }
                            }
                        }
                    }
                }
                CrmScreen.VISITS -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(visits) { v ->
                            Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                                Column(Modifier.padding(12.dp)) {
                                    Text("${v.customerName} · ${v.location}", fontWeight = FontWeight.SemiBold)
                                    Text("${v.visitDate} ${v.visitTime} · ${v.visitResult}", style = MaterialTheme.typography.bodySmall, color = Color.Gray)
                                }
                            }
                        }
                    }
                }
                CrmScreen.FOLLOWUPS -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(followups) { f ->
                            Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                                Column(Modifier.padding(12.dp)) {
                                    Text("${f.customerName} · ${f.status}", fontWeight = FontWeight.SemiBold)
                                    Text("${f.followUpDate} ${f.followUpTime} — ${f.description}", style = MaterialTheme.typography.bodySmall, color = Color.Gray)
                                }
                            }
                        }
                    }
                }
                CrmScreen.BUSINESS -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(deals) { d ->
                            Card(colors = CardDefaults.cardColors(containerColor = Color.White)) {
                                Column(Modifier.padding(12.dp)) {
                                    Text("${d.customerName} (${d.stage})", fontWeight = FontWeight.SemiBold)
                                    Text("${d.productRequirements} · ${d.currency} ${d.businessValue}", style = MaterialTheme.typography.bodySmall, color = Color.Gray)
                                }
                            }
                        }
                    }
                }
                CrmScreen.REPORTS -> {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text("Generate & Share PDF Reports", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Button(
                            onClick = {
                                val file = PdfReportGenerator.generateCallRecordsPdf(context, calls, settings, "All Time")
                                PdfReportGenerator.sharePdf(context, file)
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) { Text("Report 1: Call Records PDF") }

                        Button(
                            onClick = {
                                val file = PdfReportGenerator.generateBusinessDealsPdf(context, deals, settings, "All Time")
                                PdfReportGenerator.sharePdf(context, file)
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) { Text("Report 2: Business & Closed Deals PDF") }

                        Button(
                            onClick = {
                                val file = PdfReportGenerator.generateManagementSummaryPdf(context, calls, visits, deals, settings, "All Time")
                                PdfReportGenerator.sharePdf(context, file)
                            },
                            modifier = Modifier.fillMaxWidth(),
                            colors = ButtonDefaults.buttonColors(containerColor = NavyPrimary)
                        ) { Text("Report 3: Management Summary PDF") }
                    }
                }
                CrmScreen.SETTINGS -> {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("System Configuration", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        Text("Company: ${settings.companyName}")
                        Text("SIM 1 Label: ${settings.sim1Label}")
                        Text("SIM 2 Label: ${settings.sim2Label}")
                        Text("3CX Integration: ${if (settings.threeCxEnabled) "Enabled" else "Disabled"}")
                    }
                }
            }
        }
    }

    // Editable 11-Field Call Preview Dialog
    activeCallPreview?.let { draft ->
        CallPreviewDialog(
            initialDraft = draft,
            companies = companies,
            settings = settings,
            onDismiss = { activeCallPreview = null },
            onSave = { reviewed ->
                scope.launch {
                    try {
                        repository.saveReviewedCallAndCustomer(
                            reviewed, staff, settings, companies.map { it.name }
                        )
                        activeCallPreview = null
                        Toast.makeText(context, "Saved - live on web CRM too", Toast.LENGTH_SHORT).show()
                    } catch (e: Exception) {
                        Toast.makeText(
                            context,
                            "Save failed: ${e.message ?: "unknown error"}",
                            Toast.LENGTH_LONG
                        ).show()
                    }
                }
            }
        )
    }

    // 3-Account WhatsApp Selector Dialog
    activeWhatsAppCustomer?.let { (phone, name) ->
        WhatsAppAccountDialog(
            phone = phone,
            customerName = name,
            templates = templates,
            onDismiss = { activeWhatsAppCustomer = null }
        )
    }
}

@Composable
private fun StatCard(title: String, value: String, modifier: Modifier = Modifier) {
    Card(
        modifier = modifier,
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White)
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Text(title, style = MaterialTheme.typography.labelSmall, color = Color.Gray)
            Text(value, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
private fun CallPreviewDialog(
    initialDraft: CallPreviewDraft,
    companies: List<Company>,
    settings: AppSettings,
    onDismiss: () -> Unit,
    onSave: (CallPreviewDraft) -> Unit
) {
    var phone by remember { mutableStateOf(initialDraft.phoneNumber) }
    var customerName by remember { mutableStateOf(initialDraft.customerName) }
    var companyName by remember { mutableStateOf(initialDraft.companyName) }
    var contactPerson by remember { mutableStateOf(initialDraft.contactPerson) }
    var businessType by remember { mutableStateOf(initialDraft.businessType) }
    var requirements by remember { mutableStateOf(initialDraft.requirements) }
    var remarks by remember { mutableStateOf(initialDraft.remarks) }
    var callStatus by remember { mutableStateOf(initialDraft.callStatus) }
    var followUpDate by remember { mutableStateOf(initialDraft.followUpDate) }
    var callSource by remember { mutableStateOf(initialDraft.callSource) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Editable Call Preview") },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                if (initialDraft.suggestedPreviousCompany.isNotBlank()) {
                    Text(
                        "Previous company: ${initialDraft.suggestedPreviousCompany} (editable)",
                        style = MaterialTheme.typography.labelSmall,
                        color = ProfessionalBlue
                    )
                }
                OutlinedTextField(value = phone, onValueChange = { phone = it }, label = { Text("1. Phone Number *") })
                OutlinedTextField(value = customerName, onValueChange = { customerName = it }, label = { Text("2. Customer Name *") })
                OutlinedTextField(value = companyName, onValueChange = { companyName = it }, label = { Text("3. Company Name (Changeable)") })
                OutlinedTextField(value = contactPerson, onValueChange = { contactPerson = it }, label = { Text("4. Contact Person") })
                OutlinedTextField(value = businessType, onValueChange = { businessType = it }, label = { Text("5. Business Type") })
                OutlinedTextField(value = requirements, onValueChange = { requirements = it }, label = { Text("6. Requirement") })
                OutlinedTextField(value = remarks, onValueChange = { remarks = it }, label = { Text("7. Call Remarks") })
                Text("8. Call Status", style = MaterialTheme.typography.labelMedium)
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.horizontalScroll(rememberScrollState())
                ) {
                    FirestoreRepository.VALID_CALL_STATUSES.forEach { st ->
                        FilterChip(
                            selected = callStatus == st,
                            onClick = { callStatus = st },
                            label = { Text(st) }
                        )
                    }
                }
                OutlinedTextField(value = followUpDate, onValueChange = { followUpDate = it }, label = { Text("9. Follow-up Date (YYYY-MM-DD)") })
                Text("10. Staff: ${initialDraft.staffName}", style = MaterialTheme.typography.bodySmall)
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("SIM 1", "SIM 2", "3CX", "MANUAL").forEach { src ->
                        FilterChip(
                            selected = callSource == src,
                            onClick = { callSource = src },
                            label = {
                                Text(
                                    when (src) {
                                        "SIM 1" -> "SIM 1 (${settings.sim1Label})"
                                        "SIM 2" -> "SIM 2 (${settings.sim2Label})"
                                        else -> src
                                    }
                                )
                            }
                        )
                    }
                }
            }
        },
        confirmButton = {
            Button(
                enabled = phone.isNotBlank() && customerName.isNotBlank(),
                onClick = {
                    onSave(
                        initialDraft.copy(
                            phoneNumber = phone.trim(),
                            customerName = customerName.trim(),
                            companyName = companyName.trim(),
                            contactPerson = contactPerson.trim(),
                            businessType = businessType.trim(),
                            requirements = requirements.trim(),
                            remarks = remarks.trim(),
                            callStatus = callStatus,
                            followUpDate = followUpDate.trim(),
                            callSource = callSource
                        )
                    )
                }
            ) { Text("Confirm & Save") }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Discard") }
        }
    )
}

@Composable
private fun WhatsAppAccountDialog(
    phone: String,
    customerName: String,
    templates: List<WhatsAppTemplate>,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    var selectedAccount by remember { mutableStateOf(WhatsAppDispatcher.DEFAULT_ACCOUNTS.first()) }
    var message by remember { mutableStateOf("Hello $customerName, ") }
    var warning by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Select WhatsApp Account") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                WhatsAppDispatcher.DEFAULT_ACCOUNTS.forEach { acc ->
                    FilterChip(
                        selected = selectedAccount.id == acc.id,
                        onClick = {
                            selectedAccount = acc
                            warning = null
                        },
                        label = { Text("${acc.label} (${acc.appType})") }
                    )
                }
                if (warning != null) {
                    Text(warning!!, color = Color(0xFFB91C1C), style = MaterialTheme.typography.bodySmall)
                }
                if (templates.isNotEmpty()) {
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        templates.take(3).forEach { tpl ->
                            TextButton(onClick = {
                                message = tpl.body.replace("{{customerName}}", customerName)
                            }) {
                                Text(tpl.name)
                            }
                        }
                    }
                }
                OutlinedTextField(
                    value = message,
                    onValueChange = { message = it },
                    label = { Text("Editable Message") },
                    modifier = Modifier.fillMaxWidth()
                )
            }
        },
        confirmButton = {
            Button(onClick = {
                when (val result = WhatsAppDispatcher.openSelectedWhatsApp(context, selectedAccount, phone, message)) {
                    is WhatsAppDispatchResult.Opened -> onDismiss()
                    is WhatsAppDispatchResult.AccountUnavailable -> {
                        warning = "${result.account.label} (${result.account.packageName}) is not installed on this phone. Select another account."
                    }
                    is WhatsAppDispatchResult.InvalidPhone -> {
                        warning = result.message
                    }
                }
            }) { Text("Open ${selectedAccount.label}") }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}
