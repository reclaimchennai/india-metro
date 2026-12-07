package city.reclaimchennai.metro.map

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Picture
import android.graphics.RenderNode
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.GestureDetector
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import android.view.View
import android.view.animation.DecelerateInterpolator
import android.widget.OverScroller
import java.util.concurrent.Executors
import kotlin.math.hypot
import kotlin.math.log2
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * The metro map, drawn natively from the website's exported drawings (drawn like a metro app):
 * every layer is recorded once into a GPU display list in map units, and panning, pinching and
 * flinging only change the camera matrix, so frames cost the same at any zoom and stay at the
 * display's refresh rate. Names switch to the next prepared level when the zoom settles.
 *
 * Camera (as on the website): screen px = map units * s + (tx, ty).
 */
@SuppressLint("ViewConstructor")
class MetroMapView(context: Context, private val store: BundleStore) : View(context) {
    interface Listener {
        fun onStationTap(id: String)
        fun onIdle() {}
    }

    var listener: Listener? = null
    private val layers = Layers(context, store)
    private val density = resources.displayMetrics.density

    private var bundle: CityBundle? = null
    private var dark = false
    private var lang = "en"

    // camera
    private var s = 1f
    private var tx = 0f
    private var ty = 0f
    /** px per css px for this view, relative to the exporter's 412 px phone. */
    private var k = 1f
    private var placed = false

    // drawings
    private var level = 0
    private var baseNode: RenderNode? = null
    private var labelsNode: RenderNode? = null
    private var basePic: Picture? = null
    private var labelsPic: Picture? = null
    private var backdrop: Picture? = null
    private var overview: Bitmap? = null
    private var overviewScale = 1f
    private var detail: Bitmap? = null
    private var detailCam = floatArrayOf(0f, 0f, 0f)
    private val bitmapPool = Executors.newSingleThreadExecutor { r -> Thread(r, "map-backdrop").apply { priority = Thread.MIN_PRIORITY + 1 } }
    private var generation = 0

    /**
     * The network and its names, rasterised once at the last settled camera into a GPU layer a
     * margin larger than the screen; gestures only move and scale this layer (re-drawn sharp when
     * the gesture settles), so a frame is a couple of textures whatever the map holds.
     */
    private var layer: RenderNode? = null
    private var layerCam = floatArrayOf(1f, 0f, 0f)
    private var layerMargin = 0f
    private var layerAt = 0L

    // selection and route
    private var from: String? = null
    private var to: String? = null
    private var routePath: List<Pair<Path, Int>> = emptyList()

