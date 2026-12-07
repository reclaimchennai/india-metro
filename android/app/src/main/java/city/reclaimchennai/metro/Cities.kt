package city.reclaimchennai.metro

import android.content.Context
import org.json.JSONObject

data class Language(val id: String, val native: String, val rtl: Boolean)

data class CityInfo(
    val id: String,
    private val names: Map<String, String>,
    val agency: String,
    val lines: Int,
    val stations: Int,
) {
    fun name(lang: String) = names[lang] ?: names.getValue("en")

    /** Landmark pixel sprite: colour or grey pictogram, day or night (exported by metro2.0/scripts/android_export.ts). */
    fun sprite(context: Context, mono: Boolean, night: Boolean): Int {
        val variant = (if (mono) "mono" else "") + (if (night) "night" else if (mono) "" else "day")
        return context.resources.getIdentifier("city_${id}_$variant", "drawable", context.packageName)
    }
}

/** Every metro system and language the web app has, from assets/cities.json. */
class Cities(context: Context) {
    val languages: List<Language>
    val cities: List<CityInfo>

    init {
        val root = JSONObject(context.assets.open("cities.json").bufferedReader().use { it.readText() })
        val langs = root.getJSONArray("languages")
        languages = (0 until langs.length()).map { i ->
            val o = langs.getJSONObject(i)
            Language(o.getString("id"), o.getString("native"), o.getBoolean("rtl"))
        }
        val arr = root.getJSONArray("cities")
        cities = (0 until arr.length()).map { i ->
            val o = arr.getJSONObject(i)
            val n = o.getJSONObject("name")
            CityInfo(
                id = o.getString("id"),
                names = n.keys().asSequence().associateWith { n.getString(it) },
                agency = o.getString("agency"),
                lines = o.getInt("lines"),
                stations = o.getInt("stations"),
            )
        }
    }

    fun city(id: String) = cities.firstOrNull { it.id == id } ?: cities.first()
    fun language(id: String) = languages.firstOrNull { it.id == id } ?: languages.first()

    companion object {
        val LANG_IDS = setOf("en", "hi", "bn", "mr", "te", "ta", "gu", "ur", "kn", "or", "ml", "pa", "as")
    }
}
