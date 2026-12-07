package city.reclaimchennai.metro

import android.content.Context
import android.content.res.Configuration
import org.json.JSONObject
import java.util.Locale

/** What the user chose, kept on the phone. The map page gets it as `MetroAndroid.initial()`. */
class Prefs(context: Context) {
    private val sp = context.getSharedPreferences("metro", Context.MODE_PRIVATE)
    private val systemDark = (context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES

    var onboarded: Boolean
        get() = sp.getBoolean("onboarded", false)
        set(v) = sp.edit().putBoolean("onboarded", v).apply()

    var city: String
        get() = sp.getString("city", null) ?: "chennai"
        set(v) = sp.edit().putString("city", v).apply()

    /** The phone's language when the app offers it, else English. */
    var lang: String
        get() = sp.getString("lang", null) ?: Locale.getDefault().language.takeIf { it in Cities.LANG_IDS } ?: "en"
        set(v) = sp.edit().putString("lang", v).apply()

    var dark: Boolean
        get() = if (sp.contains("dark")) sp.getBoolean("dark", false) else systemDark
        set(v) = sp.edit().putBoolean("dark", v).apply()

    var view: String
        get() = sp.getString("view", null) ?: "schematic"
        set(v) = sp.edit().putString("view", v).apply()

    var future: Boolean
        get() = sp.getBoolean("future", true)
        set(v) = sp.edit().putBoolean("future", v).apply()

    var notify: Boolean
        get() = sp.getBoolean("notify", false)
        set(v) = sp.edit().putBoolean("notify", v).apply()

    /** The page's renderer died here with the 3D map on: keep 3D off on this phone. */
    var no3d: Boolean
        // per app version: an update may well fix it, so it gets another chance
        get() = sp.getInt("no3d_version", 0) == BuildConfig.VERSION_CODE
        set(v) = sp.edit().putInt("no3d_version", if (v) BuildConfig.VERSION_CODE else 0).apply()

    /** Operator notice ids already seen (or skipped on the first check) per city. */
    fun seenNotices(city: String): Set<String>? = sp.getStringSet("seen_$city", null)
    fun setSeenNotices(city: String, ids: Set<String>) = sp.edit().putStringSet("seen_$city", ids).apply()

    fun initialJson(): String = JSONObject()
        .put("lang", lang).put("city", city).put("dark", dark).put("view", view).put("future", future)
        .toString()
}
