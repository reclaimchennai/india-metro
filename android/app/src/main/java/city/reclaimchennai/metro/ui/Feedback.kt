package city.reclaimchennai.metro.ui

import android.os.Build
import androidx.compose.animation.AnimatedContent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import city.reclaimchennai.metro.AppModel
import city.reclaimchennai.metro.BuildConfig
import city.reclaimchennai.metro.R
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

private enum class SendState { Idle, Sending, Sent, Failed }

/**
 * Feedback: what kind, what happened, optionally how to reply. Sent with the
 * app version, city, language and phone to the site's relay, which posts it to
 * the project's Telegram group.
 */
@Composable
fun FeedbackContent(model: AppModel) {
    val p = LocalPalette.current
    val scope = rememberCoroutineScope()
    val kinds = listOf("data" to R.string.feedback_kind_data, "bug" to R.string.feedback_kind_bug, "idea" to R.string.feedback_kind_idea)
    var kind by rememberSaveable { mutableIntStateOf(0) }
    var text by rememberSaveable { mutableStateOf("") }
    var contact by rememberSaveable { mutableStateOf("") }
    var state by rememberSaveable { mutableStateOf(SendState.Idle) }

    AnimatedContent(state == SendState.Sent, label = "feedback") { sent ->
        if (sent) {
            Column(Modifier.fillMaxWidth().padding(top = 40.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Roundel(48.dp)
                Text(stringResource(R.string.feedback_sent), style = Type.title, color = p.ink)
                Text(stringResource(R.string.feedback_sent_sub), style = Type.body, color = p.inkSoft)
                PrimaryButton(stringResource(R.string.feedback_another), { text = ""; state = SendState.Idle })
            }
        } else Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Text(stringResource(R.string.feedback_intro), style = Type.body, color = p.inkSoft)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                kinds.forEachIndexed { i, (_, res) ->
                    val on = i == kind
                    Box(
                        Modifier.clip(RoundedCornerShape(999.dp))
                            .background(if (on) p.ink else p.raised)
                            .border(1.dp, if (on) p.ink else p.hairline, RoundedCornerShape(999.dp))
                            .pressable(Role.RadioButton) { kind = i }
                            .padding(horizontal = 14.dp, vertical = 9.dp),
                    ) { Text(stringResource(res), style = Type.label, color = if (on) p.paper else p.ink) }
                }
            }
            Field(text, { text = it; if (state == SendState.Failed) state = SendState.Idle }, stringResource(R.string.feedback_hint), minHeight = 170)
            Field(contact, { contact = it }, stringResource(R.string.feedback_contact_hint), minHeight = 0, single = true)
            if (state == SendState.Failed) Text(stringResource(R.string.feedback_failed), style = Type.small, color = p.danger)
            PrimaryButton(stringResource(R.string.feedback_send), busy = state == SendState.Sending, onClick = {
                if (text.isBlank()) return@PrimaryButton
                state = SendState.Sending
                val body = JSONObject()
                    .put("kind", kinds[kind].first).put("text", text.trim()).put("contact", contact.trim())
                    .put("city", model.cities.city(model.city).name("en")).put("lang", model.lang)
                    .put("app", BuildConfig.VERSION_NAME)
                    .put("device", "${Build.MANUFACTURER} ${Build.MODEL} · Android ${Build.VERSION.RELEASE}")
                scope.launch {
                    state = if (post(body)) SendState.Sent else SendState.Failed
                }
            })
        }
    }
}

@Composable
private fun Field(value: String, onChange: (String) -> Unit, hint: String, minHeight: Int, single: Boolean = false) {
    val p = LocalPalette.current
    Box(
        Modifier.fillMaxWidth().heightIn(min = minHeight.dp).clip(RoundedCornerShape(18.dp)).background(p.raised)
            .border(1.dp, p.hairline, RoundedCornerShape(18.dp)).padding(16.dp),
    ) {
        if (value.isEmpty()) Text(hint, style = Type.body, color = p.inkFaint)
        BasicTextField(
            value, onChange, Modifier.fillMaxWidth().heightIn(min = (if (minHeight > 0) minHeight - 32 else 0).dp),
            textStyle = Type.body.copy(color = p.ink), cursorBrush = SolidColor(p.ink), singleLine = single,
        )
    }
}

private suspend fun post(body: JSONObject): Boolean = withContext(Dispatchers.IO) {
    runCatching {
        val c = (URL(BuildConfig.FEEDBACK_URL).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"; doOutput = true; connectTimeout = 15000; readTimeout = 15000
            setRequestProperty("Content-Type", "application/json")
        }
        try {
            c.outputStream.use { it.write(body.toString().toByteArray()) }
            c.responseCode == 200
        } finally { c.disconnect() }
    }.getOrDefault(false)
}
