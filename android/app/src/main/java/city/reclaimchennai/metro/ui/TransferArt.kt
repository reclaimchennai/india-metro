package city.reclaimchennai.metro.ui

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.unit.dp
import kotlin.math.hypot

/*
 * The web route card's transfer art (metro2.0 src/components/TransferArt.tsx), drawn natively:
 * the three ways between levels at a change (stairs, escalator, lift), and the train with the
 * cars to board. Coordinates are the web's SVG units.
 */

private typealias Pt = Pair<Float, Float>

/** Floors and the flights between them for one move, left to right (y grows down). */
private fun routeFor(move: String): List<Pt> = when (move) {
    "up" -> listOf(4f to 30f, 17f to 30f, 39f to 12f, 52f to 12f)
    "down" -> listOf(4f to 12f, 17f to 12f, 39f to 30f, 52f to 30f)
    "walk" -> listOf(4f to 30f, 52f to 30f)
    else -> listOf(3f to 12f, 10f to 12f, 20f to 30f, 36f to 30f, 46f to 12f, 53f to 12f) // down-up
}

private fun dist(a: Pt, b: Pt) = hypot(b.first - a.first, b.second - a.second)

/** The step-free route: level floors joined by a lift shaft halfway along each slope. */
private fun liftRoute(path: List<Pt>): List<Pt> {
    val out = mutableListOf(path[0])
    for (k in 1 until path.size) {
        val (px, py) = path[k - 1]; val (x, y) = path[k]
        if (py != y) { val sx = (px + x) / 2; out += sx to py; out += sx to y }
        out += x to y
    }
    return out
}

/** The point a fraction `t` of the way along a polyline, at even speed. */
private fun along(route: List<Pt>, t: Float): Pt {
    val total = (1 until route.size).sumOf { dist(route[it - 1], route[it]).toDouble() }.toFloat()
    var left = t.coerceIn(0f, 1f) * total
    for (k in 1 until route.size) {
        val a = route[k - 1]; val b = route[k]; val d = dist(a, b)
        if (left <= d || k == route.size - 1) {
            val f = if (d == 0f) 0f else (left / d).coerceIn(0f, 1f)
            return (a.first + (b.first - a.first) * f) to (a.second + (b.second - a.second) * f)
        }
        left -= d
    }
    return route.last()
}

private fun poly(pts: List<Pt>) = Path().apply { pts.forEachIndexed { k, (x, y) -> if (k == 0) moveTo(x, y) else lineTo(x, y) } }

/** Stairs: each sloped leg drawn as six steps. */
private fun stairs(path: List<Pt>) = Path().apply {
    for (k in 1 until path.size) {
        val (x0, y0) = path[k - 1]; val (x1, y1) = path[k]
        moveTo(x0, y0)
        if (y0 == y1) { lineTo(x1, y1); continue }
        val n = 6; val sx = (x1 - x0) / n; val sy = (y1 - y0) / n
        var x = x0; var y = y0
        repeat(n) { j ->
            if (sy < 0) { y = y0 + sy * (j + 1); lineTo(x, y); x = x0 + sx * (j + 1); lineTo(x, y) }
            else { x = x0 + sx * (j + 1); lineTo(x, y); y = y0 + sy * (j + 1); lineTo(x, y) }
        }
    }
}

private const val LOOP_MS = 3600

/**
 * Three ways between levels, side by side: the stairs, the escalator, and the lift with a
 * wheelchair user (on one level: walking and step-free). The traveller is in the colour of
 * the line they leave and turns to the colour of the line they join.
 */
