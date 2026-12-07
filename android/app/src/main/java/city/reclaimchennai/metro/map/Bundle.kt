package city.reclaimchennai.metro.map

import android.content.Context
import org.json.JSONObject
import java.io.File

/** Where a city's map files come from: an OTA copy in app storage if there is one, else the APK. */
class BundleStore(private val context: Context) {
    private val otaRoot = File(context.filesDir, "bundles")

    fun open(city: String, file: String): java.io.InputStream {
        val ota = File(otaRoot, "$city/$file")
        return if (ota.exists()) ota.inputStream() else context.assets.open("bundles/$city/$file")
    }

    fun text(city: String, file: String) = open(city, file).bufferedReader().use { it.readText() }

    /** The route engine script: an OTA copy if there is one, else the APK's. */
    fun engine(): String {
        val ota = File(context.filesDir, "engine/engine.js")
        return (if (ota.exists()) ota.inputStream() else context.assets.open("engine/engine.js")).bufferedReader().use { it.readText() }
    }

    fun load(city: String): CityBundle = CityBundle.parse(text(city, "bundle.json"), JSONObject(text(city, "theme.json")))
}

/** A line piece as the website draws it: a polyline in map units, and where its stations sit on it. */
class Piece(val line: String, val open: Boolean, val xs: FloatArray, val ys: FloatArray, val stationAt: Map<String, Int>)

/** The exported map of one city (metro2.0 scripts/app_bundle.mjs), in the website's map units. */
class CityBundle(
    val city: String,
    val vbX: Float, val vbY: Float, val vbW: Float, val vbH: Float,
    /** Whole-network scale for the exporter's 412 px wide phone, and the scale of each names level. */
    val fit: Float,
    val viewportW: Float, val viewportH: Float,
    val levelScales: FloatArray,
    /** The view the city opens on, for the exporter's phone (css px camera: screen = map * s + (x, y)). */
    val startS: Float, val startX: Float, val startY: Float,
    val stations: Map<String, FloatArray>,
    val pieces: List<Piece>,
    val css: Map<Boolean, String>,
    val background: Map<Boolean, Int>,
) {
    companion object {
        private fun color(css: String): Int {
            val m = Regex("rgba?\\(([\\d.]+),\\s*([\\d.]+),\\s*([\\d.]+)(?:,\\s*([\\d.]+))?\\)").find(css)
            if (m != null) {
                val (r, g, b) = m.destructured
                val a = m.groupValues[4].ifEmpty { "1" }.toFloat()
                return android.graphics.Color.argb((a * 255).toInt(), r.toFloat().toInt(), g.toFloat().toInt(), b.toFloat().toInt())
            }
            return runCatching { android.graphics.Color.parseColor(css.trim()) }.getOrDefault(android.graphics.Color.WHITE)
        }

        fun parse(json: String, theme: JSONObject): CityBundle {
            val o = JSONObject(json)
            val vb = o.getJSONArray("viewBox")
            val levels = o.getJSONArray("levels")
            val st = o.getJSONObject("stations")
            val start = o.optJSONObject("start")
            val vp = o.getJSONArray("viewport")
            val pieces = mutableListOf<Piece>()
            val lines = o.getJSONArray("lines")
            for (i in 0 until lines.length()) {
                val l = lines.getJSONObject(i)
                val ps = l.getJSONArray("pieces")
                for (k in 0 until ps.length()) {
                    val p = ps.getJSONObject(k)
                    val pts = p.getJSONArray("pts")
                    val xs = FloatArray(pts.length()) { pts.getJSONArray(it).getDouble(0).toFloat() }
                    val ys = FloatArray(pts.length()) { pts.getJSONArray(it).getDouble(1).toFloat() }
                    val sa = p.getJSONObject("stations")
                    pieces += Piece(l.getString("id"), p.optString("status") == "open", xs, ys, sa.keys().asSequence().associateWith { sa.getInt(it) })
                }
            }
            val fit = o.getDouble("fit").toFloat()
            return CityBundle(
                city = o.getString("city"),
                vbX = vb.getDouble(0).toFloat(), vbY = vb.getDouble(1).toFloat(), vbW = vb.getDouble(2).toFloat(), vbH = vb.getDouble(3).toFloat(),
                fit = fit,
                viewportW = vp.getDouble(0).toFloat(), viewportH = vp.getDouble(1).toFloat(),
                levelScales = FloatArray(levels.length()) { levels.getJSONObject(it).getDouble("scale").toFloat() },
                startS = start?.optDouble("s", fit * 2.0)?.toFloat() ?: fit * 2f,
                startX = start?.optDouble("x", 0.0)?.toFloat() ?: 0f,
                startY = start?.optDouble("y", 0.0)?.toFloat() ?: 0f,
                stations = st.keys().asSequence().associateWith { k -> st.getJSONArray(k).let { floatArrayOf(it.getDouble(0).toFloat(), it.getDouble(1).toFloat()) } },
                pieces = pieces,
                css = mapOf(false to theme.getJSONObject("light").getString("css"), true to theme.getJSONObject("dark").getString("css")),
                background = mapOf(false to color(theme.getJSONObject("light").getString("bg")), true to color(theme.getJSONObject("dark").getString("bg"))),
            )
        }
    }
}
