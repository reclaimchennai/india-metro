package city.reclaimchennai.metro.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.animation.core.animateFloat
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONObject
import kotlin.math.roundToInt

/** A route as the website's route card shows it (metro2.0 src/engine/engine.ts → plan). */
data class Trip(
    val label: String, val via: String, val totalTime: Int, val stops: Int, val distance: Double, val waitTime: Int,
    val fare: Int, val cardFare: Int, val late: Boolean, val headway: Double, val firstTrain: String, val lastTrain: String,
    val legs: List<TripLeg>,
)

sealed class TripLeg {
    data class Ride(
        val line: String, val color: Int, val colorDark: Int, val lineName: String, val towards: String,
        val stations: List<String>, val names: List<String>, val platform: String, val platformNote: String,
        val time: Int, val every: Double, val departures: List<Long>, val exact: Boolean, val last: Boolean,
        /** How full the train usually is on this leg: sit, stand or squeeze (null where unknown), and its words. */
        val crowd: String? = null, val crowdLabel: String = "",
        /** Every stop's (arrive, leave) in epoch ms by the timetable; empty where the engine has none. */
        val times: List<Pair<Long, Long>> = emptyList(),
    ) : TripLeg()

    data class Transfer(
        val station: String, val through: Boolean, val fromColor: Int, val toColor: Int, val toLineName: String,
        val time: Int, val spare: Int?, val note: String, val car: String,
        /** How the change moves between levels (up, down, walk, down-up) and which cars to board (front, middle, rear). */
        val move: String? = null, val bestCar: String? = null,
    ) : TripLeg()
}

private fun hex(s: String) = runCatching { android.graphics.Color.parseColor(s) }.getOrDefault(android.graphics.Color.GRAY)

fun parseTrips(o: JSONObject): Pair<List<Trip>, Map<String, String>> {
    val w = o.optJSONObject("words")
    val words = w?.keys()?.asSequence()?.associateWith { w.getString(it) } ?: emptyMap()
    val rs = o.getJSONArray("routes")
    val trips = (0 until rs.length()).map { i ->
        val r = rs.getJSONObject(i)
        val ls = r.getJSONArray("legs")
        Trip(
            r.optString("label"), r.optString("via"), r.optInt("totalTime"), r.optInt("stops"), r.optDouble("distance"),
            r.optInt("waitTime"), r.optInt("fare"), r.optInt("cardFare"), r.optBoolean("late"), r.optDouble("headway"),
            r.optString("firstTrain"), r.optString("lastTrain"),
            (0 until ls.length()).map { k ->
                val l = ls.getJSONObject(k)
                if (l.getString("kind") == "ride") {
                    val st = l.getJSONArray("stations"); val nm = l.getJSONArray("names"); val dp = l.getJSONArray("departures")
                    TripLeg.Ride(
                        l.getString("line"), hex(l.getString("color")), hex(l.getString("colorDark")), l.optString("lineName"), l.optString("towards"),
                        (0 until st.length()).map { st.getString(it) }, (0 until nm.length()).map { nm.getString(it) },
                        l.optString("platform"), l.optString("platformNote"), l.optInt("time"), l.optDouble("every"),
                        (0 until dp.length()).map { dp.getLong(it) }, l.optBoolean("exact"), l.optBoolean("last"),
                        if (l.isNull("crowd")) null else l.optString("crowd").ifEmpty { null }, l.optString("crowdLabel"),
                        l.optJSONArray("times")?.let { ts -> (0 until ts.length()).map { ts.getJSONArray(it).let { a -> a.getLong(0) to a.getLong(1) } } } ?: emptyList(),
                    )
                } else TripLeg.Transfer(
                    l.optString("station"), l.optBoolean("through"), hex(l.getString("fromColor")), hex(l.getString("toColor")),
                    l.optString("toLineName"), l.optInt("time"), if (l.isNull("spare")) null else l.optInt("spare"), l.optString("note"), l.optString("car"),
                    if (l.isNull("move")) null else l.optString("move").ifEmpty { null }, if (l.isNull("bestCar")) null else l.optString("bestCar").ifEmpty { null },
                )
            },
        )
    }
    return trips to words
}

/**
 * The route card: folds to a peek bar (time and fares) by a tap on its top or a swipe down, opens
 * again by a tap or a swipe up; it follows the finger and springs into place.
 */
