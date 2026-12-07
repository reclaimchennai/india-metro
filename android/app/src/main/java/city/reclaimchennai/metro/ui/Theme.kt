package city.reclaimchennai.metro.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import city.reclaimchennai.metro.R

/** The web app's colour tokens (metro2.0 src/styles.css), light and dark. */
@Immutable
data class Palette(
    val paper: Color, val raised: Color, val sunken: Color,
    val ink: Color, val inkSoft: Color, val inkFaint: Color, val hairline: Color,
    val danger: Color, val ok: Color, val mapBg: Color, val dark: Boolean,
)

val LightPalette = Palette(
    paper = Color(0xFFF4F2EC), raised = Color(0xFFFDFCF9), sunken = Color(0xFFEAE7DE),
    ink = Color(0xFF17181A), inkSoft = Color(0xFF55575C), inkFaint = Color(0xFF94969C), hairline = Color(0x1F17181A),
    danger = Color(0xFFD33F2E), ok = Color(0xFF2C8A4B), mapBg = Color.White, dark = false,
)
val DarkPalette = Palette(
    paper = Color(0xFF0D0F12), raised = Color(0xFF16191D), sunken = Color(0xFF08090B),
    ink = Color(0xFFECEBE6), inkSoft = Color(0xFFA8AAB0), inkFaint = Color(0xFF6B6E75), hairline = Color(0x24ECEBE6),
    danger = Color(0xFFEF6A5A), ok = Color(0xFF4CB271), mapBg = Color(0xFF111316), dark = true,
)

val LocalPalette = staticCompositionLocalOf { LightPalette }

@OptIn(ExperimentalTextApi::class)
private fun grotesk(w: Int) = Font(R.font.schibsted_grotesk, FontWeight(w), variationSettings = FontVariation.Settings(FontVariation.weight(w)))

/** Schibsted Grotesk, as on the site; Indic scripts fall back to the phone's Noto fonts. */
val Grotesk = FontFamily(grotesk(400), grotesk(500), grotesk(600), grotesk(700), grotesk(800))

object Type {
    val display = TextStyle(fontFamily = Grotesk, fontWeight = FontWeight.W800, fontSize = 30.sp, lineHeight = 34.sp, letterSpacing = (-0.6).sp)
    val title = TextStyle(fontFamily = Grotesk, fontWeight = FontWeight.W700, fontSize = 22.sp, lineHeight = 28.sp, letterSpacing = (-0.3).sp)
    val heading = TextStyle(fontFamily = Grotesk, fontWeight = FontWeight.W700, fontSize = 17.sp, lineHeight = 22.sp)
    val body = TextStyle(fontFamily = Grotesk, fontWeight = FontWeight.W400, fontSize = 16.sp, lineHeight = 23.sp)
    val label = TextStyle(fontFamily = Grotesk, fontWeight = FontWeight.W600, fontSize = 15.sp, lineHeight = 20.sp)
    val small = TextStyle(fontFamily = Grotesk, fontWeight = FontWeight.W500, fontSize = 13.sp, lineHeight = 18.sp)
    val caps = TextStyle(fontFamily = Grotesk, fontWeight = FontWeight.W700, fontSize = 12.sp, lineHeight = 16.sp, letterSpacing = 1.sp)
}

@Composable
fun MetroTheme(dark: Boolean, content: @Composable () -> Unit) {
    val p = if (dark) DarkPalette else LightPalette
    val scheme = (if (dark) darkColorScheme() else lightColorScheme()).copy(
        primary = p.ink, onPrimary = p.paper, background = p.paper, onBackground = p.ink,
        surface = p.raised, onSurface = p.ink, surfaceVariant = p.sunken, onSurfaceVariant = p.inkSoft,
        outline = p.hairline, error = p.danger,
    )
    CompositionLocalProvider(LocalPalette provides p) {
        MaterialTheme(colorScheme = scheme, content = content)
    }
}
