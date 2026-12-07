package city.reclaimchennai.metro.ui

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import city.reclaimchennai.metro.AppModel
import city.reclaimchennai.metro.BuildConfig
import city.reclaimchennai.metro.Notices
import city.reclaimchennai.metro.R

enum class Page { Main, City, Language, About, Feedback }

/** The settings page that grows out of the menu button. */
@Composable
fun MenuPage(model: AppModel, open: Boolean, onClose: () -> Unit) {
    val p = LocalPalette.current
    var page by remember { mutableStateOf(Page.Main) }
    BackHandler(enabled = open) { if (page != Page.Main) page = Page.Main else onClose() }
    // Closing returns to the top page for next time.
    androidx.compose.runtime.LaunchedEffect(open) { if (!open) { kotlinx.coroutines.delay(360); page = Page.Main } }

    Column(
        Modifier
            .fillMaxSize()
            .background(p.paper)
            .windowInsetsPadding(WindowInsets.statusBars),
    ) {
        AnimatedContent(
            targetState = page,
            transitionSpec = {
                val fwd = targetState != Page.Main
                (slideInHorizontally(tween(300)) { if (fwd) it / 3 else -it / 3 } + fadeIn(tween(240)))
                    .togetherWith(slideOutHorizontally(tween(300)) { if (fwd) -it / 3 else it / 3 } + fadeOut(tween(180)))
            },
            label = "menu",
        ) { pg ->
            when (pg) {
                Page.Main -> MainPage(model, onClose, go = { page = it })
                // A different metro goes straight to its map; the current one just returns to Settings.
                Page.City -> SubPage(stringResource(R.string.web_city), back = { page = Page.Main }) {
                    CityGrid(model.cities.cities, model.lang, model.city, { id ->
                        if (id == model.city) page = Page.Main else { model.chooseCity(id); onClose() }
                    })
                }
                // Picking a language returns to Settings, already in that language.
                Page.Language -> SubPage(stringResource(R.string.language), back = { page = Page.Main }) {
                    val scope = androidx.compose.runtime.rememberCoroutineScope()
                    LanguageGrid(model.cities.languages, model.lang, { id ->
                        model.chooseLang(id)
                        scope.launch { kotlinx.coroutines.delay(220); page = Page.Main }
                    })
                }
                Page.About -> SubPage(stringResource(R.string.about), back = { page = Page.Main }) { AboutContent() }
                Page.Feedback -> SubPage(stringResource(R.string.feedback), back = { page = Page.Main }) { FeedbackContent(model) }
            }
        }
    }
}