@Composable
fun BoxScope.TripCard(
    trips: List<Trip>, active: Int, words: Map<String, String>, dark: Boolean,
    onSelect: (Int) -> Unit, onShare: () -> Unit, onSwap: () -> Unit, onClear: () -> Unit,
) {
    val p = LocalPalette.current
    val trip = trips.getOrNull(active) ?: return
    fun w(k: String, fallback: String) = words[k] ?: fallback
    val density = LocalDensity.current
    val maxH = (LocalConfiguration.current.screenHeightDp * 0.72f).dp
    var sheetH by remember { mutableIntStateOf(0) }
    var headH by remember { mutableIntStateOf(0) }
    val travel = (sheetH - headH).coerceAtLeast(0).toFloat()
    val y = remember { Animatable(0f) }
    var folded by remember(trip.totalTime, trip.legs.size) { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(folded, travel) { y.animateTo(if (folded) travel else 0f, spring(dampingRatio = 0.86f, stiffness = 420f)) }
    // The engine plans afresh; once the planned train has left, the train taken stays the one shown until it arrives.
    val tripKey = trip.legs.joinToString("|") { if (it is TripLeg.Ride) it.stations.joinToString(",") else "" }
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) { while (true) { delay(1000); now = System.currentTimeMillis() } }
    var pinned by remember(tripKey) { mutableStateOf(trip) }
    if (pinned !== trip && !underway(pinned, now)) pinned = trip
    val shown = pinned
    val states = stopStates(shown, now)
    val live = underway(shown, now)
    val timed = shown.legs.any { it is TripLeg.Ride && it.times.isNotEmpty() }
    val openStops = remember(tripKey) { mutableStateMapOf<Int, Boolean>() }

    Column(
        Modifier
            .align(Alignment.BottomCenter)
            .fillMaxWidth()
            .offset { IntOffset(0, y.value.roundToInt()) },
    ) {
        // Share, Swap, Clear ride on top of the card
        Row(Modifier.padding(start = 12.dp, bottom = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Pill(w("share", "Share"), onShare); Pill(w("swap", "Swap"), onSwap); Pill(w("clear", "Clear"), onClear)
        }
        Column(
            Modifier
                .fillMaxWidth()
                .heightIn(max = maxH)
                .shadow(16.dp, RoundedCornerShape(topStart = 20.dp, topEnd = 20.dp))
                .clip(RoundedCornerShape(topStart = 20.dp, topEnd = 20.dp))
                .background(p.raised)
                .onSizeChanged { sheetH = it.height },
        ) {
            // the handle: a tap folds or opens, a drag follows the finger
            Column(
                Modifier
                    .fillMaxWidth()
                    .onSizeChanged { headH = it.height }
                    .pointerInput(travel) {
                        detectTapGestures { folded = !folded }
                    }
                    .pointerInput(travel) {
                        var dragged = 0f
                        detectVerticalDragGestures(
                            onDragStart = { dragged = 0f },
                            onVerticalDrag = { ch, dy -> ch.consume(); dragged += dy; scope.launch { y.snapTo((y.value + dy).coerceIn(0f, travel)) } },
                            onDragEnd = {
                                folded = if (dragged > 0) dragged > travel / 4 || y.value > travel / 2 else !(-dragged > travel / 4 || y.value < travel / 2)
                                scope.launch { y.animateTo(if (folded) travel else 0f, spring(dampingRatio = 0.86f, stiffness = 420f)) }
                            },
                        )
                    }
                    .padding(horizontal = 16.dp),
            ) {
                Box(Modifier.align(Alignment.CenterHorizontally).padding(top = 8.dp, bottom = 6.dp).size(40.dp, 4.dp).clip(CircleShape).background(if (folded) p.inkFaint else p.hairline))
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(bottom = 12.dp)) {
                    Column(Modifier.weight(1f)) {
                        Row(verticalAlignment = Alignment.Bottom) {
                            Text("${trip.totalTime}", style = Type.display.copy(fontSize = 34.sp), color = p.ink)
                            Text(" ${w("min", "min")}", style = Type.heading, color = p.ink, modifier = Modifier.padding(bottom = 4.dp))
                        }
                        val wait = if (trip.waitTime > 0) " · ${w("wait", "wait")} ~${trip.waitTime}${w("minutes_short", "m")}" else ""
                        Text("${trip.stops} ${w(if (trip.stops == 1) "stop" else "stops", "stops")} · ${trip.distance} ${w("km", "km")}$wait", style = Type.small, color = p.inkSoft)
                    }
                    Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Fare(w("token", "Token"), trip.fare); Fare(w("card", "Card"), trip.cardFare)
                    }
                }
            }
            Column(Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).windowInsetsPadding(WindowInsets.navigationBars)) {
                if (trips.size > 1) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(bottom = 12.dp)) {
                        trips.forEachIndexed { i, t ->
                            val on = i == active
                            Column(
                                Modifier.weight(1f).clip(RoundedCornerShape(14.dp)).background(if (on) p.sunken else p.raised)
                                    .border(if (on) 2.dp else 1.dp, if (on) p.ink else p.hairline, RoundedCornerShape(14.dp))
                                    .pressable { onSelect(i) }.padding(10.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                            ) {
                                Text(t.label, style = Type.label, color = p.ink)
                                Text("${t.totalTime} ${w("min", "min")}${if (t.via.isNotEmpty()) " · ${t.via}" else ""}", style = Type.small, color = p.inkSoft, maxLines = 1)
                            }
                        }
                    }
                }
                if (trip.late) Warn(w("last_train_warning", "Last train has left"), p.danger)
                if (trip.headway >= 15) Warn("${w("headway", "Train interval")}: ${w("every", "every")} ${num(trip.headway)} ${w("min", "min")}", p.inkSoft)
                val legState = LegState(states, now, live, timed)
                shown.legs.forEachIndexed { i, leg ->
                    when (leg) {
                        is TripLeg.Ride -> RideRow(leg, i, dark, words, openStops, legState)
                        is TripLeg.Transfer -> if (!leg.through) {
                            val prev = shown.legs.getOrNull(i - 1) as? TripLeg.Ride
                            TransferRow(leg, words, prev?.times?.lastOrNull()?.first, prev?.let { states["${i - 1}:${it.times.size - 1}"] }, legState)
                        }
                    }
                }
                if (trip.firstTrain.isNotEmpty()) Text(
                    "${w("first_train", "First train")} ${trip.firstTrain} · ${w("last_train", "Last train")} ${trip.lastTrain}",
                    style = Type.small, color = p.inkFaint, modifier = Modifier.padding(top = 4.dp, bottom = 16.dp),
                )
            }
        }
    }
}

