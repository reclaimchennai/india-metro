package city.reclaimchennai.metro

import android.app.UiModeManager
import android.content.Context
import android.os.Build
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.core.view.drawToBitmap
import city.reclaimchennai.metro.map.BundleStore
import city.reclaimchennai.metro.map.Engine
import city.reclaimchennai.metro.ui.Trip
import city.reclaimchennai.metro.ui.TripLeg
import city.reclaimchennai.metro.ui.parseTrips
import kotlinx.coroutines.launch
import city.reclaimchennai.metro.map.MetroMapView
import org.json.JSONObject

/** The native side's state: the user's choices, and what the map reports back. */
class AppModel(private val context: Context, val prefs: Prefs, val cities: Cities) {
    lateinit var web: MetroWeb
    /** Builds a WebView for the map (MainActivity); used again if the page's renderer dies. */
    lateinit var makeWeb: () -> MetroWeb
    /** Bumped when the WebView is replaced, so the screen picks up the new one. */
    var webGeneration by mutableStateOf(0)
        private set
    var no3d by mutableStateOf(prefs.no3d)
        private set

    // ---------- the native map (bundles exported from metro2.0) ----------
    val store = BundleStore(context)
    var mapView: MetroMapView? = null
    fun hasBundle(id: String) = runCatching { store.open(id, "bundle.json").close(); true }.getOrDefault(false)
    /** This city is drawn natively; the WebView is only for web-only pages and panels. */
    var nativeMap by mutableStateOf(hasBundle(prefs.city))
        private set
    var from by mutableStateOf<String?>(null)
        private set
    var to by mutableStateOf<String?>(null)
        private set
    /** The web page shown over the native map (service panel, timeline, Builder, posters, 3D). */
    var webOverlay by mutableStateOf(false)

    // ---------- routes, offline (the website's own route finder in the JS sandbox) ----------
    val engine = Engine(context, store)
    var trips by mutableStateOf<List<Trip>>(emptyList())
        private set
    var activeTrip by mutableStateOf(0)
        private set
    var words by mutableStateOf<Map<String, String>>(emptyMap())
        private set
    private val scope = kotlinx.coroutines.MainScope()
    private var planSeq = 0

    /** First tap is From, second To; tapping From again starts over; later taps move the destination. */
    fun tapStation(id: String) {
        when {
            from == null -> from = id
            id == from -> { from = null; to = null }
            else -> to = id
        }
        replan()
    }

    fun loadWords() {
        val l = lang
        scope.launch { engine.words(l)?.let { o -> if (l == lang) words = o.keys().asSequence().associateWith { o.getString(it) } } }
    }

    fun clearRoute() { from = null; to = null; replan() }
    fun swapRoute() { val f = from; from = to; to = f; replan() }
    fun selectTrip(i: Int) { activeTrip = i; showRouteOnMap() }

    private fun replan() {
        val f = from; val t = to
        val seq = ++planSeq
        if (f == null || t == null) { trips = emptyList(); showRouteOnMap(); return }
        val c = city; val l = lang
        scope.launch {
            val o = engine.plan(c, f, t, l) ?: return@launch
            if (seq != planSeq) return@launch
            val (ts, ws) = parseTrips(o)
            trips = ts; words = ws; activeTrip = 0
            showRouteOnMap()
        }
        showRouteOnMap()
    }

    fun showRouteOnMap() {
        val trip = trips.getOrNull(activeTrip)
        val legs = trip?.legs?.filterIsInstance<TripLeg.Ride>()?.map {
            Triple(it.line, it.stations, if (dark) it.colorDark else it.color)
        } ?: emptyList()
        mapView?.setSelection(from, to, if (from != null && to != null) legs else emptyList())
    }

    fun shareLink(): String =
        "https://metro.reclaimchennai.city/" + city + "?from=" + from?.replace('_', '-') + "&to=" + to?.replace('_', '-')


    /** Fly into the map (after the splash or the welcome screen). */
    fun intro() { if (nativeMap) mapView?.flyIn() else web.command("intro()") }

    var lang by mutableStateOf(prefs.lang)
        private set
    var city by mutableStateOf(prefs.city)
        private set
    var dark by mutableStateOf(prefs.dark)
        private set
    var notify by mutableStateOf(prefs.notify)
        private set
    var map by mutableStateOf(MapState())
        private set
    /** The old city's map, held over the new one while it loads, then dissolved away. */
    var snapshot by mutableStateOf<ImageBitmap?>(null)
    var switching by mutableStateOf(false)
        private set
    /** On the map page (not the Builder or Posters, which the menu opens in the same view). */
    var onMap by mutableStateOf(true)
        private set
    var welcome by mutableStateOf(!prefs.onboarded)

    init {
        if (nativeMap) map = MapState(ready = true, city = city, view = "schematic")
        loadWords()
    }
    var menuOpen by mutableStateOf(false)
        private set
    /** Set when the menu opened one of the map's panels: closing that panel brings the menu back. */
    private var returnToMenu = false
    /** The map as it was when the menu opened (taken by the GPU), ready for a city switch's dissolve. */
    private var mapShot: ImageBitmap? = null
    lateinit var window: android.view.Window

    fun openMenu() {
        captureMap { mapShot = it }
        menuOpen = true
    }

    fun closeMenu() { menuOpen = false }

    /** Close the menu and open one of the map's own panels; closing it returns to the menu. */
    fun openPanel(command: String) {
        returnToMenu = true
        menuOpen = false
        if (nativeMap) webOverlay = true
        web.command(command)
    }

