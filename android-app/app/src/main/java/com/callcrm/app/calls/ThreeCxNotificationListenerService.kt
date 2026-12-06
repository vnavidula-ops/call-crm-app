package com.callcrm.app.calls

import android.app.Notification
import android.content.Intent
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.callcrm.app.MainActivity
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Supported fallback for 3CX VoIP calls on Android:
 * Because standard Android CallLog APIs do not capture VoIP calls inside third-party apps,
 * Call CRM combines server-side 3CX CDR webhook sync with this optional NotificationListenerService
 * (enabled explicitly by the user in Android Notification Access settings).
 */
class ThreeCxNotificationListenerService : NotificationListenerService() {

    private val threeCxPackages = setOf("com.tcx.sipphone14", "com.cx3.sipphone")

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        if (sbn.packageName !in threeCxPackages) return
        val extras = sbn.notification.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
        val combined = "$title $text"

        // Extract phone number pattern if present in 3CX call notification
        val phoneMatch = Regex("(\\+?\\d[\\d\\s\\-]{6,18}\\d)").find(combined)
        val phone = phoneMatch?.value?.replace(Regex("\\s+"), "") ?: return

        val now = Date()
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra(CallStateReceiver.EXTRA_CALL_PREVIEW_PHONE, phone)
            putExtra(CallStateReceiver.EXTRA_CALL_PREVIEW_SOURCE, "3CX")
            putExtra(CallStateReceiver.EXTRA_CALL_PREVIEW_DIRECTION, "INCOMING")
            putExtra(CallStateReceiver.EXTRA_CALL_PREVIEW_DURATION, 0)
            putExtra(CallStateReceiver.EXTRA_CALL_PREVIEW_DATE, SimpleDateFormat("yyyy-MM-dd", Locale.US).format(now))
            putExtra(CallStateReceiver.EXTRA_CALL_PREVIEW_TIME, SimpleDateFormat("HH:mm", Locale.US).format(now))
        }
        startActivity(intent)
    }
}