@Composable
fun LevelAnim(move: String, from: Color, to: Color) {
    val p = LocalPalette.current
    val inf = rememberInfiniteTransition(label = "level")
    val t by inf.animateFloat(0f, 1f, infiniteRepeatable(tween(LOOP_MS, easing = LinearEasing)), label = "t")
    val swing by inf.animateFloat(-14f, 14f, infiniteRepeatable(tween(250, easing = LinearEasing), RepeatMode.Reverse), label = "swing")
    val tread by inf.animateFloat(0f, 6f, infiniteRepeatable(tween(600, easing = LinearEasing)), label = "tread")
    val path = remember(move) { routeFor(move) }
    val lift = remember(path) { liftRoute(path) }
    val street = move == "down-up"
    val rider = when {
        t < 0.78f -> from
        t < 0.88f -> lerp(from, to, (t - 0.78f) / 0.10f)
        else -> to
    }
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(top = 6.dp, bottom = 2.dp)) {
        Panel(p) {
            if (street) street(p)
            drawPath(stairs(path), p.inkFaint, style = Stroke(2f, cap = StrokeCap.Round, join = StrokeJoin.Round))
            walker(along(path, t), rider, swing)
        }
        if (move != "walk") Panel(p) {
            if (street) street(p)
            for (k in 1 until path.size) {
                val a = path[k - 1]; val b = path[k]
                if (a.second == b.second) drawLine(p.inkFaint, Offset(a.first, a.second), Offset(b.first, b.second), 2f, StrokeCap.Round)
                else {
                    val s = Offset(a.first, a.second + 2); val e = Offset(b.first, b.second + 2)
                    drawLine(p.inkFaint.copy(alpha = p.inkFaint.alpha * 0.35f), s, e, 3.4f, StrokeCap.Round)
                    // the treads run the way the escalator goes
                    val phase = if (a.second > b.second) tread else 6f - tread
                    drawLine(p.inkSoft, s, e, 2f, StrokeCap.Round, PathEffect.dashPathEffect(floatArrayOf(2f, 4f), phase))
                    drawLine(p.inkFaint, Offset(a.first + 1, a.second - 9), Offset(b.first - 1, b.second - 9), 1.4f, StrokeCap.Round)
                }
            }
            walker(along(path, t), rider, 0f)
        }
        Panel(p) {
            if (street) street(p)
            for (k in 1 until lift.size) {
                val a = lift[k - 1]; val b = lift[k]
                if (a.second == b.second) drawLine(p.inkFaint, Offset(a.first, a.second), Offset(b.first, b.second), 2f, StrokeCap.Round)
            }
            // each shaft, with its car moving with the chair while it rides
            val total = (1 until lift.size).sumOf { dist(lift[it - 1], lift[it]).toDouble() }.toFloat()
            var run = 0f
            for (k in 1 until lift.size) {
                val a = lift[k - 1]; val b = lift[k]; val len = dist(a, b)
                if (a.first == b.first && a.second != b.second) {
                    val t0 = run / total; val t1 = (run + len) / total
                    val top = minOf(a.second, b.second) - 15.5f; val bottom = maxOf(a.second, b.second) + 1.5f
                    drawRoundRect(p.inkFaint, Offset(a.first - 7, top), Size(14f, bottom - top), CornerRadius(3f), style = Stroke(1.4f))
                    val f = ((t - t0) / (t1 - t0)).coerceIn(0f, 1f)
                    val cy = a.second + (b.second - a.second) * f
                    drawRoundRect(p.raised, Offset(a.first - 6, cy - 16), Size(12f, 17f), CornerRadius(2.5f))
                    drawRoundRect(p.inkSoft, Offset(a.first - 6, cy - 16), Size(12f, 17f), CornerRadius(2.5f), style = Stroke(1.4f))
                }
                run += len
            }
            chair(along(lift, t), rider)
        }
    }
}

/** One panel: 56 × 40 units (y from −4), drawn at 84 × 60 dp. */
@Composable
private fun Panel(p: Palette, draw: DrawScope.() -> Unit) {
    Canvas(Modifier.size(84.dp, 60.dp)) {
        val s = size.width / 56f
        withTransform({ scale(s, s, Offset.Zero); translate(0f, 4f) }) {
            drawRoundRect(p.sunken, Offset(0f, -4f), Size(56f, 40f), CornerRadius(9f))
            draw()
        }
    }
}

private fun DrawScope.street(p: Palette) =
    drawLine(p.hairline, Offset(2f, 33f), Offset(54f, 33f), 1.4f, StrokeCap.Round, PathEffect.dashPathEffect(floatArrayOf(2f, 3f)))

/** A walking figure standing at `at` (its feet), legs swinging by `swing` degrees. */
private fun DrawScope.walker(at: Pt, c: Color, swing: Float) = translate(at.first, at.second) {
    val line = Stroke(2.2f, cap = StrokeCap.Round, join = StrokeJoin.Round)
    drawCircle(c, 2f, Offset(0f, -12.6f))
    drawLine(c, Offset(0f, -9.8f), Offset(0f, -4.6f), 2.2f, StrokeCap.Round)
    drawLine(c, Offset(0f, -8.6f), Offset(-2.4f, -6f), 1.7f, StrokeCap.Round)
    drawLine(c, Offset(0f, -8.6f), Offset(2.4f, -6.2f), 1.7f, StrokeCap.Round)
    rotate(-swing, Offset(0f, -4.4f)) { drawLine(c, Offset(0f, -4.6f), Offset(-1.8f, -0.2f), line.width, StrokeCap.Round) }
    rotate(swing, Offset(0f, -4.4f)) { drawLine(c, Offset(0f, -4.6f), Offset(1.8f, -0.2f), line.width, StrokeCap.Round) }
}