private fun num(d: Double) = if (d == d.toLong().toDouble()) d.toLong().toString() else d.toString()

@Composable
private fun Pill(text: String, onClick: () -> Unit) {
    val p = LocalPalette.current
    Box(
        Modifier.shadow(8.dp, CircleShape).clip(CircleShape).background(p.raised).pressable { onClick() }
            .padding(horizontal = 14.dp, vertical = 9.dp),
    ) { Text(text, style = Type.label, color = p.ink) }
}

@Composable
private fun Fare(label: String, value: Int) {
    val p = LocalPalette.current
    Row(Modifier.clip(RoundedCornerShape(8.dp)).background(p.sunken).padding(horizontal = 8.dp, vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(label.uppercase(), style = Type.caps.copy(fontSize = 10.sp), color = p.inkFaint)
        Spacer(Modifier.width(6.dp))
        Text("₹$value", style = Type.label, color = p.ink)
    }
}

@Composable
private fun Warn(text: String, color: Color) {
    Text(text, style = Type.small, color = color, modifier = Modifier.padding(bottom = 10.dp))
}

/** Where the train is by the timetable, per stop ("leg:k" → passed, at, next or near), as the website's card. */
private fun tripEnd(t: Trip) = t.legs.filterIsInstance<TripLeg.Ride>().lastOrNull { it.times.isNotEmpty() }?.times?.last()?.first

private fun underway(t: Trip, now: Long): Boolean {
    val first = t.legs.filterIsInstance<TripLeg.Ride>().firstOrNull { it.times.isNotEmpty() }?.times?.first()?.second ?: return false
    val end = tripEnd(t) ?: return false
    return now >= first && now <= end + 60_000
}

private const val NEAR_MS = 30_000L
private const val BOARD_SOON_MS = 120_000L

private fun stopStates(t: Trip, now: Long): Map<String, String> {
    val m = HashMap<String, String>()
    val end = tripEnd(t) ?: return m
    if (now > end + 60_000) return m
    var found = false
    t.legs.forEachIndexed { li, leg ->
        if (leg !is TripLeg.Ride) return@forEachIndexed
        leg.times.forEachIndexed { k, (arr, dep) ->
            if (found) return@forEachIndexed
            val last = k == leg.times.size - 1
            if (now >= dep && !(last && now < arr + 60_000)) { m["$li:$k"] = "passed"; return@forEachIndexed }
            found = true
            if (now >= arr) { m["$li:$k"] = "at"; return@forEachIndexed }
            val eta = arr - now
            // a leg's first stop lights up only as its train comes in (not through a wait or a walk)
            if (k == 0 && eta > BOARD_SOON_MS) return@forEachIndexed
            m["$li:$k"] = if (eta <= NEAR_MS) "near" else "next"
        }
    }
    return m
}

private class LegState(val states: Map<String, String>, val now: Long, val live: Boolean, val timed: Boolean)

private val clockFmt = java.text.SimpleDateFormat("HH:mm", java.util.Locale.ENGLISH)
private fun clock(ms: Long) = clockFmt.format(java.util.Date(ms))

private enum class Mark { Knot, Ring, None }

/**
 * One row of the card: the time left of the line, the line itself with its marker (a knot at a
 * station the trip boards or leaves, a ring at a stop passed through), and the row's content.
 * The marker blinks for the stop the train runs to (fast in the last half minute) and turns green
 * where it stands.
 */
@Composable
private fun RailRow(
    time: String?, mark: Mark, c: Color, state: String?, top: Boolean, bottom: Boolean, ls: LegState,
    dashed: Boolean = false, markY: Float = 11f, content: @Composable () -> Unit,
) {
    val p = LocalPalette.current
    val blinking = state == "next" || state == "near"
    val blink = if (blinking) {
        val inf = androidx.compose.animation.core.rememberInfiniteTransition(label = "blink")
        val v by inf.animateFloat(
            0f, 1f,
            androidx.compose.animation.core.infiniteRepeatable(
                androidx.compose.animation.core.tween(if (state == "near") 250 else 700, easing = androidx.compose.animation.core.FastOutSlowInEasing),
                androidx.compose.animation.core.RepeatMode.Reverse,
            ),
            label = "b",
        )
        v
    } else 0f
    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min)) {
        if (ls.timed) Box(Modifier.width(44.dp).padding(end = 6.dp, top = (markY - 8f).coerceAtLeast(0f).dp)) {
            if (time != null) Text(
                time, style = Type.small.copy(fontWeight = FontWeight.W600, fontSize = 12.5.sp), maxLines = 1,
                color = when (state) { "at" -> p.ok; "passed" -> p.inkFaint; else -> p.inkSoft },
                modifier = Modifier.align(Alignment.TopEnd),
            )
        }
        Canvas(Modifier.width(18.dp).fillMaxHeight()) {
            val x = size.width / 2
            val y = markY.dp.toPx()
            if (dashed) {
                var yy = if (top) 0f else y + 9.dp.toPx()
                while (yy < size.height) { drawCircle(c.copy(alpha = 0.6f), 1.6.dp.toPx(), androidx.compose.ui.geometry.Offset(x, yy)); yy += 6.dp.toPx() }
            } else {
                if (top) drawLine(c, androidx.compose.ui.geometry.Offset(x, 0f), androidx.compose.ui.geometry.Offset(x, y), 4.dp.toPx())
                if (bottom) drawLine(c, androidx.compose.ui.geometry.Offset(x, y), androidx.compose.ui.geometry.Offset(x, size.height), 4.dp.toPx())
            }
            val fill = when {
                state == "at" -> p.ok
                blinking -> androidx.compose.ui.graphics.lerp(c, p.raised, blink)
                mark == Mark.Ring && state != "passed" -> p.raised
                else -> c
            }
            if (state == "at") drawCircle(p.ok.copy(alpha = 0.25f), (if (mark == Mark.Knot) 10f else 8.5f).dp.toPx(), androidx.compose.ui.geometry.Offset(x, y))
            when (mark) {
                Mark.Knot -> drawCircle(fill, 6.dp.toPx(), androidx.compose.ui.geometry.Offset(x, y))
                Mark.Ring -> {
                    drawCircle(fill, 4.5.dp.toPx(), androidx.compose.ui.geometry.Offset(x, y))
                    drawCircle(if (state == "at") p.ok else c, 4.5.dp.toPx(), androidx.compose.ui.geometry.Offset(x, y), style = androidx.compose.ui.graphics.drawscope.Stroke(2.2.dp.toPx()))
                }
                Mark.None -> {}
            }
        }
        Box(Modifier.weight(1f).padding(start = 10.dp)) { content() }
    }
}

