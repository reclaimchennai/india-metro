package city.reclaimchennai.metro.ui

import android.content.res.Configuration
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.painter.BitmapPainter
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.graphics.ImageBitmap
import city.reclaimchennai.metro.CityInfo
import city.reclaimchennai.metro.Language
import city.reclaimchennai.metro.R
import java.util.Locale

/** Native strings in the language chosen in the app (not the phone's), switching without a restart. */
@Composable
fun Localized(lang: String, rtl: Boolean, content: @Composable () -> Unit) {
    val base = LocalContext.current
    val cfg = LocalConfiguration.current
    // These find the activity through the context; keep them pointing at it.
    val results = androidx.activity.compose.LocalActivityResultRegistryOwner.current
    val back = androidx.activity.compose.LocalOnBackPressedDispatcherOwner.current
    val ctx = remember(lang, cfg) {
        val c = Configuration(cfg)
        val locale = Locale.forLanguageTag(lang)
        c.setLocale(locale)
        c.setLayoutDirection(locale)
        base.createConfigurationContext(c)
    }
    CompositionLocalProvider(
        androidx.activity.compose.LocalActivityResultRegistryOwner provides results!!,
        androidx.activity.compose.LocalOnBackPressedDispatcherOwner provides back!!,
        LocalContext provides ctx,
        LocalConfiguration provides ctx.resources.configuration,
        LocalLayoutDirection provides if (rtl) LayoutDirection.Rtl else LayoutDirection.Ltr,
        content = content,
    )
}

/** Press feedback shared by every tappable thing: a small spring squash and a tick. */
@Composable
fun Modifier.pressable(role: Role = Role.Button, enabled: Boolean = true, onClick: () -> Unit): Modifier {
    val source = remember { MutableInteractionSource() }
    val pressed by source.collectIsPressedAsState()
    val k by animateFloatAsState(if (pressed) 0.96f else 1f, spring(dampingRatio = 0.6f, stiffness = Spring.StiffnessMediumLow), label = "press")
    val haptic = LocalHapticFeedback.current
    return this
        .scale(k)
        .clickable(source, indication = null, enabled = enabled, role = role) {
            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
            onClick()
        }
}

/** A landmark pixel sprite, scaled without smoothing to fit `box`, standing on its baseline. */
@Composable
fun CitySprite(city: CityInfo, selected: Boolean, box: Dp, modifier: Modifier = Modifier) {
    val p = LocalPalette.current
    val ctx = LocalContext.current
    val id = remember(city.id, selected, p.dark) { city.sprite(ctx, mono = !selected, night = p.dark) }
    val bmp: ImageBitmap = ImageBitmap.imageResource(id)
    val painter = remember(bmp) { BitmapPainter(bmp, filterQuality = FilterQuality.None) }
    Box(modifier.size(box), contentAlignment = Alignment.BottomCenter) {
        Image(
            painter, contentDescription = null, contentScale = ContentScale.Fit,
            alignment = Alignment.BottomCenter,
            modifier = Modifier.size(box).graphicsLayer { alpha = if (selected) 1f else if (p.dark) 0.9f else 0.85f },
        )
    }
}

