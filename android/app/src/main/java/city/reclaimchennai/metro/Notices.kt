package city.reclaimchennai.metro

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit

/**
 * Service notices: every hour, read the operator notices the site scrapes
 * (/service/<city>.json, as the map's own service panel does) and post the
 * new ones. Cities without a feed yet simply have nothing to post.
 */
object Notices {
    private const val CHANNEL = "notices"
    private const val WORK = "notices"

    fun enable(context: Context) {
        createChannel(context)
        val req = PeriodicWorkRequestBuilder<NoticeWorker>(1, TimeUnit.HOURS)
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.UPDATE, req)
    }

    fun disable(context: Context) = WorkManager.getInstance(context).cancelUniqueWork(WORK)

    fun allowed(context: Context) = Build.VERSION.SDK_INT < 33 ||
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

    private fun createChannel(context: Context) {
        val nm = context.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(
            NotificationChannel(CHANNEL, context.getString(R.string.notice_channel), NotificationManager.IMPORTANCE_DEFAULT)
                .apply { description = context.getString(R.string.notice_channel_desc) },
        )
    }

    internal fun post(context: Context, city: String, id: String, operator: String, title: String) {
        if (!allowed(context)) return
        createChannel(context)
        val open = Intent(Intent.ACTION_VIEW, Uri.parse("${BuildConfig.BASE_URL}/$city"), context, MainActivity::class.java)
        val pi = PendingIntent.getActivity(context, id.hashCode(), open, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_notify)
            .setColor(ContextCompat.getColor(context, R.color.danger))
            .setContentTitle(operator)
            .setContentText(title)
            .setStyle(NotificationCompat.BigTextStyle().bigText(title))
            .setContentIntent(pi)
            .setAutoCancel(true)
            .setGroup("notices-$city") // several notices stack into one group in the shade
            .build()
        val summary = NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_notify)
            .setColor(ContextCompat.getColor(context, R.color.danger))
            .setContentTitle(operator)
            .setGroup("notices-$city")
            .setGroupSummary(true)
            .setAutoCancel(true)
            .build()
        @Suppress("MissingPermission")
        NotificationManagerCompat.from(context).run {
            notify("$city-$id", 0, n)
            notify("$city-summary", 0, summary)
        }
    }
}

class NoticeWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val prefs = Prefs(applicationContext)
        if (!prefs.notify) return@withContext Result.success()
        val city = prefs.city
        val conn = (URL("${BuildConfig.BASE_URL}/service/$city.json").openConnection() as HttpURLConnection).apply {
            connectTimeout = 15000; readTimeout = 15000; useCaches = false
        }
        try {
            if (conn.responseCode == 404) return@withContext Result.success() // no feed for this city yet
            if (conn.responseCode != 200) return@withContext Result.retry()
            val feed = JSONObject(conn.inputStream.bufferedReader().use { it.readText() })
            val operator = feed.optString("operator", "Metro")
            val notices = feed.getJSONArray("notices")
            val all = (0 until notices.length()).map { notices.getJSONObject(it) }
            val seen = prefs.seenNotices(city)
            if (seen != null) {
                // newest first in the feed; post at most three at once
                all.filter { it.optString("id") !in seen }.take(3).forEach {
                    Notices.post(applicationContext, city, it.optString("id"), operator, it.optString("title"))
                }
            }
            // First check for a city: remember what is already there instead of posting old notices.
            prefs.setSeenNotices(city, (seen.orEmpty() + all.map { it.optString("id") }).toSet())
            Result.success()
        } catch (e: Exception) {
            Result.retry()
        } finally {
            conn.disconnect()
        }
    }
}