@Composable
private fun Eta(state: String?, arr: Long, now: Long, words: Map<String, String>) {
    if (state != "next" && state != "near") return
    val m = ((arr - now) / 60000.0).roundToInt().coerceAtLeast(0)
    Text(
        "  ${if (m < 1) "<1" else m} ${words["min"] ?: "min"}", style = Type.small.copy(fontWeight = FontWeight.W700, fontSize = 12.sp),
        color = LocalPalette.current.ink,
    )
}

@Composable
private fun RideRow(leg: TripLeg.Ride, i: Int, dark: Boolean, words: Map<String, String>, openStops: MutableMap<Int, Boolean>, ls: LegState) {
    val p = LocalPalette.current
    fun w(k: String, f: String) = words[k] ?: f
    val c = Color(if (dark) leg.colorDark else leg.color)
    val lastK = leg.stations.size - 1
    fun st(k: Int) = ls.states["$i:$k"]
    fun nameColor(s: String?) = when (s) { "at" -> p.ok; "passed" -> p.inkSoft; else -> p.ink }
    val t = leg.times
    val s0 = st(0)
    RailRow(t.firstOrNull()?.let { clock(it.second) }, Mark.Knot, c, s0, top = false, bottom = true, ls, markY = 13f) {
        Column(Modifier.padding(bottom = 10.dp)) {
            Text(leg.names.first(), style = Type.heading, color = nameColor(s0))
            Spacer(Modifier.height(4.dp))
            Text(
                "${leg.lineName} · ${w("towards", "towards")} ${leg.towards}", style = Type.small.copy(fontWeight = FontWeight.W700), color = Color.White,
                modifier = Modifier.clip(RoundedCornerShape(6.dp)).background(c).padding(horizontal = 8.dp, vertical = 3.dp),
            )
            Spacer(Modifier.height(6.dp))
            val parts = buildList {
                if (leg.platform.isNotEmpty()) add("${w("platform", "Platform")} ${leg.platform}")
                if (leg.platformNote.isNotEmpty()) add(leg.platformNote)
                add("${leg.time} ${w("min", "min")}")
                add("${w("every", "every")} ${num(leg.every)} ${w("min", "min")}")
            }
            Text(parts.joinToString("   "), style = Type.small, color = p.inkSoft)
            if (leg.crowd != null && leg.crowdLabel.isNotEmpty()) {
                val cc = when (leg.crowd) { "sit" -> p.ok; "squeeze" -> p.danger; else -> Color(0xFFE08A1E) }
                Text(
                    leg.crowdLabel, style = Type.small.copy(fontWeight = FontWeight.W700), color = cc,
                    modifier = Modifier.padding(top = 6.dp).clip(RoundedCornerShape(6.dp)).border(1.5.dp, cc, RoundedCornerShape(6.dp)).padding(horizontal = 7.dp, vertical = 2.dp),
                )
            }
            // once its train has left, the countdown gives way to the stops lighting up
            val gone = ls.live && t.isNotEmpty() && ls.now >= t[0].second
            if (leg.departures.isNotEmpty() && !gone) NextTrains(leg.departures, leg.exact, c, words)
        }
    }
    val inter = (1 until lastK).toList()
    if (inter.isNotEmpty()) {
        // under way, the leg the train is on opens by itself so the lit stop can be seen
        val liveHere = ls.live && inter.any { st(it) in setOf("at", "next", "near") }
        val open = openStops[i] ?: liveHere
        RailRow(null, Mark.None, c, null, top = true, bottom = true, ls) {
            Text(
                "$lastK ${w("stops", "stops")} ${if (open) "▴" else "▾"}", style = Type.small.copy(fontWeight = FontWeight.W600), color = p.inkSoft,
                modifier = Modifier.padding(bottom = 6.dp).clip(RoundedCornerShape(6.dp)).pressable { openStops[i] = !open }.padding(vertical = 4.dp),
            )
        }
        if (open) inter.forEach { k ->
            val s = st(k)
            RailRow(t.getOrNull(k)?.let { clock(it.first) }, Mark.Ring, c, s, top = true, bottom = true, ls, markY = 10f) {
                Row(Modifier.padding(bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        leg.names[k], style = Type.small.copy(fontWeight = if (s == "next" || s == "near" || s == "at") FontWeight.W700 else FontWeight.W400),
                        color = when (s) { "at" -> p.ok; "next", "near" -> p.ink; "passed" -> p.inkFaint; else -> p.inkSoft },
                    )
                    t.getOrNull(k)?.let { Eta(s, it.first, ls.now, words) }
                }
            }
        }
    }
    if (leg.last) {
        val s = st(lastK)
        RailRow(t.getOrNull(lastK)?.let { clock(it.first) }, Mark.Knot, c, s, top = true, bottom = false, ls, markY = 13f) {
            Row(Modifier.padding(top = 2.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(leg.names.last(), style = Type.heading, color = nameColor(s))
                t.getOrNull(lastK)?.let { Eta(s, it.first, ls.now, words) }
            }
        }
    }
}

@Composable
private fun TransferRow(leg: TripLeg.Transfer, words: Map<String, String>, arr: Long?, stArr: String?, ls: LegState) {
    val p = LocalPalette.current
    fun w(k: String, f: String) = words[k] ?: f
    val from = Color(leg.fromColor)
    RailRow(arr?.let { clock(it) }, Mark.Knot, from, stArr, top = false, bottom = true, ls, dashed = true, markY = 11f) {
        Column(Modifier.padding(bottom = 12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    "${w("transfer_at", "Change at")} ${leg.station} → ${leg.toLineName}", style = Type.label,
                    color = if (stArr == "at") p.ok else p.ink, modifier = Modifier.weight(1f, fill = false),
                )
                if (arr != null) Eta(stArr, arr, ls.now, words)
            }
            val spare = when {
                leg.spare == null -> ""
                leg.spare > 120 -> w("connection_ended", "Last connection has left")
                leg.spare <= 1 -> w("tight_change", "Tight change")
                else -> "${leg.spare} ${w("min", "min")} ${w("to_spare", "to spare")}"
            }
            Text(listOf("${leg.time} ${w("min", "min")} ${w("walk", "walk")}", spare).filter { it.isNotEmpty() }.joinToString("   "),
                style = Type.small, color = if (leg.spare != null && (leg.spare <= 1 || leg.spare > 120)) p.danger else p.inkSoft)
            if (leg.note.isNotEmpty()) Text(leg.note, style = Type.small, color = p.inkSoft)
            if (leg.move != null) LevelAnim(leg.move, from, Color(leg.toColor))
            if (leg.car.isNotEmpty()) Row(
                Modifier.padding(top = 7.dp).clip(RoundedCornerShape(9.dp)).background(p.sunken).padding(horizontal = 10.dp, vertical = 5.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (leg.bestCar != null) { TrainOutline(leg.bestCar); Spacer(Modifier.width(7.dp)) }
                Text(leg.car, style = Type.small.copy(fontWeight = FontWeight.W700, fontSize = 12.5.sp), color = p.ink)
            }
        }
    }
}

/** Live "train in m:ss" for the train this plan catches, and the two after it. */
@Composable
private fun NextTrains(times: List<Long>, exact: Boolean, c: Color, words: Map<String, String>) {
    val p = LocalPalette.current
    fun w(k: String, f: String) = words[k] ?: f
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) { while (true) { delay(1000); now = System.currentTimeMillis() } }
    val ahead = times.filter { it > now - 20000 }
    if (ahead.isEmpty()) return
    val left = ((ahead[0] - now) / 1000).coerceAtLeast(0)
    val fmt = java.text.SimpleDateFormat("HH:mm", java.util.Locale.ENGLISH)
    val big = if (left >= 3600) "%d:%02d:%02d".format(left / 3600, (left % 3600) / 60, left % 60) else "%d:%02d".format(left / 60, left % 60)
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 8.dp)) {
        Row(
            Modifier.clip(RoundedCornerShape(12.dp)).border(2.dp, c, RoundedCornerShape(12.dp)).padding(horizontal = 10.dp, vertical = 5.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(if (left < 30) w("departing", "Departing") else w("train_in", "Train in"), style = Type.small, color = p.inkSoft)
            Spacer(Modifier.width(6.dp))
            Text("${if (exact) "" else "~"}$big", style = Type.title.copy(fontFamily = FontFamily.Monospace), color = p.ink)
            Spacer(Modifier.width(6.dp))
            Text(fmt.format(java.util.Date(ahead[0])), style = Type.small, color = p.inkFaint)
        }
        if (ahead.size > 1) {
            Spacer(Modifier.width(8.dp))
            Text("${w("then_at", "then")} " + ahead.drop(1).take(2).joinToString(" · ") { (if (exact) "" else "~") + fmt.format(java.util.Date(it)) }, style = Type.small, color = p.inkSoft)
        }
    }
}