/** A wheelchair user at `at`. */
private fun DrawScope.chair(at: Pt, c: Color) = translate(at.first, at.second) {
    drawCircle(c, 1.9f, Offset(0.6f, -12.4f))
    val body = Path().apply { moveTo(0.4f, -9.6f); lineTo(0.4f, -5.2f); lineTo(4.6f, -5.2f); lineTo(6.2f, -1.8f); moveTo(0.4f, -7.8f); lineTo(-2.2f, -7.8f) }
    drawPath(body, c, style = Stroke(2.2f, cap = StrokeCap.Round, join = StrokeJoin.Round))
    drawCircle(c, 3.3f, Offset(-0.6f, -3.4f), style = Stroke(1.8f))
}

/** Side view of a four-car train, front to the left, the cars to board in green. */
@Composable
fun TrainOutline(pos: String) {
    val p = LocalPalette.current
    val on = when (pos) { "front" -> listOf(0); "rear" -> listOf(3); else -> listOf(1, 2) }
    val w = 30f; val h = 15f; val g = 2f
    Canvas(Modifier.size(84.dp, 12.dp)) {
        val s = size.width / (4 * w + 3 * g + 1)
        withTransform({ scale(s, s, Offset.Zero); translate(0.5f, 0f) }) {
            for (i in 0..3) {
                val x = i * (w + g)
                val lit = i in on
                val body = Path().apply {
                    when (i) {
                        0 -> { moveTo(x + 7, 1f); lineTo(x + w - 1.5f, 1f); quadraticTo(x + w, 1f, x + w, 2.5f); lineTo(x + w, h - 1); lineTo(x + 1.5f, h - 1)
                            quadraticTo(x, h - 1, x, h - 2.5f); lineTo(x, 8f); quadraticTo(x + 1, 2f, x + 7, 1f); close() }
                        3 -> { moveTo(x, 2.5f); quadraticTo(x, 1f, x + 1.5f, 1f); lineTo(x + w - 7, 1f); quadraticTo(x + w - 1, 2f, x + w, 8f); lineTo(x + w, h - 2.5f)
                            quadraticTo(x + w, h - 1, x + w - 1.5f, h - 1); lineTo(x, h - 1); close() }
                        else -> { moveTo(x, 2.5f); quadraticTo(x, 1f, x + 1.5f, 1f); lineTo(x + w - 1.5f, 1f); quadraticTo(x + w, 1f, x + w, 2.5f); lineTo(x + w, h - 2.5f)
                            quadraticTo(x + w, h - 1, x + w - 1.5f, h - 1); lineTo(x + 1.5f, h - 1); quadraticTo(x, h - 1, x, h - 2.5f); close() }
                    }
                }
                drawPath(body, if (lit) p.ok else p.raised)
                drawPath(body, if (lit) p.ok else p.inkFaint, style = Stroke(0.9f))
                val accent = if (lit) Color.White.copy(alpha = 0.55f) else p.inkFaint.copy(alpha = 0.4f)
                if (i == 0) drawPath(Path().apply { moveTo(x + 1.4f, 7.6f); quadraticTo(x + 2.4f, 3.2f, x + 6.5f, 2.6f); lineTo(x + 6.5f, 7.6f); close() }, accent)
                if (i == 3) drawPath(Path().apply { moveTo(x + w - 1.4f, 7.6f); quadraticTo(x + w - 2.4f, 3.2f, x + w - 6.5f, 2.6f); lineTo(x + w - 6.5f, 7.6f); close() }, accent)
                for (f in listOf(0.2f, 0.42f, 0.64f, 0.86f)) drawRoundRect(if (lit) Color.White.copy(alpha = 0.35f) else p.hairline, Offset(x + f * w - 1.6f, 3.2f), Size(3.2f, h - 5), CornerRadius(0.5f))
                drawRect(accent, Offset(x + 1.5f, 10.8f), Size(w - 3, 1.1f))
            }
        }
    }
}
