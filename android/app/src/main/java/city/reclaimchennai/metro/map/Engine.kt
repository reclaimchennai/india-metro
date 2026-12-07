package city.reclaimchennai.metro.map

import android.content.Context
import androidx.javascriptengine.JavaScriptIsolate
import androidx.javascriptengine.JavaScriptSandbox
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.guava.await
import org.json.JSONObject

/**
 * The website's own route finder, fares and timetables (metro2.0 src/engine/engine.ts), run offline
 * in Android's on-device JavaScript sandbox: no WebView UI, no network. Loaded once, off the UI thread.
 */
class Engine(context: Context, private val store: BundleStore) {
    private val app = context.applicationContext
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    private val isolate: Deferred<JavaScriptIsolate?> = scope.async {
        runCatching {
            if (!JavaScriptSandbox.isSupported()) return@runCatching null
            val sandbox = JavaScriptSandbox.createConnectedInstanceAsync(app).await()
            val iso = sandbox.createIsolate()
            val code = store.engine()
            iso.evaluateJavaScriptAsync(code).await()
            iso
        }.getOrNull()
    }

    val supported get() = JavaScriptSandbox.isSupported()

    /** Routes between two stations as the route card shows them, or null if the engine can't run here. */
    suspend fun plan(city: String, from: String, to: String, lang: String): JSONObject? {
        val iso = isolate.await() ?: return null
        val q = { s: String -> JSONObject.quote(s) }
        return runCatching {
            JSONObject(iso.evaluateJavaScriptAsync("metroEngine.plan(${q(city)}, ${q(from)}, ${q(to)}, ${q(lang)})").await())
        }.getOrNull()
    }

    /** The card's and hints' words in a language. */
    suspend fun words(lang: String): JSONObject? {
        val iso = isolate.await() ?: return null
        return runCatching { JSONObject(iso.evaluateJavaScriptAsync("metroEngine.words(${JSONObject.quote(lang)})").await()) }.getOrNull()
    }

    fun warmUp() { isolate.start() }
}
