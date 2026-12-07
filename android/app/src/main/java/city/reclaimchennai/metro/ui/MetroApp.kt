package city.reclaimchennai.metro.ui

import android.view.ViewGroup
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.systemBars
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.GenericShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.layout
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.view.WindowCompat
import city.reclaimchennai.metro.AppModel
import city.reclaimchennai.metro.R
import city.reclaimchennai.metro.map.MetroMapView
import kotlin.math.hypot

@Composable
fun MetroApp(model: AppModel, onExit: () -> Unit) {
    MetroTheme(dark = model.dark) {
        val p = LocalPalette.current
        val view = LocalView.current
        LaunchedEffect(model.dark) {
            val win = (view.context as android.app.Activity).window
            WindowCompat.getInsetsController(win, view).run {
                isAppearanceLightStatusBars = !model.dark
                isAppearanceLightNavigationBars = !model.dark
            }
        }

        // Back on the map: close what the map has open, then leave (the app stays warm in the background).
        BackHandler(enabled = !model.welcome && !model.menuOpen) {
            when {
                model.nativeMap && !model.webOverlay && (model.from != null || model.to != null) -> model.clearRoute()
                model.nativeMap && !model.webOverlay -> onExit()
                model.nativeMap -> model.web.back(!model.onMap) { handled -> if (!handled) model.webOverlay = false }
                else -> model.web.back(!model.onMap) { handled -> if (!handled) onExit() }
            }
        }

        Box(Modifier.fillMaxSize().background(p.mapBg)) {
            // The map, inside the system bars; the bars take the map's own colour.
            if (model.nativeMap) {
                // The native map (bundles from metro2.0), drawn on the GPU.
                AndroidView(
                    factory = { ctx ->
                        MetroMapView(ctx, model.store).also { v ->
                            model.mapView = v
                            v.listener = object : MetroMapView.Listener {
                                override fun onStationTap(id: String) = model.tapStation(id)
                            }
                        }
                    },
                    modifier = Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.systemBars),
                )
                LaunchedEffect(model.city, model.dark, model.lang) { model.mapView?.show(model.city, model.dark, model.lang) }
                LaunchedEffect(model.from, model.to, model.trips, model.activeTrip) { model.showRouteOnMap() }
            }
            // The web page: the whole map for cities without a bundle, else only web-only pages over the native map.
            if (!model.nativeMap || model.webOverlay) {
                androidx.compose.runtime.key(model.webGeneration) {
                    AndroidView(
                        factory = { model.web.view.also { (it.parent as? ViewGroup)?.removeView(it) } },
                        modifier = Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.systemBars),
                    )
                }
            }

            // Switching city: the old map, held as a picture, dissolves into the new one as it flies in.
            model.snapshot?.let { snap ->
                val a by animateFloatAsState(
                    if (model.switching) 1f else 0f,
                    if (model.switching) tween(0) else tween(560, easing = androidx.compose.animation.core.FastOutSlowInEasing),
                    label = "dissolve",
                    finishedListener = { if (!model.switching) model.snapshot = null },
                )
                androidx.compose.foundation.Image(
                    androidx.compose.ui.graphics.painter.BitmapPainter(snap), contentDescription = null,
                    modifier = Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.systemBars).graphicsLayer {
                        alpha = a
                        val k = 1f + (1f - a) * 0.08f // the old map drifts slightly toward you as it fades
                        scaleX = k; scaleY = k
                    },
                )
            }

            Localized(model.lang, model.cities.language(model.lang).rtl) {
                // The route card (native map), or the hint for the next tap.
                if (model.nativeMap && !model.webOverlay && !model.welcome) {
                    val ctx = androidx.compose.ui.platform.LocalContext.current
                    Box(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.systemBars)) {
                        if (model.trips.isNotEmpty() && model.to != null) {
                            TripCard(
                                model.trips, model.activeTrip, model.words, model.dark,
                                onSelect = model::selectTrip, onSwap = model::swapRoute, onClear = model::clearRoute,
                                onShare = {
                                    val send = android.content.Intent(android.content.Intent.ACTION_SEND).setType("text/plain")
                                        .putExtra(android.content.Intent.EXTRA_TEXT, model.shareLink())
                                    ctx.startActivity(android.content.Intent.createChooser(send, null))
                                },
                            )
                        } else {
                            val hint = if (model.from == null) model.words["choose_from"] ?: "Tap your start station"
                                else model.words["choose_to"] ?: "Now tap your destination"
                            Text(
                                hint, style = Type.label, color = p.paper,
                                modifier = Modifier.align(Alignment.BottomCenter).padding(bottom = 24.dp)
                                    .clip(androidx.compose.foundation.shape.CircleShape).background(p.ink)
                                    .padding(horizontal = 20.dp, vertical = 12.dp),
                            )
                        }
                    }
                }

                var origin by remember { mutableStateOf(Offset.Zero) }
                if (!model.welcome && model.onMap && model.map.panel == null) {
                    MenuButton(
                        onClick = { model.openMenu() },
                        badge = model.map.disrupted,
                        modifier = Modifier
                            .align(Alignment.TopEnd)
                            .windowInsetsPadding(WindowInsets.systemBars)
                            .padding(top = 12.dp, end = 12.dp)
                            .onGloballyPositioned { origin = it.boundsInRoot().center },
                    )
                }

                // The menu grows out of the button as a circle and folds back into it.
                val reveal = animateFloatAsState(
                    if (model.menuOpen) 1f else 0f,
                    tween(if (model.menuOpen) 520 else 380, easing = androidx.compose.animation.core.CubicBezierEasing(0.32f, 0.72f, 0f, 1f)),
                    label = "reveal",
                )
                // Built and laid out once and kept, so opening is only the reveal (no first-frame stall).
                // The reveal is read only while drawing: each frame re-clips the layer, nothing recomposes.
                if (!model.welcome) {
                    Box(
                        Modifier
                            .fillMaxSize()
                            // closed: no size, so it takes no touches from the map underneath
                            .layout { m, c ->
                                if (reveal.value <= 0.001f) layout(0, 0) {}
                                else m.measure(c).let { pl -> layout(pl.width, pl.height) { pl.place(0, 0) } }
                            }
                            .graphicsLayer {
                                val v = reveal.value
                                clip = true
                                shape = GenericShape { size, _ ->
                                    val far = maxOf(
                                        hypot(origin.x, origin.y), hypot(size.width - origin.x, origin.y),
                                        hypot(origin.x, size.height - origin.y), hypot(size.width - origin.x, size.height - origin.y),
                                    )
                                    addOval(Rect(origin, far * v)) // 0 when closed: nothing drawn, and no touches taken from the map
                                }
                            }
                            .background(p.paper),
                    ) {
                        // The circle is solid paper; the page inside settles in once it has room.
                        Box(Modifier.fillMaxSize().graphicsLayer {
                            val v = reveal.value
                            alpha = ((v - 0.35f) / 0.65f).coerceIn(0f, 1f)
                            translationY = (1f - v) * -32f
                        }) {
                            MenuPage(model, open = model.menuOpen, onClose = { model.closeMenu() })
                        }
                    }
                }

                // No connection and nothing saved yet (first launch offline).
                if (model.loadError && !model.map.ready) Offline { model.web.reload() }

                // First run: language and city, then a zoom into the map.
                AnimatedVisibility(
                    visible = model.welcome,
                    enter = fadeIn(tween(200)),
                    exit = fadeOut(tween(520)) + scaleOut(tween(620), targetScale = 1.12f),
                ) {
                    Welcome(model, onDone = {
                        model.prefs.onboarded = true
                        model.intro()
                        model.welcome = false
                    })
                }
            }
        }
    }
}

@Composable
private fun Offline(retry: () -> Unit) {
    val p = LocalPalette.current
    Column(
        Modifier.fillMaxSize().background(p.paper).windowInsetsPadding(WindowInsets.systemBars).padding(32.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Roundel(64.dp)
        Text(stringResource(R.string.offline_title), style = Type.title, color = p.ink, textAlign = TextAlign.Center)
        Text(stringResource(R.string.offline_body), style = Type.body, color = p.inkSoft, textAlign = TextAlign.Center)
        PrimaryButton(stringResource(R.string.retry), retry)
    }
}
