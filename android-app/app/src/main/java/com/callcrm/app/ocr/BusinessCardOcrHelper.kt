package com.callcrm.app.ocr

import android.content.Context
import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.tasks.await

data class ScannedCardFields(
    val customerName: String = "",
    val companyName: String = "",
    val designation: String = "",
    val phoneNumber: String = "",
    val email: String = "",
    val address: String = "",
    val rawText: String = ""
)

object BusinessCardOcrHelper {

    suspend fun extractFromUri(context: Context, imageUri: Uri): ScannedCardFields {
        val image = InputImage.fromFilePath(context, imageUri)
        val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        val visionText = recognizer.process(image).await()
        val lines = visionText.text.lines().map { it.trim() }.filter { it.isNotBlank() }

        var email = ""
        var phone = ""
        var company = ""
        var name = ""
        var designation = ""
        val addressLines = mutableListOf<String>()

        val emailRegex = Regex("[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}")
        val phoneRegex = Regex("(\\+?\\d[\\d\\s\\-()]{6,18}\\d)")
        val roleKeywords = listOf("manager", "director", "ceo", "sales", "engineer", "executive", "head", "owner", "founder")
        val companyKeywords = listOf("llc", "ltd", "inc", "corp", "trading", "industries", "enterprises", "group", "co.")

        for (line in lines) {
            if (email.isEmpty()) {
                emailRegex.find(line)?.let { email = it.value }
            }
            if (phone.isEmpty()) {
                phoneRegex.find(line)?.let { phone = it.value }
            }
            val lower = line.lowercase()
            if (company.isEmpty() && companyKeywords.any { lower.contains(it) }) {
                company = line
            } else if (designation.isEmpty() && roleKeywords.any { lower.contains(it) }) {
                designation = line
            } else if (name.isEmpty() && !line.contains("@") && !line.any { it.isDigit() } && line.split(" ").size in 2..4) {
                name = line
            } else if (line.any { it.isDigit() } && !line.contains("@") && phone != line && (lower.contains("road") || lower.contains("st") || lower.contains("box") || lower.contains("floor") || lower.contains("dubai") || lower.contains("city"))) {
                addressLines.add(line)
            }
        }

        if (company.isEmpty() && lines.isNotEmpty() && lines.first() != name) {
            company = lines.first()
        }

        return ScannedCardFields(
            customerName = name,
            companyName = company,
            designation = designation,
            phoneNumber = phone,
            email = email,
            address = addressLines.joinToString(", "),
            rawText = visionText.text
        )
    }
}