@Composable
private fun MainPage(model: AppModel, onClose: () -> Unit, go: (Page) -> Unit) {
    val p = LocalPalette.current
    val ctx = LocalContext.current
    val city = model.cities.city(model.city)
    var askedDenied by remember { mutableStateOf(false) }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) model.chooseNotify(true) else askedDenied = true
    }

    Column(Modifier.fillMaxSize()) {
        // Header: close on the left, light/dark on the right.
        Row(Modifier.fillMaxWidth().padding(start = 8.dp, end = 20.dp, top = 8.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            val close = stringResource(R.string.close)
            Box(Modifier.size(48.dp).clip(CircleShape).semantics { contentDescription = close }.pressable { onClose() }, contentAlignment = Alignment.Center) {
                MenuGlyph(1f, p.ink)
            }
            Spacer(Modifier.width(6.dp))
            Text(stringResource(R.string.settings), style = Type.title, color = p.ink, modifier = Modifier.weight(1f))
            ThemeToggle(model.dark, model::chooseDark)
        }

        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Spacer(Modifier.height(4.dp))
            // The metro system, as a big card.
            Card {
                Row(
                    Modifier.fillMaxWidth().pressable { go(Page.City) }.padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    CitySprite(city, selected = true, box = 56.dp)
                    Spacer(Modifier.width(16.dp))
                    Column(Modifier.weight(1f)) {
                        Text(stringResource(R.string.web_city).uppercase(), style = Type.caps, color = p.inkFaint)
                        Text(city.name(model.lang), style = Type.title, color = p.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(
                            "${city.lines} ${stringResource(R.string.web_lines)} · ${city.stations} ${stringResource(R.string.web_stations_count)} · ${city.agency}",
                            style = Type.small, color = p.inkSoft, maxLines = 1, overflow = TextOverflow.Ellipsis,
                        )
                    }
                    Chevron()
                }
            }

            Card {
                Row1(stringResource(R.string.language), value = model.cities.language(model.lang).native) { go(Page.Language) }
                Divider()
                Column(Modifier.padding(horizontal = 18.dp, vertical = 14.dp)) {
                    Text(stringResource(R.string.map_view), style = Type.label, color = p.ink)
                    Spacer(Modifier.height(10.dp))
                    Segmented(
                        listOf("schematic" to stringResource(R.string.web_schematic), "geo" to stringResource(R.string.web_geographic)),
                        model.map.view, model::chooseView,
                    )
                }
                if (model.map.hasFuture) {
                    Divider()
                    RowSwitch(stringResource(R.string.web_future_lines), null, model.map.future, onChange = model::chooseFuture)
                    Divider()
                    Row1(stringResource(R.string.web_timeline), value = null) { model.openPanel("openTimeline()") }
                }
                Divider()
                Row1(stringResource(R.string.service_status), value = null, dot = model.map.disrupted) { model.openPanel("openService()") }
            }

            Card {
                RowSwitch(
                    stringResource(R.string.notifications),
                    stringResource(R.string.notifications_sub, city.name(model.lang)),
                    model.notify && Notices.allowed(ctx),
                ) { on ->
                    when {
                        !on -> model.chooseNotify(false)
                        Notices.allowed(ctx) -> model.chooseNotify(true)
                        Build.VERSION.SDK_INT >= 33 && !askedDenied -> permission.launch(Manifest.permission.POST_NOTIFICATIONS)
                        else -> ctx.startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, ctx.packageName))
                    }
                }
                if (askedDenied && !Notices.allowed(ctx)) {
                    Text(stringResource(R.string.notifications_denied), style = Type.small, color = p.danger, modifier = Modifier.padding(start = 18.dp, end = 18.dp, bottom = 14.dp))
                }
            }
            // Experimental: the 3D map, the Builder and the posters.
            Card {
                Text(stringResource(R.string.experimental).uppercase(), style = Type.caps, color = p.inkFaint, modifier = Modifier.padding(start = 18.dp, top = 14.dp))
                RowSwitch(
                    stringResource(R.string.three_d_map),
                    when {
                        model.no3d -> stringResource(R.string.three_d_unsupported)
                        model.map.has3d -> stringResource(R.string.three_d_sub)
                        else -> stringResource(R.string.three_d_unavailable)
                    },
                    model.map.threeD,
                    enabled = model.map.has3d && !model.no3d,
                ) { on -> model.choose3d(on) }
                Divider()
                Row1(stringResource(R.string.web_builder), value = null) { onClose(); model.openPage("/builder/?city=${model.city}") }
                Divider()
                Row1(stringResource(R.string.web_posters), value = null) { onClose(); model.openPage("/posters/") }
            }

            Spacer(Modifier.height(8.dp))
        }

        // Footer: About and Feedback.
        Row(
            Modifier.fillMaxWidth().windowInsetsPadding(WindowInsets.navigationBars).padding(horizontal = 20.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            FooterLink(stringResource(R.string.about)) { go(Page.About) }
            Text("·", style = Type.label, color = p.inkFaint, modifier = Modifier.padding(horizontal = 4.dp))
            FooterLink(stringResource(R.string.feedback)) { go(Page.Feedback) }
            Spacer(Modifier.weight(1f))
            Text("v${BuildConfig.VERSION_NAME}", style = Type.small, color = p.inkFaint)
        }
    }
}

@Composable
private fun SubPage(title: String, back: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    val p = LocalPalette.current
    Column(Modifier.fillMaxSize()) {
        Row(Modifier.fillMaxWidth().padding(start = 8.dp, end = 20.dp, top = 8.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            val desc = stringResource(R.string.back)
            Box(Modifier.size(48.dp).clip(CircleShape).semantics { contentDescription = desc }.pressable { back() }, contentAlignment = Alignment.Center) {
                BackArrow(p.ink)
            }
            Spacer(Modifier.width(6.dp))
            Text(title, style = Type.title, color = p.ink)
        }
        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()).windowInsetsPadding(WindowInsets.navigationBars)
                .padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 24.dp),
            content = content,
        )
    }
}

@Composable
fun Card(content: @Composable ColumnScope.() -> Unit) {
    val p = LocalPalette.current
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(p.raised).border(1.dp, p.hairline, RoundedCornerShape(20.dp)),
        content = content,
    )
}

@Composable
private fun Divider() {
    val p = LocalPalette.current
    Box(Modifier.fillMaxWidth().padding(start = 18.dp).height(1.dp).background(p.hairline))
}

@Composable
private fun Row1(title: String, value: String?, dot: Boolean = false, onClick: () -> Unit) {
    val p = LocalPalette.current
    Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).pressable { onClick() }.padding(horizontal = 18.dp, vertical = 14.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(title, style = Type.label, color = p.ink, modifier = Modifier.weight(1f))
        if (dot) { Box(Modifier.size(9.dp).clip(CircleShape).background(p.danger)); Spacer(Modifier.width(10.dp)) }
        if (value != null) { Text(value, style = Type.label, color = p.inkSoft); Spacer(Modifier.width(8.dp)) }
        Chevron()
    }
}

