package city.reclaimchennai.metro

import android.os.Handler
import android.os.Looper
import android.webkit.JavascriptInterface
import org.json.JSONObject

/** What the map page shows, as it reports it (metro2.0 src/core/appbridge.ts). */
data class MapState(
    val ready: Boolean = false,
    val city: String = "",
    val lang: String = "",
    val dark: Boolean = false,
    val view: String = "schematic",
    val future: Boolean = true,
    val hasFuture: Boolean = false,
    val disrupted: Boolean = false,
    val route: Boolean = false,
    val has3d: Boolean = false,
    val threeD: Boolean = false,
    val panel: String? = null,
) {
    companion object {
        fun parse(json: String) = JSONObject(json).run {
            MapState(
                ready = optBoolean("ready"), city = optString("city"), lang = optString("lang"),
                dark = optBoolean("dark"), view = optString("view", "schematic"), future = optBoolean("future", true),
                hasFuture = optBoolean("hasFuture"), disrupted = optBoolean("disrupted"), route = optBoolean("route"),
                has3d = optBoolean("has3d"), threeD = optBoolean("threeD"),
                panel = optString("panel").takeIf { it == "service" || it == "timeline" },
            )
        }
    }
}

/** `window.MetroAndroid` in the page. Calls arrive on a WebView thread; hand them to the main thread. */
class WebBridge(
    private val initial: () -> String,
    private val onState: (MapState) -> Unit,
    private val onShare: (title: String, text: String, url: String) -> Unit,
) {
    private val main = Handler(Looper.getMainLooper())

    @JavascriptInterface
    fun initial(): String = initial.invoke()

    @JavascriptInterface
    fun onState(json: String) {
        val s = runCatching { MapState.parse(json) }.getOrNull() ?: return
        main.post { onState.invoke(s) }
    }

    @JavascriptInterface
    fun share(title: String, text: String, url: String) {
        main.post { onShare(title, text, url) }
    }
}
