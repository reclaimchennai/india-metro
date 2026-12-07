package city.reclaimchennai.metro.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import city.reclaimchennai.metro.AppModel
import city.reclaimchennai.metro.R

/**
 * First run: pick a language, then a metro system, while the map loads
 * behind. "Explore" waits for that city's map to be drawn, then hands over.
 */
@Composable
fun Welcome(model: AppModel, onDone: () -> Unit) {
    val p = LocalPalette.current
    var step by rememberSaveable { mutableIntStateOf(0) }
    var waiting by remember { mutableStateOf(false) }
    BackHandler(enabled = step == 1) { step = 0 }

    // Hand over only once the chosen city's map is on screen behind us.
    LaunchedEffect(waiting, model.map.ready, model.map.city, model.city, model.loadError) {
        if (waiting && ((model.map.ready && model.map.city == model.city) || model.loadError)) onDone()
    }

    Column(
        Modifier
            .fillMaxSize()
            .background(p.paper)
            .windowInsetsPadding(WindowInsets.statusBars)
            .windowInsetsPadding(WindowInsets.navigationBars),
    ) {
        Row(Modifier.padding(start = 24.dp, end = 24.dp, top = 20.dp), verticalAlignment = Alignment.CenterVertically) {
            Roundel(30.dp)
            Spacer(Modifier.width(10.dp))
            Text(stringResource(R.string.web_app_title), style = Type.heading, color = p.ink)
            Spacer(Modifier.weight(1f))
            StepDots(step)
        }
        AnimatedContent(
            targetState = step,
            transitionSpec = {
                val dir = if (targetState > initialState) 1 else -1
                (slideInHorizontally(tween(340)) { it / 4 * dir } + fadeIn(tween(260)))
                    .togetherWith(slideOutHorizontally(tween(340)) { -it / 4 * dir } + fadeOut(tween(200)))
            },
            modifier = Modifier.weight(1f),
            label = "welcome",
        ) { s ->
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp)) {
                Spacer(Modifier.height(36.dp))
                if (s == 0) {
                    Text(stringResource(R.string.welcome_lang_title), style = Type.display, color = p.ink)
                    Spacer(Modifier.height(10.dp))
                    Text(stringResource(R.string.welcome_lang_sub), style = Type.body, color = p.inkSoft)
                    Spacer(Modifier.height(28.dp))
                    LanguageGrid(model.cities.languages, model.lang, model::chooseLang)
                } else {
                    Text(stringResource(R.string.welcome_city_title), style = Type.display, color = p.ink)
                    Spacer(Modifier.height(10.dp))
                    Text(stringResource(R.string.welcome_city_sub), style = Type.body, color = p.inkSoft)
                    Spacer(Modifier.height(28.dp))
                    CityGrid(model.cities.cities, model.lang, model.city, model::chooseCity)
                }
                Spacer(Modifier.height(24.dp))
            }
        }
        Box(
            Modifier
                .fillMaxWidth()
                .background(Brush.verticalGradient(listOf(p.paper.copy(alpha = 0f), p.paper), endY = 40f))
                .padding(horizontal = 24.dp, vertical = 16.dp),
        ) {
            if (step == 0) PrimaryButton(stringResource(R.string.next), { step = 1 })
            else PrimaryButton(stringResource(R.string.explore), { waiting = true }, busy = waiting && !(model.map.ready && model.map.city == model.city))
        }
    }
}

@Composable
private fun StepDots(step: Int) {
    val p = LocalPalette.current
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        repeat(2) { i ->
            Box(Modifier.size(width = if (i == step) 18.dp else 6.dp, height = 6.dp).clip(CircleShape).background(if (i == step) p.ink else p.hairline))
        }
    }
}
