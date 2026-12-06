package com.callcrm.app.reminders

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.Data
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import com.callcrm.app.CallCrmApplication
import java.util.concurrent.TimeUnit

class FollowUpReminderWorker(
    context: Context,
    params: WorkerParameters
) : Worker(context, params) {

    override fun doWork(): Result {
        val customer = inputData.getString("customerName") ?: "Customer"
        val description = inputData.getString("description") ?: "Follow-up due now"

        val hasPerm = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            ContextCompat.checkSelfPermission(
                applicationContext,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED

        if (hasPerm) {
            val notification = NotificationCompat.Builder(
                applicationContext,
                CallCrmApplication.CHANNEL_FOLLOWUP_REMINDERS
            )
                .setSmallIcon(android.R.drawable.ic_popup_reminder)
                .setContentTitle("Follow-up Reminder: $customer")
                .setContentText(description)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .build()

            NotificationManagerCompat.from(applicationContext)
                .notify(System.currentTimeMillis().toInt(), notification)
        }
        return Result.success()
    }

    companion object {
        fun schedule(
            context: Context,
            customerName: String,
            description: String,
            delayMinutes: Long
        ) {
            val data = Data.Builder()
                .putString("customerName", customerName)
                .putString("description", description)
                .build()

            val req = OneTimeWorkRequestBuilder<FollowUpReminderWorker>()
                .setInitialDelay(delayMinutes.coerceAtLeast(1L), TimeUnit.MINUTES)
                .setInputData(data)
                .build()

            WorkManager.getInstance(context).enqueue(req)
        }
    }
}
