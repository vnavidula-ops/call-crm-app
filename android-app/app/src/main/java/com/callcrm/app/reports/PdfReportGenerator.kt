package com.callcrm.app.reports

import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Paint
import android.graphics.pdf.PdfDocument
import androidx.core.content.FileProvider
import com.callcrm.app.model.*
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object PdfReportGenerator {

    private fun createReportFile(context: Context, fileName: String): File {
        val dir = File(context.cacheDir, "reports").apply { mkdirs() }
        return File(dir, fileName)
    }

    private fun drawHeader(
        canvas: android.graphics.Canvas,
        pageWidth: Int,
        companyName: String,
        reportTitle: String,
        dateRange: String
    ) {
        val bgPaint = Paint().apply { color = Color.rgb(11, 31, 58) }
        canvas.drawRect(0f, 0f, pageWidth.toFloat(), 68f, bgPaint)

        val titlePaint = Paint().apply {
            color = Color.WHITE
            textSize = 16f
            isFakeBoldText = true
        }
        val subPaint = Paint().apply {
            color = Color.rgb(203, 213, 225)
            textSize = 10f
        }
        val genDate = SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US).format(Date())
        canvas.drawText(companyName, 24f, 28f, titlePaint)
        canvas.drawText("$reportTitle | Range: $dateRange | Generated: $genDate", 24f, 48f, subPaint)
    }

    private fun drawFooter(canvas: android.graphics.Canvas, pageWidth: Int, pageHeight: Int, pageNum: Int) {
        val paint = Paint().apply {
            color = Color.GRAY
            textSize = 9f
        }
        canvas.drawText("Call CRM — Confidential Report", 24f, pageHeight - 18f, paint)
        canvas.drawText("Page $pageNum", pageWidth - 65f, pageHeight - 18f, paint)
    }

    // REPORT 1: CALL RECORDS REPORT
    fun generateCallRecordsPdf(
        context: Context,
        calls: List<CallRecord>,
        settings: AppSettings,
        dateRangeLabel: String
    ): File {
        val doc = PdfDocument()
        val pageWidth = 842
        val pageHeight = 595
        var pageNumber = 1
        var page = doc.startPage(PdfDocument.PageInfo.Builder(pageWidth, pageHeight, pageNumber).create())
        var canvas = page.canvas
        drawHeader(canvas, pageWidth, settings.companyName, "Report 1: Call Records Report", dateRangeLabel)

        val textPaint = Paint().apply { color = Color.BLACK; textSize = 9f }
        val boldPaint = Paint().apply { color = Color.rgb(29, 78, 216); textSize = 9.5f; isFakeBoldText = true }

        var y = 92f
        canvas.drawText(
            "Total: ${calls.size} | Incoming: ${calls.count { it.direction == "INCOMING" }} | Outgoing: ${calls.count { it.direction == "OUTGOING" }} | Missed: ${calls.count { it.direction == "MISSED" }}",
            24f, y, boldPaint
        )
        y += 22f
        canvas.drawText("Customer | Company | Phone | Dir | Source | Date Time | Dur | Staff | Result", 24f, y, boldPaint)
        y += 14f

        for (c in calls) {
            if (y > pageHeight - 40) {
                drawFooter(canvas, pageWidth, pageHeight, pageNumber)
                doc.finishPage(page)
                pageNumber++
                page = doc.startPage(PdfDocument.PageInfo.Builder(pageWidth, pageHeight, pageNumber).create())
                canvas = page.canvas
                drawHeader(canvas, pageWidth, settings.companyName, "Report 1: Call Records Report", dateRangeLabel)
                y = 92f
            }
            val row = "${c.customerName.take(18)} | ${c.companyName.take(16)} | ${c.phoneNumber} | ${c.direction} | ${c.callSource} (${c.simCompanyLabel}) | ${c.callDate} ${c.callTime} | ${c.durationSeconds}s | ${c.staffName.take(12)} | ${c.callStatus}"
            canvas.drawText(row, 24f, y, textPaint)
            y += 15f
        }
        drawFooter(canvas, pageWidth, pageHeight, pageNumber)
        doc.finishPage(page)

        val file = createReportFile(context, "CallCRM_CallRecords.pdf")
        FileOutputStream(file).use { doc.writeTo(it) }
        doc.close()
        return file
    }

    // REPORT 2: BUSINESS AND CLOSED DEALS REPORT (Positive != Closed Business)
    fun generateBusinessDealsPdf(
        context: Context,
        deals: List<BusinessDeal>,
        settings: AppSettings,
        dateRangeLabel: String
    ): File {
        val doc = PdfDocument()
        val pageWidth = 842
        val pageHeight = 595
        var pageNumber = 1
        var page = doc.startPage(PdfDocument.PageInfo.Builder(pageWidth, pageHeight, pageNumber).create())
        var canvas = page.canvas
        drawHeader(canvas, pageWidth, settings.companyName, "Report 2: Business & Closed Deals Report", dateRangeLabel)

        val textPaint = Paint().apply { color = Color.BLACK; textSize = 9f }
        val boldPaint = Paint().apply { color = Color.rgb(29, 78, 216); textSize = 9.5f; isFakeBoldText = true }

        val positive = deals.count { it.stage == "Positive" }
        val negative = deals.count { it.stage == "Negative" }
        val closed = deals.filter { it.stage == "Closed Business" }
        val closedVal = closed.sumOf { it.businessValue }

        var y = 92f
        canvas.drawText(
            "Positive (Not Closed): $positive | Negative: $negative | Closed Business: ${closed.size} | Closed Value: $$closedVal",
            24f, y, boldPaint
        )
        y += 22f
        canvas.drawText("Customer | Company | Phone | Requirements | Stage | Value | Staff | Date", 24f, y, boldPaint)
        y += 14f

        for (d in deals) {
            if (y > pageHeight - 40) {
                drawFooter(canvas, pageWidth, pageHeight, pageNumber)
                doc.finishPage(page)
                pageNumber++
                page = doc.startPage(PdfDocument.PageInfo.Builder(pageWidth, pageHeight, pageNumber).create())
                canvas = page.canvas
                drawHeader(canvas, pageWidth, settings.companyName, "Report 2: Business & Closed Deals Report", dateRangeLabel)
                y = 92f
            }
            val row = "${d.customerName.take(18)} | ${d.companyName.take(16)} | ${d.contactNumber} | ${d.productRequirements.take(26)} | ${d.stage} | ${d.currency} ${d.businessValue} | ${d.staffName.take(12)} | ${d.dealDate}"
            canvas.drawText(row, 24f, y, textPaint)
            y += 15f
        }
        drawFooter(canvas, pageWidth, pageHeight, pageNumber)
        doc.finishPage(page)

        val file = createReportFile(context, "CallCRM_BusinessDeals.pdf")
        FileOutputStream(file).use { doc.writeTo(it) }
        doc.close()
        return file
    }

    // REPORT 3: MANAGEMENT SUMMARY REPORT
    fun generateManagementSummaryPdf(
        context: Context,
        calls: List<CallRecord>,
        visits: List<VisitRecord>,
        deals: List<BusinessDeal>,
        settings: AppSettings,
        dateRangeLabel: String
    ): File {
        val doc = PdfDocument()
        val pageWidth = 595
        val pageHeight = 842
        val page = doc.startPage(PdfDocument.PageInfo.Builder(pageWidth, pageHeight, 1).create())
        val canvas = page.canvas
        drawHeader(canvas, pageWidth, settings.companyName, "Report 3: Management Summary", dateRangeLabel)

        val boldPaint = Paint().apply { color = Color.rgb(11, 31, 58); textSize = 11f; isFakeBoldText = true }
        val textPaint = Paint().apply { color = Color.BLACK; textSize = 10f }

        var y = 100f
        val lines = listOf(
            "Total Calls: ${calls.size}",
            "Total Incoming Calls: ${calls.count { it.direction == "INCOMING" }}",
            "Total Outgoing Calls: ${calls.count { it.direction == "OUTGOING" }}",
            "Total Missed Calls: ${calls.count { it.direction == "MISSED" }}",
            "Total Visits: ${visits.size}",
            "Positive Customers (Open Pipeline): ${deals.count { it.stage == "Positive" }}",
            "Negative Customers: ${deals.count { it.stage == "Negative" }}",
            "Closed Business Deals: ${deals.count { it.stage == "Closed Business" }} (Value: $${deals.filter { it.stage == "Closed Business" }.sumOf { it.businessValue }})",
            "SIM 1 (${settings.sim1Label}) Calls: ${calls.count { it.callSource == "SIM 1" }}",
            "SIM 2 (${settings.sim2Label}) Calls: ${calls.count { it.callSource == "SIM 2" }}",
            "3CX VoIP Calls: ${calls.count { it.callSource == "3CX" }}"
        )

        canvas.drawText("Executive Summary Statistics", 24f, y, boldPaint)
        y += 20f
        for (line in lines) {
            canvas.drawText(line, 28f, y, textPaint)
            y += 18f
        }

        drawFooter(canvas, pageWidth, pageHeight, 1)
        doc.finishPage(page)

        val file = createReportFile(context, "CallCRM_ManagementSummary.pdf")
        FileOutputStream(file).use { doc.writeTo(it) }
        doc.close()
        return file
    }

    fun sharePdf(context: Context, file: File) {
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "application/pdf"
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(intent, "Share Call CRM Report"))
    }
}