    private val bitmapPaint = Paint(Paint.FILTER_BITMAP_FLAG)
    private val veil = Paint()
    private val routePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
    private val pinPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pinText = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; textAlign = Paint.Align.CENTER; isFakeBoldText = true }

    // ---------- public ----------

    fun show(city: String, dark: Boolean, lang: String) {
        val switched = bundle != null && bundle?.city != city
        val cityChanged = bundle?.city != city
        val themeChanged = this.dark != dark
        this.dark = dark
        this.lang = lang
        if (cityChanged) {
            bundle = runCatching { store.load(city) }.getOrNull()
            placed = false
            basePic = null; labelsPic = null; baseNode = null; labelsNode = null; layer = null
            backdrop = null; overview = null; detail = null
            from = null; to = null; routePath = emptyList()
            generation++
        } else if (themeChanged) {
            overview = null; detail = null; generation++
        }
        if (cityChanged && width > 0) place()
        loadBackdrop()
        layer = null
        loadLevel(levelFor(s), force = true)
        if (switched) post { flyIn() }
        invalidate()
    }

    /** From/To pins and the route: each ride as (line, stations in order, colour). */
    fun setSelection(from: String?, to: String?, route: List<Triple<String, List<String>, Int>>) {
        this.from = from; this.to = to
        routePath = buildRoute(route)
        invalidate()
    }

    // ---------- camera ----------

    private fun fitPx() = (bundle?.fit ?: 1f) * k
    private fun maxPx() = 7f * k * 1.5f
    private fun minPx() = fitPx() * 0.8f

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        if (!placed) place()
        detail = null
        renderDetailSoon()
    }

    /** The city's start view, scaled from the exporter's phone to this one. */
    private fun place() {
        val b = bundle ?: return
        if (width == 0) return
        k = width / b.viewportW
        val sCss = b.startS
        // the map point at the centre of the exporter's screen goes to the centre of ours
        val cx = (b.viewportW / 2 - b.startX) / sCss
        val cy = (b.viewportH / 2 - b.startY) / sCss
        s = sCss * k
        tx = width / 2f - cx * s
        ty = height / 2f - cy * s
        placed = true
        clamp()
        pickLevel(settled = true)
        renderDetailSoon()
    }

    private fun clamp() {
        val b = bundle ?: return
        s = s.coerceIn(minPx(), maxPx())
        // keep some of the network on screen (its box may not leave the middle of the view)
        var x0 = Float.MAX_VALUE; var y0 = Float.MAX_VALUE; var x1 = -Float.MAX_VALUE; var y1 = -Float.MAX_VALUE
        for (p in b.stations.values) { x0 = min(x0, p[0]); y0 = min(y0, p[1]); x1 = max(x1, p[0]); y1 = max(y1, p[1]) }
        val sx0 = x0 * s + tx; val sx1 = x1 * s + tx; val sy0 = y0 * s + ty; val sy1 = y1 * s + ty
        if (sx1 < width * 0.3f) tx += width * 0.3f - sx1
        if (sx0 > width * 0.7f) tx -= sx0 - width * 0.7f
        if (sy1 < height * 0.3f) ty += height * 0.3f - sy1
        if (sy0 > height * 0.7f) ty -= sy0 - height * 0.7f
    }

    private fun zoomAt(factor: Float, px: Float, py: Float) {
        val ns = (s * factor).coerceIn(minPx(), maxPx())
        val f = ns / s
        tx = px - (px - tx) * f
        ty = py - (py - ty) * f
        s = ns
        clamp()
        pickLevel(settled = false)
        // zoomed well past the layer: draw it sharp again now rather than magnify it until release
        val f2 = s / layerCam[0]
        if ((f2 > 1.6f || f2 < 0.6f) && System.currentTimeMillis() - layerAt > 350) recordLayer()
        invalidate()
    }

    // ---------- levels ----------

    private fun levelFor(scalePx: Float): Int {
        val b = bundle ?: return 0
        val fit = b.fit * k
        return log2(scalePx / fit).roundToInt().coerceIn(0, b.levelScales.size - 1)
    }

    /** Use the names level for this zoom if it is ready; prepare it (and its neighbours) if not. */
    private fun pickLevel(settled: Boolean) {
        val want = levelFor(s)
        if (want != level || basePic == null) {
            val ready = layers.peek(key(base(want))) != null && layers.peek(key(labels(want))) != null
            if (ready || settled) loadLevel(want, force = false)
        }
        if (settled) {
            loadLevel(want, force = false, prefetchOnly = true)
            if (want > 0) loadLevel(want - 1, force = false, prefetchOnly = true)
            if (want + 1 < (bundle?.levelScales?.size ?: 0)) loadLevel(want + 1, force = false, prefetchOnly = true)
        }
    }

    private fun base(l: Int) = "base_$l.svg"
    private fun labels(l: Int) = "labels_${lang}_$l.svg"
    private fun key(file: String) = Layers.Key(bundle!!.city, file, dark)

    private fun loadLevel(l: Int, force: Boolean, prefetchOnly: Boolean = false) {
        val b = bundle ?: return
        val css = b.css.getValue(dark)
        val gen = generation
        var newBase: Picture? = null
        var newLabels: Picture? = null
        val apply = {
            if (!prefetchOnly && gen == generation && newBase != null && newLabels != null && (force || levelFor(s) == l)) {
                level = l
                basePic = newBase; labelsPic = newLabels
                baseNode = node(newBase!!); labelsNode = node(newLabels!!)
                recordLayer()
                invalidate()
            }
        }
        layers.get(key(base(l)), css) { newBase = it; apply() }
        layers.get(key(labels(l)), css) { newLabels = it; apply() }
    }

    private fun node(p: Picture): RenderNode? {
        if (Build.VERSION.SDK_INT < 29) return null
        return RenderNode("map").apply {
            setPosition(0, 0, p.width, p.height)
            setClipToBounds(false)
            val c = beginRecording()
            c.drawPicture(p)
            endRecording()
        }
    }

    private fun recordLayer() {
        val b = bundle ?: return
        val base = basePic ?: return
        val labels = labelsPic ?: return
        if (Build.VERSION.SDK_INT < 29 || width == 0) return
        val m = max(width, height) * 0.5f
        val node = layer ?: RenderNode("map-layer").also { layer = it }
        node.setPosition(0, 0, (width + 2 * m).toInt(), (height + 2 * m).toInt())
        node.setUseCompositingLayer(true, null)
        val c = node.beginRecording()
        c.translate(m, m); c.translate(tx, ty); c.scale(s, s); c.translate(b.vbX, b.vbY)
        c.drawPicture(base); c.drawPicture(labels)
        node.endRecording()
        layerCam = floatArrayOf(s, tx, ty)
        layerMargin = m
        layerAt = System.currentTimeMillis()
    }


    // ---------- backdrop: water, parks, sand as textures ----------

    private fun loadBackdrop() {
        val b = bundle ?: return
        val gen = generation
        layers.get(Layers.Key(b.city, "backdrop.svg", dark), b.css.getValue(dark)) { pic ->
            if (pic == null || gen != generation) return@get
            backdrop = pic
            val bg = b.background.getValue(dark)
            bitmapPool.execute {
                // the whole network, sharp enough for the overview; the view itself gets a sharper copy when idle
                val sc = min(2048f / b.vbW, 2048f / b.vbH)
                val bmp = Bitmap.createBitmap((b.vbW * sc).toInt().coerceAtLeast(1), (b.vbH * sc).toInt().coerceAtLeast(1), Bitmap.Config.RGB_565)
                Canvas(bmp).apply { drawColor(bg); scale(sc, sc); drawPicture(pic) }
                post { if (gen == generation) { overview = bmp; overviewScale = sc; invalidate(); renderDetailSoon() } }
            }
        }
    }

    private val idle = Handler(Looper.getMainLooper())
    private val renderDetail = Runnable {
        val b = bundle ?: return@Runnable
        val pic = backdrop ?: return@Runnable
        if (width == 0 || height == 0) return@Runnable
        val gen = generation
        val cam = floatArrayOf(s, tx, ty)
        val w = width; val h = height
        val bg = b.background.getValue(dark)
        bitmapPool.execute {
            val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.RGB_565)
            Canvas(bmp).apply {
                drawColor(bg)
                translate(cam[1], cam[2]); scale(cam[0], cam[0]); translate(b.vbX, b.vbY)
                drawPicture(pic)
            }
            post { if (gen == generation) { detail = bmp; detailCam = cam; invalidate() } }
        }
    }

    private fun renderDetailSoon() {
        idle.removeCallbacks(renderDetail)
        idle.postDelayed(renderDetail, 140)
    }

    // ---------- drawing ----------

    override fun onDraw(canvas: Canvas) = drawMap(canvas)

    private fun drawMap(canvas: Canvas) {
        val b = bundle ?: return
        canvas.drawColor(b.background.getValue(dark))
        // backdrop: the overview everywhere, the sharp copy of the last idle view on top
        overview?.let {
            canvas.save()
            canvas.translate(tx, ty); canvas.scale(s, s); canvas.translate(b.vbX, b.vbY)
            canvas.scale(1 / overviewScale, 1 / overviewScale)
            canvas.drawBitmap(it, 0f, 0f, bitmapPaint)
            canvas.restore()
        }
        detail?.let {
            val f = s / detailCam[0]
            canvas.save()
            canvas.translate(tx - detailCam[1] * f, ty - detailCam[2] * f); canvas.scale(f, f)
            canvas.drawBitmap(it, 0f, 0f, bitmapPaint)
            canvas.restore()
        }
        val lay = layer
        if (lay != null && canvas.isHardwareAccelerated && Build.VERSION.SDK_INT >= 29) {
            val f = s / layerCam[0]
            canvas.save()
            canvas.translate(tx - layerCam[1] * f, ty - layerCam[2] * f); canvas.scale(f, f)
            canvas.translate(-layerMargin, -layerMargin)
            canvas.drawRenderNode(lay)
            canvas.restore()
            if (routePath.isNotEmpty()) drawRoute(canvas, b)
        } else {
            // the network and its names, in map units
            canvas.save()
            canvas.translate(tx, ty); canvas.scale(s, s); canvas.translate(b.vbX, b.vbY)
            drawLayer(canvas, baseNode, basePic)
            canvas.restore()
            if (routePath.isNotEmpty()) drawRoute(canvas, b)
            canvas.save()
            canvas.translate(tx, ty); canvas.scale(s, s); canvas.translate(b.vbX, b.vbY)
            drawLayer(canvas, labelsNode, labelsPic)
            canvas.restore()
        }
        drawPins(canvas, b)
    }

    private fun drawLayer(canvas: Canvas, node: RenderNode?, pic: Picture?) {
        if (node != null && Build.VERSION.SDK_INT >= 29 && canvas.isHardwareAccelerated) canvas.drawRenderNode(node)
        else if (pic != null) canvas.drawPicture(pic)
    }

    private fun drawRoute(canvas: Canvas, b: CityBundle) {
        veil.color = (b.background.getValue(dark) and 0x00FFFFFF) or (0xB8 shl 24)
        canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), veil)
        canvas.save()
        canvas.translate(tx, ty); canvas.scale(s, s)
        val lw = 7.5f * density / s
        routePaint.strokeWidth = lw
        for ((p, c) in routePath) { routePaint.color = c; canvas.drawPath(p, routePaint) }
        canvas.restore()
    }

    private fun drawPins(canvas: Canvas, b: CityBundle) {
        fun pin(id: String?, letter: String, color: Int) {
            val p = b.stations[id ?: return] ?: return
            val x = p[0] * s + tx; val y = p[1] * s + ty
            val r = 13 * density
            pinPaint.color = color
            canvas.drawCircle(x, y - r * 1.9f, r, pinPaint)
            val path = Path().apply { moveTo(x - r * 0.62f, y - r * 1.25f); lineTo(x, y); lineTo(x + r * 0.62f, y - r * 1.25f); close() }
            canvas.drawPath(path, pinPaint)
            pinText.textSize = r * 1.15f
            canvas.drawText(letter, x, y - r * 1.9f + r * 0.42f, pinText)
        }
        pin(from, "A", 0xFF2C8A4B.toInt())
        pin(to, "B", 0xFFD33F2E.toInt())
    }

    /** Route legs as paths along the drawn lines. */

    private fun buildRoute(route: List<Triple<String, List<String>, Int>>): List<Pair<Path, Int>> {
        val b = bundle ?: return emptyList()
        val out = mutableListOf<Pair<Path, Int>>()
        for ((line, stations, color) in route) {
            val path = Path()
            for (i in 0 until stations.size - 1) {
                val a = stations[i]; val z = stations[i + 1]
                val pc = b.pieces.firstOrNull { it.line == line && it.stationAt.containsKey(a) && it.stationAt.containsKey(z) }
                if (pc != null) {
                    val ia = pc.stationAt.getValue(a); val iz = pc.stationAt.getValue(z)
                    val range = if (ia <= iz) ia..iz else iz..ia
                    var first = true
                    for (j in range) { if (first) path.moveTo(pc.xs[j], pc.ys[j]) else path.lineTo(pc.xs[j], pc.ys[j]); first = false }
                } else {
                    val pa = b.stations[a] ?: continue; val pz = b.stations[z] ?: continue
                    path.moveTo(pa[0], pa[1]); path.lineTo(pz[0], pz[1])
                }
            }
            out += path to color
        }
        return out
    }

    // ---------- gestures ----------

    private val scroller = OverScroller(context)
    private var flingX = 0; private var flingY = 0
    private var animator: ValueAnimator? = null

    private val gestures = GestureDetector(context, object : GestureDetector.SimpleOnGestureListener() {
        override fun onDown(e: MotionEvent): Boolean {
            scroller.forceFinished(true); animator?.cancel(); idle.removeCallbacks(renderDetail)
            return true
        }

        override fun onScroll(e1: MotionEvent?, e2: MotionEvent, dx: Float, dy: Float): Boolean {
            tx -= dx; ty -= dy; clamp(); invalidate(); return true
        }

        override fun onFling(e1: MotionEvent?, e2: MotionEvent, vx: Float, vy: Float): Boolean {
            flingX = 0; flingY = 0
            scroller.fling(0, 0, vx.toInt(), vy.toInt(), Int.MIN_VALUE, Int.MAX_VALUE, Int.MIN_VALUE, Int.MAX_VALUE)
            postInvalidateOnAnimation()
            return true
        }

        override fun onDoubleTap(e: MotionEvent): Boolean {
            animateZoom(2f, e.x, e.y); return true
        }

        override fun onSingleTapConfirmed(e: MotionEvent): Boolean {
            val b = bundle ?: return false
            val mx = (e.x - tx) / s; val my = (e.y - ty) / s
            var best: String? = null; var bd = Float.MAX_VALUE
            for ((id, p) in b.stations) { val d = hypot(p[0] - mx, p[1] - my); if (d < bd) { bd = d; best = id } }
            if (best != null && bd * s <= 26 * density) listener?.onStationTap(best)
            return true
        }
    })

    private val scaler = ScaleGestureDetector(context, object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
        override fun onScale(d: ScaleGestureDetector): Boolean { zoomAt(d.scaleFactor, d.focusX, d.focusY); return true }
    }).apply { isQuickScaleEnabled = false }

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(event: MotionEvent): Boolean {
        scaler.onTouchEvent(event)
        if (!scaler.isInProgress) gestures.onTouchEvent(event)
        if (event.actionMasked == MotionEvent.ACTION_UP || event.actionMasked == MotionEvent.ACTION_CANCEL) {
            if (scroller.isFinished && animator?.isRunning != true) settle()
        }
        return true
    }

    override fun computeScroll() {
        if (scroller.computeScrollOffset()) {
            tx += scroller.currX - flingX; ty += scroller.currY - flingY
            flingX = scroller.currX; flingY = scroller.currY
            clamp()
            postInvalidateOnAnimation()
            if (scroller.isFinished) settle()
        }
    }

    private fun animateZoom(factor: Float, px: Float, py: Float) {
        animator?.cancel()
        val target = (s * factor).coerceIn(minPx(), maxPx())
        val from = s
        animator = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 280
            interpolator = DecelerateInterpolator(1.6f)
            var last = from
            addUpdateListener {
                val ns = from + (target - from) * (it.animatedValue as Float)
                zoomAt(ns / last, px, py); last = ns
            }
            addListener(object : android.animation.AnimatorListenerAdapter() {
                override fun onAnimationEnd(animation: android.animation.Animator) = settle()
            })
            start()
        }
    }

    private fun settle() {
        recordLayer()
        invalidate()
        pickLevel(settled = true)
        renderDetailSoon()
        listener?.onIdle()
    }

    /** Fly in from a little further out (city switch, first open). */
    fun flyIn() {
        if (width == 0) return
        val target = s
        val cx = width / 2f; val cy = height / 2f
        zoomAt(0.55f, cx, cy)
        val startS = s
        animator?.cancel()
        animator = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 900
            interpolator = DecelerateInterpolator(2.2f)
            var last = startS
            addUpdateListener {
                val ns = startS + (target - startS) * (it.animatedValue as Float)
                zoomAt(ns / last, cx, cy); last = ns
            }
            addListener(object : android.animation.AnimatorListenerAdapter() {
                override fun onAnimationEnd(animation: android.animation.Animator) = settle()
            })
            start()
        }
    }

}
