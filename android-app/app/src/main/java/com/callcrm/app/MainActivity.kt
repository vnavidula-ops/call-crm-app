package com.callcrm.app

import android.Manifest
import android.content.Intent
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.mutableStateOf
import com.callcrm.app.calls.CallStateReceiver
import com.callcrm.app.data.FirestoreRepository
import com.callcrm.app.model.CallPreviewDraft
import com.callcrm.app.ui.CallCrmApp
import com.callcrm.app.ui.theme.CallCrmTheme

class MainActivity : ComponentActivity() {

    private val repository by lazy { FirestoreRepository(applicationContext) }
    private val pendingCallDraft = mutableStateOf<CallPreviewDraft?>(null)

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { _ -> }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        requestSupportedPermissions()
        extractCallPreviewIntent(intent)

        setContent {
            CallCrmTheme {
                CallCrmApp(
                    repository = repository,
                    incomingCallDraft = pendingCallDraft.value,
                    onClearIncomingCallDraft = { pendingCallDraft.value = null }
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        extractCallPreviewIntent(intent)
    }

    private fun extractCallPreviewIntent(intent: Intent?) {
        val phone = intent?.getStringExtra(CallStateReceiver.EXTRA_CALL_PREVIEW_PHONE) ?: return
        if (phone.isBlank()) return
        pendingCallDraft.value = CallPreviewDraft(
            phoneNumber = phone,
            callSource = intent.getStringExtra(CallStateReceiver.EXTRA_CALL_PREVIEW_SOURCE) ?: "SIM 1",
            direction = intent.getStringExtra(CallStateReceiver.EXTRA_CALL_PREVIEW_DIRECTION) ?: "INCOMING",
            durationSeconds = intent.getIntExtra(CallStateReceiver.EXTRA_CALL_PREVIEW_DURATION, 0),
            callDate = intent.getStringExtra(CallStateReceiver.EXTRA_CALL_PREVIEW_DATE) ?: "",
            callTime = intent.getStringExtra(CallStateReceiver.EXTRA_CALL_PREVIEW_TIME) ?: ""
        )
    }

    private fun requestSupportedPermissions() {
        val perms = mutableListOf(
            Manifest.permission.READ_PHONE_STATE,
            Manifest.permission.READ_CALL_LOG,
            Manifest.permission.CAMERA
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            perms.add(Manifest.permission.READ_PHONE_NUMBERS)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            perms.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        permissionLauncher.launch(perms.toTypedArray())
    }
}
