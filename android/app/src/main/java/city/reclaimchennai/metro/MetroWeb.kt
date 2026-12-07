package city.reclaimchennai.metro

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.net.Uri
import android.view.View
import android.view.ViewGroup
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.browser.customtabs.CustomTabsIntent
import androidx.webkit.WebSettingsCompat
import androidx.webkit.WebViewFeature

/**
 * The map: metro.reclaimchennai.city in a WebView, kept alive for the whole
 * session so it loads behind the welcome screen and never reloads on a
 * language or theme change. Pages on other sites open in a Custom Tab.
 */
class MetroWeb(
    context: Context,
    bridge: WebBridge,
    private val onMainFrameError: (Boolean) -> Unit,
    private val onPageFinished: () -> Unit,
    private val onNavigate: (String) -> Unit,
    private val onRendererGone: () -> Unit,
) {
    private val base = Uri.parse(BuildConfig.BASE_URL)
    val view: WebView = WebView(context)

    init {
        @SuppressLint("SetJavaScriptEnabled")
        with(view.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            textZoom = 100 // the map lays out its own names; the phone's font size would break them
            // Lay the page out like Chrome does: by its viewport tag, at the view's real size.
            useWideViewPort = true
            loadWithOverviewMode = true
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            offscreenPreRaster = true
            mediaPlaybackRequiresUserGesture = true
            userAgentString = "$userAgentString IndiaMetroAndroid/${BuildConfig.VERSION_NAME}"
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
            WebSettingsCompat.setAlgorithmicDarkeningAllowed(view.settings, false) // the page has its own dark mode
        }
        // Fill the screen: with wrap_content height a WebView lays the page out 0 px tall.
        view.layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        view.addJavascriptInterface(bridge, "MetroAndroid")
        view.overScrollMode = View.OVER_SCROLL_NEVER
        view.isVerticalScrollBarEnabled = false
        view.isHorizontalScrollBarEnabled = false
        // Long press is the map's own gesture (station sheet): no text selection or link menu.
        view.setOnLongClickListener { true }
        view.isHapticFeedbackEnabled = false
        view.setBackgroundColor(Color.TRANSPARENT)
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)

        view.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(v: WebView, request: WebResourceRequest): Boolean {
                val url = request.url
                if (url.host == base.host && url.scheme == base.scheme && url.port == base.port) return false
                openOutside(v.context, url)
                return true
            }

            override fun onPageStarted(v: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                onMainFrameError(false)
                url?.let(onNavigate)
            }

            override fun onPageFinished(v: WebView?, url: String?) = onPageFinished()

            override fun onReceivedError(v: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) onMainFrameError(true)
            }

            override fun onRenderProcessGone(v: WebView, detail: RenderProcessGoneDetail): Boolean {
                // The page's renderer died (crashed, or the system took its memory). This WebView can't be
                // used again: the app swaps in a new one instead of crashing (or showing a dead page).
                onRendererGone()
                return true
            }
        }
    }

    /** Load a page of the site: the user's city, or the path of a link that opened the app. */
    fun load(pathAndQuery: String) = view.loadUrl(base.toString().trimEnd('/') + pathAndQuery)

    fun reload() = view.reload()

    fun destroy() {
        (view.parent as? ViewGroup)?.removeView(view)
        view.destroy()
    }

    /** Run a command on `window.metroApp` (no-op until the page has loaded). */
    fun command(js: String) = view.evaluateJavascript("window.metroApp && metroApp.$js", null)

    /**
     * Android back: close the map's top sheet (or the route, or the 3D view), else go back from
     * the Builder or Posters to the map. `handled` is false when there is nothing to go back from.
     */
    fun back(offMap: Boolean, handled: (Boolean) -> Unit) =
        view.evaluateJavascript("!!(window.metroApp && metroApp.back())") {
            when {
                it == "true" -> handled(true)
                // Only the Builder and Posters go back a page; on the map, earlier loads (a link, a city) are not steps back.
                offMap && view.canGoBack() -> { view.goBack(); handled(true) }
                else -> handled(false)
            }
        }

    fun isOwnLink(uri: Uri) = uri.host == base.host || uri.host == "metro.reclaimchennai.city"

    companion object {
        fun openOutside(context: Context, url: Uri) {
            runCatching { CustomTabsIntent.Builder().setShowTitle(true).build().launchUrl(context, url) }
        }
    }
}