/** Metro systems as a grid of landmarks: grey pictograms, the chosen one in colour with a dot. */
@Composable
fun CityGrid(cities: List<CityInfo>, lang: String, current: String, onPick: (String) -> Unit, modifier: Modifier = Modifier) {
    val p = LocalPalette.current
    Column(modifier, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        cities.chunked(3).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                row.forEach { c ->
                    val on = c.id == current
                    val bg by animateColorAsState(if (on) p.raised else p.paper, tween(220), label = "tile")
                    val edge by animateColorAsState(if (on) p.ink else p.hairline, tween(220), label = "edge")
                    Column(
                        Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(18.dp))
                            .background(bg)
                            .border(if (on) 2.dp else 1.dp, edge, RoundedCornerShape(18.dp))
                            .pressable(Role.RadioButton) { onPick(c.id) }
                            .padding(top = 14.dp, bottom = 12.dp, start = 6.dp, end = 6.dp)
                            .semantics { contentDescription = c.name(lang) },
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        CitySprite(c, selected = on, box = 58.dp)
                        Spacer(Modifier.height(10.dp))
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            if (on) {
                                Box(Modifier.size(7.dp).clip(CircleShape).background(p.ok))
                                Spacer(Modifier.width(5.dp))
                            }
                            // One line, shrinking for long names (ஹைதராபாத், অসমীয়া spellings) instead of breaking mid-word.
                            androidx.compose.foundation.text.BasicText(
                                c.name(lang), style = Type.label.copy(color = p.ink, textAlign = TextAlign.Center), maxLines = 1,
                                autoSize = androidx.compose.foundation.text.TextAutoSize.StepBased(minFontSize = 9.sp, maxFontSize = 15.sp, stepSize = 0.5.sp),
                            )
                        }
                        Text(c.agency, style = Type.small, color = p.inkFaint, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
                repeat(3 - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

/** Every language by its own name, two to a row. */
@Composable
fun LanguageGrid(languages: List<Language>, current: String, onPick: (String) -> Unit, modifier: Modifier = Modifier) {
    val p = LocalPalette.current
    Column(modifier, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        languages.chunked(2).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                row.forEach { l ->
                    val on = l.id == current
                    val bg by animateColorAsState(if (on) p.ink else p.raised, tween(200), label = "lang")
                    val fg by animateColorAsState(if (on) p.paper else p.ink, tween(200), label = "langfg")
                    Box(
                        Modifier
                            .weight(1f)
                            .heightIn(min = 56.dp)
                            .clip(RoundedCornerShape(16.dp))
                            .background(bg)
                            .border(1.dp, if (on) Color.Transparent else p.hairline, RoundedCornerShape(16.dp))
                            .pressable(Role.RadioButton) { onPick(l.id) }
                            .padding(horizontal = 16.dp, vertical = 14.dp),
                        contentAlignment = Alignment.CenterStart,
                    ) {
                        Text(l.native, style = Type.heading, color = fg)
                    }
                }
                if (row.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
}

/** The light/dark switch from police.reclaimchennai.city: amber track with a sun by day, indigo with a moon by night. */
@Composable
fun ThemeToggle(dark: Boolean, onToggle: (Boolean) -> Unit, modifier: Modifier = Modifier) {
    val x by animateDpAsState(if (dark) 24.dp else 0.dp, spring(dampingRatio = 0.62f, stiffness = 500f), label = "thumb")
    val t by animateFloatAsState(if (dark) 1f else 0f, tween(300), label = "track")
    val track = Brush.linearGradient(
        listOf(lerp(Color(0xFFFDE68A), Color(0xFF1E1B4B), t), lerp(Color(0xFFFBBF24), Color(0xFF312E81), t)),
    )
    val sun = ImageBitmap.imageResource(R.drawable.toggle_sun)
    val moon = ImageBitmap.imageResource(R.drawable.toggle_moon)
    val label = androidx.compose.ui.res.stringResource(if (dark) R.string.light_mode else R.string.dark_mode)
    Box(
        modifier
            .size(width = 56.dp, height = 32.dp)
            .semantics { contentDescription = label }
            .pressable(Role.Switch) { onToggle(!dark) },
        contentAlignment = Alignment.CenterStart,
    ) {
        Box(
            Modifier.size(width = 56.dp, height = 32.dp).clip(CircleShape).background(track)
                .border(1.dp, lerp(Color(0x1F17181A), Color(0xFF1E293B), t), CircleShape),
        )
        Row(Modifier.padding(horizontal = 7.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Image(BitmapPainter(sun), null, Modifier.size(18.dp).graphicsLayer { alpha = 1f - 0.55f * t })
            Image(BitmapPainter(moon), null, Modifier.size(18.dp).graphicsLayer { alpha = 0.5f + 0.5f * t })
        }
        Box(
            Modifier.offset(x = 3.dp + x).size(26.dp)
                .shadow(4.dp, CircleShape, ambientColor = Color(0x400F172A), spotColor = Color(0x400F172A))
                .clip(CircleShape)
                .background(lerp(Color.White, Color(0xFFFEF3C7), t)),
        )
    }
}

private fun lerp(a: Color, b: Color, t: Float) = androidx.compose.ui.graphics.lerp(a, b, t)

/** Three bars that turn into a cross as `open` goes 0 → 1. */
@Composable
fun MenuGlyph(open: Float, color: Color, modifier: Modifier = Modifier) {
    Canvas(modifier.size(22.dp)) {
        val w = size.width; val h = size.height; val sw = 2.2.dp.toPx()
        val cx = w / 2; val cy = h / 2; val half = w * 0.42f
        val gap = h * 0.27f * (1 - open)
        val ang = 45f * open
        fun bar(dy: Float, deg: Float, len: Float) {
            val r = Math.toRadians(deg.toDouble())
            val dx = (Math.cos(r) * len).toFloat(); val ddy = (Math.sin(r) * len).toFloat()
            drawLine(color, Offset(cx - dx, cy + dy - ddy), Offset(cx + dx, cy + dy + ddy), sw, StrokeCap.Round)
        }
        bar(-gap, ang, half)
        if (open < 0.98f) drawLine(color.copy(alpha = color.alpha * (1 - open)), Offset(cx - half * (1 - open), cy), Offset(cx + half * (1 - open), cy), sw, StrokeCap.Round)
        bar(gap, -ang, half)
    }
}

/** The one control on the map: a floating round button. */
@Composable
fun MenuButton(onClick: () -> Unit, badge: Boolean, modifier: Modifier = Modifier) {
    val p = LocalPalette.current
    val desc = androidx.compose.ui.res.stringResource(R.string.menu)
    Box(modifier.size(48.dp)) {
        Box(
            Modifier
                .size(48.dp)
                .shadow(10.dp, CircleShape, ambientColor = Color(0x2917181A), spotColor = Color(0x4017181A))
                .clip(CircleShape)
                .background(p.raised)
                .semantics { contentDescription = desc }
                .pressable { onClick() },
            contentAlignment = Alignment.Center,
        ) { MenuGlyph(0f, p.ink) }
        if (badge) Box(Modifier.align(Alignment.TopEnd).offset((-2).dp, 2.dp).size(11.dp).clip(CircleShape).background(p.danger).border(2.dp, p.raised, CircleShape))
    }
}

/** The big full-width action at the bottom of a screen. */
@Composable
fun PrimaryButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, busy: Boolean = false) {
    val p = LocalPalette.current
    Box(
        modifier
            .fillMaxWidth()
            .height(58.dp)
            .clip(RoundedCornerShape(18.dp))
            .background(p.ink)
            .pressable(enabled = !busy) { onClick() },
        contentAlignment = Alignment.Center,
    ) {
        if (busy) androidx.compose.material3.CircularProgressIndicator(Modifier.size(22.dp), color = p.paper, strokeWidth = 2.5.dp)
        else Text(text, style = Type.heading, color = p.paper)
    }
}

/** The India Metro roundel, drawn. */
@Composable
fun Roundel(size: Dp, modifier: Modifier = Modifier) {
    val p = LocalPalette.current
    Canvas(modifier.size(size)) {
        val s = this.size.width / 512f
        drawCircle(p.ink, radius = 120 * s, center = center, style = androidx.compose.ui.graphics.drawscope.Stroke(52 * s))
        drawRoundRect(p.danger, topLeft = Offset(60 * s, 234 * s), size = androidx.compose.ui.geometry.Size(392 * s, 44 * s),
            cornerRadius = androidx.compose.ui.geometry.CornerRadius(22 * s))
    }
}