@Composable
private fun RowSwitch(title: String, sub: String?, checked: Boolean, enabled: Boolean = true, onChange: (Boolean) -> Unit) {
    val p = LocalPalette.current
    Row(
        Modifier.fillMaxWidth().heightIn(min = 56.dp).graphicsLayer { alpha = if (enabled) 1f else 0.5f }
            .pressable(Role.Switch, enabled = enabled) { onChange(!checked) }.padding(horizontal = 18.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text(title, style = Type.label, color = p.ink)
            if (sub != null) { Spacer(Modifier.height(3.dp)); Text(sub, style = Type.small, color = p.inkSoft) }
        }
        Spacer(Modifier.width(12.dp))
        Switch(
            checked, onCheckedChange = onChange, enabled = enabled,
            colors = SwitchDefaults.colors(
                checkedThumbColor = p.paper, checkedTrackColor = p.ink, checkedBorderColor = p.ink,
                uncheckedThumbColor = p.inkFaint, uncheckedTrackColor = p.sunken, uncheckedBorderColor = p.hairline,
            ),
        )
    }
}

@Composable
private fun Segmented(options: List<Pair<String, String>>, value: String, onPick: (String) -> Unit) {
    val p = LocalPalette.current
    Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(p.sunken).padding(4.dp)) {
        options.forEach { (id, label) ->
            val on = id == value
            Box(
                Modifier.weight(1f).height(42.dp).clip(RoundedCornerShape(11.dp))
                    .background(if (on) p.raised else Color.Transparent)
                    .pressable(Role.RadioButton) { onPick(id) },
                contentAlignment = Alignment.Center,
            ) { Text(label, style = Type.label, color = if (on) p.ink else p.inkSoft) }
        }
    }
}

@Composable
private fun FooterLink(text: String, onClick: () -> Unit) {
    val p = LocalPalette.current
    Text(text, style = Type.label, color = p.ink, modifier = Modifier.clip(RoundedCornerShape(8.dp)).pressable { onClick() }.padding(horizontal = 8.dp, vertical = 10.dp))
}

@Composable
private fun Chevron(size: Dp = 16.dp) {
    val p = LocalPalette.current
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    Canvas(Modifier.size(size).graphicsLayer { scaleX = if (rtl) -1f else 1f }) {
        val w = this.size.width; val sw = 2.dp.toPx()
        drawLine(p.inkFaint, Offset(w * 0.35f, w * 0.2f), Offset(w * 0.68f, w * 0.5f), sw, StrokeCap.Round)
        drawLine(p.inkFaint, Offset(w * 0.68f, w * 0.5f), Offset(w * 0.35f, w * 0.8f), sw, StrokeCap.Round)
    }
}

@Composable
private fun BackArrow(color: Color) {
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    Canvas(Modifier.size(22.dp).graphicsLayer { scaleX = if (rtl) -1f else 1f }) {
        val w = size.width; val sw = 2.2.dp.toPx()
        drawLine(color, Offset(w * 0.15f, w * 0.5f), Offset(w * 0.85f, w * 0.5f), sw, StrokeCap.Round)
        drawLine(color, Offset(w * 0.15f, w * 0.5f), Offset(w * 0.45f, w * 0.2f), sw, StrokeCap.Round)
        drawLine(color, Offset(w * 0.15f, w * 0.5f), Offset(w * 0.45f, w * 0.8f), sw, StrokeCap.Round)
    }
}

@Composable
private fun AboutContent() {
    val p = LocalPalette.current
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Roundel(44.dp)
            Spacer(Modifier.width(12.dp))
            Column {
                Text(stringResource(R.string.web_app_title), style = Type.title, color = p.ink)
                Text(stringResource(R.string.about_version, BuildConfig.VERSION_NAME), style = Type.small, color = p.inkFaint)
            }
        }
        Text(stringResource(R.string.about_body), style = Type.body, color = p.ink)
        Card {
            Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(stringResource(R.string.about_data_h).uppercase(), style = Type.caps, color = p.inkFaint)
                Text(stringResource(R.string.about_data), style = Type.body, color = p.ink)
            }
        }
        Card {
            Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(stringResource(R.string.about_credits_h).uppercase(), style = Type.caps, color = p.inkFaint)
                Text("React (MIT) · MapLibre GL JS (BSD-3) · PMTiles (BSD-3) · Schibsted Grotesk (OFL) · Noto Sans (OFL) · AndroidX (Apache 2.0)", style = Type.body, color = p.ink)
            }
        }
        Text(stringResource(R.string.about_unofficial), style = Type.small, color = p.inkSoft)
    }
}
