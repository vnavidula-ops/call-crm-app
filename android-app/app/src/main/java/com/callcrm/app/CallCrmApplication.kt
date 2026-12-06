package com.callcrm.app

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions

class CallCrmApplication : Application() {

    companion object {
        const val FIRESTORE_DATABASE_ID = "ai-studio-85af36df-3e21-4591-84a6-bd01f703251f"
        const val CHANNEL_CALL_PREVIEW = "call_preview_channel"
        const val CHANNEL_FOLLOWUP_REMINDERS = "followup_reminders_channel"

        // Same Firebase project as the web CRM (public client identifiers, not secrets).
        private const val WEB_API_KEY = "AIzaSyCquC3ea0EasrjjrxxCKtmSDP7Gbj9r-Kk"
        private const val WEB_APP_ID = "1:925773640973:web:fcd54eb92d3392cd75ec44"
        private const val PROJECT_ID = "call-and-visit-crm"
        private const val FALLBACK_APP_NAME = "call-crm-live"

        /**
         * The Firebase app the whole APK must use.
         * If the APK was built with the placeholder google-services.json (app id full of zeros)
         * the default app cannot talk to the real project, so we connect to the SAME project the
         * web CRM uses instead. That is what makes web <-> APK data match.
         */
        fun firebaseApp(app: android.content.Context): FirebaseApp {
            val default = runCatching { FirebaseApp.getInstance() }.getOrNull()
            val looksPlaceholder = default == null ||
                default.options.applicationId.contains("0000000000000000")
            if (!looksPlaceholder) return default!!

            return runCatching { FirebaseApp.getInstance(FALLBACK_APP_NAME) }.getOrElse {
                FirebaseApp.initializeApp(
                    app,
                    FirebaseOptions.Builder()
                        .setApiKey(WEB_API_KEY)
                        .setApplicationId(WEB_APP_ID)
                        .setProjectId(PROJECT_ID)
                        .setStorageBucket("call-and-visit-crm.firebasestorage.app")
                        .build(),
                    FALLBACK_APP_NAME
                )
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannels()
    }

    private fun createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = getSystemService(NotificationManager::class.java) ?: return
            val callChannel = NotificationChannel(
                CHANNEL_CALL_PREVIEW,
                "Call Review Prompts",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Prompts staff to review and save captured call information"
            }

            val followUpChannel = NotificationChannel(
                CHANNEL_FOLLOWUP_REMINDERS,
                "Follow-up Reminders",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Scheduled customer follow-up reminder alerts"
            }

            manager.createNotificationChannel(callChannel)
            manager.createNotificationChannel(followUpChannel)
        }
    }
}