    /** What is on screen over the map's area, copied by the GPU without stalling the UI. */
    private fun captureMap(done: (ImageBitmap) -> Unit) {
        val v: android.view.View = if (nativeMap) mapView ?: return else web.view
        if (v.width == 0 || v.height == 0) return
        val loc = IntArray(2).also { v.getLocationInWindow(it) }
        val bmp = android.graphics.Bitmap.createBitmap(v.width, v.height, android.graphics.Bitmap.Config.ARGB_8888)
        runCatching {
            android.view.PixelCopy.request(
                window, android.graphics.Rect(loc[0], loc[1], loc[0] + v.width, loc[1] + v.height), bmp,
                { if (it == android.view.PixelCopy.SUCCESS) done(bmp.asImageBitmap()) }, main,
            )
        }
    }
    var loadError by mutableStateOf(false)

    fun chooseLang(id: String) {
        lang = id; prefs.lang = id
        loadWords()
        if (from != null && to != null) replan()
        web.command("setLang(${JSONObject.quote(id)})")
    }

    fun chooseCity(id: String) {
        if (id == city && onMap) return
        // Hold a picture of the current map; the new one is swapped in underneath and fades in through it.
        snapshot = mapShot ?: runCatching { (if (nativeMap) mapView!! else web.view).drawToBitmap().asImageBitmap() }.getOrNull()
        mapShot = null
        switching = true
        city = id; prefs.city = id
        from = null; to = null
        if (hasBundle(id)) {
            // Native: the new city is drawn at once and flies in under the dissolving picture.
            nativeMap = true
            map = MapState(ready = true, city = id, view = "schematic")
            web.command("setCity(${JSONObject.quote(id)})") // keep the web panels on the same city
            main.postDelayed({ switching = false }, 120)
            return
        }
        nativeMap = false
        val q = JSONObject.quote(id)
        web.view.evaluateJavascript("if (window.metroApp) metroApp.setCity($q); else location.href = '/' + $q", null)
        main.postDelayed({ finishSwitch() }, 8000) // never hold the old picture longer than this
    }

    private fun finishSwitch() {
        if (!switching) return
        switching = false
        web.command("intro()")
    }

    fun choose3d(on: Boolean) {
        if (on && no3d) return
        if (nativeMap) webOverlay = on
        web.command("set3d($on)")
    }

    /** The page's renderer died: a fresh WebView on the same map, and no 3D here if 3D was what it was drawing. */
    fun onRendererGone() {
        if (map.threeD) { no3d = true; prefs.no3d = true }
        web.destroy()
        web = makeWeb()
        map = MapState()
        switching = false
        snapshot = null
        webGeneration++
        web.load("/$city")
    }

    /** Builder and Posters live on the site too: open them in the same view; Back returns to the map. */
    fun openPage(path: String) {
        if (nativeMap) webOverlay = true
        web.load(path)
    }

    fun onNavigate(url: String) {
        val path = android.net.Uri.parse(url).path.orEmpty()
        onMap = !(path.startsWith("/builder") || path.startsWith("/posters"))
        // back on the map page from the Builder or posters: the native map takes over again
        if (onMap && nativeMap && webOverlay && map.panel == null && !map.threeD) webOverlay = false
    }

    fun chooseDark(on: Boolean) {
        dark = on; prefs.dark = on
        showRouteOnMap()
        applyNightMode()
        web.command("setDark($on)")
    }

    fun chooseView(v: String) {
        prefs.view = v
        web.command("setView(${JSONObject.quote(v)})")
    }

    fun chooseFuture(on: Boolean) {
        prefs.future = on
        web.command("setFuture($on)")
    }

    fun chooseNotify(on: Boolean) {
        notify = on; prefs.notify = on
        if (on) Notices.enable(context) else Notices.disable(context)
    }

    /**
     * A site without the app bridge (an older deploy) never reports. Treat its
     * loaded page as ready after a moment so the welcome and splash still hand over.
     */
    fun onPageFinished() {
        main.postDelayed({
            if (!map.ready || map.city != city) map = map.copy(ready = true, city = city)
            if (switching) finishSwitch()
        }, 4000)
        // Pre-rendering off screen only helps behind the welcome screen; after that it costs memory and raster time.
        if (!welcome) web.view.settings.offscreenPreRaster = false
    }

    private val main = android.os.Handler(android.os.Looper.getMainLooper())

    /** The map's report: a link may have switched city; keep the menu and notices on it. */
    fun onMapState(s: MapState) {
        val closedPanel = map.panel != null && s.panel == null
        if (nativeMap) {
            // the native map owns the map state; the page only reports its panels and 3D view
            map = map.copy(panel = s.panel, threeD = s.threeD, has3d = s.has3d, disrupted = s.disrupted, hasFuture = s.hasFuture)
            if (closedPanel) webOverlay = false
            if (closedPanel && returnToMenu) { returnToMenu = false; openMenu() }
            return
        }
        map = s
        if (closedPanel && returnToMenu) { returnToMenu = false; openMenu() }
        if (switching) {
            if (s.ready && s.city == city) finishSwitch()
            return
        }
        if (s.city.isNotEmpty() && s.city != city) { city = s.city; prefs.city = s.city }
    }

    /** The app's own theme for the system splash and dialogs (Android 12+), independent of the phone's. */
    fun applyNightMode() {
        if (Build.VERSION.SDK_INT >= 31) {
            context.getSystemService(UiModeManager::class.java)
                .setApplicationNightMode(if (dark) UiModeManager.MODE_NIGHT_YES else UiModeManager.MODE_NIGHT_NO)
        }
    }
}
