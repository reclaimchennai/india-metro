package city.reclaimchennai.metro.map

import android.content.Context
import android.graphics.Picture
import android.graphics.Typeface
import android.os.Handler
import android.os.Looper
import android.util.LruCache
import city.reclaimchennai.metro.R
import com.caverock.androidsvg.RenderOptions
import com.caverock.androidsvg.SVG
import com.caverock.androidsvg.SVGExternalFileResolver
import java.util.concurrent.Executors

/**
 * The map's drawings, prepared off the UI thread: each exported SVG becomes a Picture in map units
 * (viewBox origin at 0,0) with the theme's colours. Kept in a small cache so a zoom level or language
 * that was just shown comes back instantly.
 */
class Layers(private val context: Context, private val store: BundleStore) {
    data class Key(val city: String, val file: String, val dark: Boolean)

    private val pool = Executors.newFixedThreadPool(2) { r -> Thread(r, "map-layers").apply { priority = Thread.NORM_PRIORITY - 1 } }
    private val main = Handler(Looper.getMainLooper())
    private val cache = object : LruCache<Key, Picture>(24) {}
    private val pending = HashMap<Key, MutableList<(Picture?) -> Unit>>()

    init { installFonts(context) }

    fun peek(key: Key): Picture? = cache.get(key)

    /** The Picture for a layer, now if cached, else on [done] once it is ready (on the main thread). */
    fun get(key: Key, css: String, done: (Picture?) -> Unit) {
        cache.get(key)?.let { done(it); return }
        pending[key]?.let { it += done; return }
        pending[key] = mutableListOf(done)
        pool.execute {
            val pic = runCatching {
                val svg = store.open(key.city, key.file).use { SVG.getFromInputStream(it) }
                val vb = svg.documentViewBox
                svg.renderToPicture(vb.width().toInt(), vb.height().toInt(), RenderOptions.create().css(css))
            }.getOrNull()
            main.post {
                if (pic != null) cache.put(key, pic)
                pending.remove(key)?.forEach { it(pic) }
            }
        }
    }

    fun clear() = cache.evictAll()

    companion object {
        @Volatile private var installed = false

        /** The site's Schibsted Grotesk for its names (Indic scripts fall back to the phone's Noto fonts). */
        private fun installFonts(context: Context) {
            if (installed) return
            installed = true
            val app = context.applicationContext
            val byWeight = HashMap<Int, Typeface>()
            // A variable font needs a real file to set its weight axis: copy it out of the APK once.
            val fontFile = java.io.File(app.filesDir, "fonts/schibsted_grotesk.ttf")
            if (!fontFile.exists()) runCatching {
                fontFile.parentFile?.mkdirs()
                app.resources.openRawResource(R.font.schibsted_grotesk).use { inp -> fontFile.outputStream().use { inp.copyTo(it) } }
            }
            SVG.registerExternalFileResolver(object : SVGExternalFileResolver() {
                override fun resolveFont(family: String, weight: Int, style: String?): Typeface? {
                    val f = family.trim().trim('\'', '"')
                    return when {
                        f.equals("Schibsted Grotesk", true) -> synchronized(byWeight) {
                            byWeight.getOrPut(weight) {
                                runCatching {
                                    Typeface.Builder(fontFile).setFontVariationSettings("'wght' $weight").setWeight(weight).build()
                                }.getOrNull() ?: Typeface.create(Typeface.SANS_SERIF, weight, false)
                            }
                        }
                        f.startsWith("Noto", true) || f.equals("sans-serif", true) -> Typeface.create(Typeface.SANS_SERIF, weight.coerceIn(100, 900), false)
                        else -> null
                    }
                }
            })
        }
    }
}
