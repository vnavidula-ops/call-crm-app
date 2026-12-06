package com.callcrm.app.whatsapp

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import com.callcrm.app.model.WhatsAppAccount

sealed class WhatsAppDispatchResult {
    data object Opened : WhatsAppDispatchResult()
    data class AccountUnavailable(val account: WhatsAppAccount) : WhatsAppDispatchResult()
    data class InvalidPhone(val message: String) : WhatsAppDispatchResult()
}

object WhatsAppDispatcher {

    val DEFAULT_ACCOUNTS = listOf(
        WhatsAppAccount(
            id = "JE",
            label = "JE",
            appType = "Regular WhatsApp",
            packageName = "com.whatsapp"
        ),
        WhatsAppAccount(
            id = "RNLMVL_WP",
            label = "RNLMVL WP",
            appType = "WhatsApp Business",
            packageName = "com.whatsapp.w4b"
        ),
        WhatsAppAccount(
            id = "CMG_WP",
            label = "CMG WP",
            appType = "WhatsApp Business",
            packageName = "com.whatsapp.w4b"
        )
    )

    fun isPackageInstalled(context: Context, packageName: String): Boolean {
        return try {
            context.packageManager.getPackageInfo(packageName, PackageManager.PackageInfoFlags.of(0))
            true
        } catch (_: Exception) {
            false
        }
    }

    /**
     * Opens ONLY the explicitly selected WhatsApp package with prepared phone and message.
     * Never silently falls back to a different WhatsApp account.
     * Never sends automatically without staff confirmation inside WhatsApp.
     */
    fun openSelectedWhatsApp(
        context: Context,
        account: WhatsAppAccount,
        rawPhone: String,
        message: String
    ): WhatsAppDispatchResult {
        val cleanDigits = rawPhone.replace(Regex("[^\\d]"), "")
        if (cleanDigits.length < 5) {
            return WhatsAppDispatchResult.InvalidPhone("Please provide a valid WhatsApp phone number with country code.")
        }

        if (!isPackageInstalled(context, account.packageName)) {
            return WhatsAppDispatchResult.AccountUnavailable(account)
        }

        val uri = Uri.parse(
            "https://api.whatsapp.com/send?phone=$cleanDigits&text=${Uri.encode(message)}"
        )
        val intent = Intent(Intent.ACTION_VIEW, uri).apply {
            setPackage(account.packageName)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }

        return try {
            context.startActivity(intent)
            WhatsAppDispatchResult.Opened
        } catch (_: Exception) {
            WhatsAppDispatchResult.AccountUnavailable(account)
        }
    }
}
