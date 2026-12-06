package com.callcrm.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val NavyPrimary = Color(0xFF0B1F3A)
val ProfessionalBlue = Color(0xFF1D4ED8)
val LightGreyBackground = Color(0xFFF4F6FA)
val CardWhite = Color(0xFFFFFFFF)
val BorderSlate = Color(0xFFE2E8F0)

private val CallCrmLightColors = lightColorScheme(
    primary = ProfessionalBlue,
    onPrimary = Color.White,
    secondary = NavyPrimary,
    onSecondary = Color.White,
    background = LightGreyBackground,
    onBackground = Color(0xFF0F172A),
    surface = CardWhite,
    onSurface = Color(0xFF0F172A),
    outline = BorderSlate
)

@Composable
fun CallCrmTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = CallCrmLightColors,
        content = content
    )
}
