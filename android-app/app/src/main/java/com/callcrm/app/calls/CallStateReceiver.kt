package com.callcrm.app.calls

import android.Manifest
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.CallLog
import android.telephony.SubscriptionManager
import android.telephony.TelephonyManager
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.callcrm.app.CallCrmApplication
import com.callcrm.app.MainActivity
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Captures supported Android cellular call state transitions.
 * Never auto-saves incomplete records; prompts staff with an editable CRM preview when the call ends.
 */
class CallStateReceiver : BroadcastReceiver() {

    companion object {
        private var lastState = TelephonyManager.CALL_STATE_IDLE
        private var callStartTimeMs = 0L
        private var lastNumber = ""
        private var wasIncoming = false

        const val EXTRA_CALL_PREVIEW_PHONE = "extra_call_preview_phone"
        const val EXTRA_CALL_PREVIEW_SOURCE = "extra_call_preview_source"
        const val EXTRA_CALL_PREVIEW_DIRECTION = "extra_call_preview_direction"
        const val EXTRA_CALL_PREVIEW_DURATION = "extra_call_preview_duration"
        const val EXTRA_CALL_PREVIEW_DATE = "extra_call_preview_date"
        const val EXTRA_CALL_PREVIEW_TIME = "extra_call_preview_time"
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != TelephonyManager.ACTION_PHONE_STATE_CHANGED) return
        val stateStr = intent.getStringExtra(TelephonyManager.EXTRA_STATE) ?: return
        @Suppress("DEPRECATION")
        val numberExtra = intent.getStringExtra(TelephonyManager.EXTRA_INCOMING_NUMBER)
        if (!numberExtra.isNullOrBlank()) {
            lastNumber = numberExtra
        }

        val state = when (stateStr) {
            TelephonyManager.EXTRA_STATE_RINGING -> TelephonyManager.CALL_STATE_RINGING
            TelephonyManager.EXTRA_STATE_OFFHOOK -> TelephonyManager.CALL_STATE_OFFHOOK
            else -> TelephonyManager.CALL_STATE_IDLE
        }

        if (state == lastState) return

        when (state) {
            TelephonyManager.CALL_STATE_RINGING -> {
                wasIncoming = true
                callStartTimeMs = System.currentTimeMillis()
            }
            TelephonyManager.CALL_STATE_OFFHOOK -> {
                if (lastState != TelephonyManager.CALL_STATE_RINGING) {
                    wasIncoming = false
                    callStartTimeMs = System.currentTimeMillis()
                }
            }
            TelephonyManager.CALL_STATE_IDLE -> {
                val durationSec = if (callStartTimeMs > 0L) {
                    ((System.currentTimeMillis() - callStartTimeMs) / 1000L).toInt().coerceAtLeast(0)
                } else 0

                val direction = when {
                    lastState == TelephonyManager.CALL_STATE_RINGING -> "MISSED"
                    wasIncoming -> "INCOMING"
                    else -> "OUTGOING"
                }

                val resolved = resolveFromCallLogIfPermitted(context, lastNumber)
                val simSource = detectSimSource(context, resolved.second)
                val phone = resolved.first.ifBlank { lastNumber }

                if (phone.isNotBlank()) {
                    showEditableCallPreviewPrompt(
                        context = context,
                        phoneNumber = phone,
                        source = simSource,
                        direction = direction,
                        durationSeconds = durationSec
                    )
                }

                lastNumber = ""
                callStartTimeMs = 0L
                wasIncoming = false
            }
        }

        lastState = state
    }

    private fun resolveFromCallLogIfPermitted(context: Context, fallbackNumber: String): Pair<String, Int?> {
        val hasLogPerm = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.READ_CALL_LOG
        ) == PackageManager.PERMISSION_GRANTED
        if (!hasLogPerm) return Pair(fallbackNumber, null)

        return try {
            val cursor = context.contentResolver.query(
                CallLog.Calls.CONTENT_URI,
                arrayOf(CallLog.Calls.NUMBER, CallLog.Calls.PHONE_ACCOUNT_ID),
                null,
                null,
                "${CallLog.Calls.DATE} DESC"
            )
            cursor?.use {
                if (it.moveToFirst()) {
                    val num = it.getString(0) ?: fallbackNumber
                    val acctId = it.getString(1)?.toIntOrNull()
                    Pair(num, acctId)
                } else Pair(fallbackNumber, null)
            } ?: Pair(fallbackNumber, null)
        } catch (_: SecurityException) {
            Pair(fallbackNumber, null)
        }
    }

    private fun detectSimSource(context: Context, subscriptionIdHint: Int?): String {
        val hasPhoneState = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.READ_PHONE_STATE
        ) == PackageManager.PERMISSION_GRANTED
        if (!hasPhoneState) return "SIM 1"

        return try {
            val subMgr = context.getSystemService(SubscriptionManager::class.java) ?: return "SIM 1"
            val activeSubs = subMgr.activeSubscriptionInfoList ?: return "SIM 1"
            val matched = if (subscriptionIdHint != null) {
                activeSubs.firstOrNull { it.subscriptionId == subscriptionIdHint }
            } else {
                activeSubs.firstOrNull()
            }
            when (matched?.simSlotIndex) {
                1 -> "SIM 2"
                else -> "SIM 1"
            }
        } catch (_: SecurityException) {
            "SIM 1"
        }
    }

    private fun showEditableCallPreviewPrompt(
        context: Context,
        phoneNumber: String,
        source: String,
        direction: String,
        durationSeconds: Int
    ) {
        val now = Date()
        val dateStr = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(now)
        val timeStr = SimpleDateFormat("HH:mm", Locale.US).format(now)

        val launchIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra(EXTRA_CALL_PREVIEW_PHONE, phoneNumber)
            putExtra(EXTRA_CALL_PREVIEW_SOURCE, source)
            putExtra(EXTRA_CALL_PREVIEW_DIRECTION, direction)
            putExtra(EXTRA_CALL_PREVIEW_DURATION, durationSeconds)
            putExtra(EXTRA_CALL_PREVIEW_DATE, dateStr)
            putExtra(EXTRA_CALL_PREVIEW_TIME, timeStr)
        }

        val pendingIntent = PendingIntent.getActivity(
            context,
            System.currentTimeMillis().toInt(),
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val hasNotifyPerm = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED

        if (hasNotifyPerm) {
            val notification = NotificationCompat.Builder(context, CallCrmApplication.CHANNEL_CALL_PREVIEW)
                .setSmallIcon(android.R.drawable.sym_call_incoming)
                .setContentTitle("Review Call: $phoneNumber")
                .setContentText("$source · $direction (${durationSeconds}s) — Tap to review & save")
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)
                .build()

            NotificationManagerCompat.from(context)
                .notify(System.currentTimeMillis().toInt(), notification)
        }
    }
}
