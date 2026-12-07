package city.reclaimchennai.metro

import android.animation.ObjectAnimator
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.SystemClock
import android.view.View
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.core.animation.doOnEnd
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.WindowCompat
import city.reclaimchennai.metro.ui.MetroApp

class MainActivity : ComponentActivity() {
    private lateinit var model: AppModel

    override fun onCreate(savedInstanceState: Bundle?) {
        val splash = installSplashScreen()
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)

        val prefs = Prefs(this)
        model = AppModel(applicationContext, prefs, Cities(this))
        model.applyNightMode()
        model.window = window
        model.makeWeb = {
            MetroWeb(
                this,
                WebBridge(initial = prefs::initialJson, onState = model::onMapState, onShare = ::share),
                onMainFrameError = { model.loadError = it },
                onPageFinished = model::onPageFinished,
                onNavigate = model::onNavigate,
                onRendererGone = model::onRendererGone,
            )
        }
        model.web = model.makeWeb()

        // Returning users: hold the system splash until the map has drawn (at most 2.5 s), then fly in.
        // First run: the welcome screen shows at once and the map loads behind it.
        val started = SystemClock.uptimeMillis()
        splash.setKeepOnScreenCondition {
            !model.welcome && !model.map.ready && !model.loadError && SystemClock.uptimeMillis() - started < 2500
        }
        splash.setOnExitAnimationListener { sp ->
            if (!model.welcome) model.intro()
            ObjectAnimator.ofFloat(sp.view, View.ALPHA, 1f, 0f).apply {
                duration = 260
                doOnEnd { sp.remove() }
                start()
            }
        }

        val link = intent?.data?.takeIf { model.web.isOwnLink(it) }
        if (link != null && model.welcome) {
            // Opened from a shared route: straight to the map, the welcome can wait for next time.
            model.welcome = false
            prefs.onboarded = true
        }
        model.web.load(link?.let(::pathOf) ?: "/${prefs.city}")

        setContent { MetroApp(model, onExit = { moveTaskToBack(true) }) }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        // debug builds: `adb shell am start -n …/.MainActivity --es debugRoute guindy,egmore` taps two stations
        if (BuildConfig.DEBUG) intent.getStringExtra("debugRoute")?.split(',')?.let { ids -> model.clearRoute(); ids.forEach(model::tapStation); return }
        val link = intent.data?.takeIf { model.web.isOwnLink(it) } ?: return
        model.closeMenu()
        model.web.load(pathOf(link))
    }

    override fun onResume() {
        super.onResume()
        WindowCompat.getInsetsController(window, window.decorView).run {
            isAppearanceLightStatusBars = !model.dark
            isAppearanceLightNavigationBars = !model.dark
        }
    }

    /** Path and query of a site link, minus `lang`: the app shows the user's own language. */
    private fun pathOf(uri: Uri): String {
        val q = uri.queryParameterNames.filter { it != "lang" }
            .joinToString("&") { k -> "${Uri.encode(k)}=${Uri.encode(uri.getQueryParameter(k))}" }
        return (uri.path?.takeIf { it.isNotEmpty() } ?: "/") + (if (q.isNotEmpty()) "?$q" else "")
    }

    private fun share(title: String, text: String, url: String) {
        val send = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, title)
            putExtra(Intent.EXTRA_TEXT, "$text\n$url")
        }
        startActivity(Intent.createChooser(send, title))
    }
}
