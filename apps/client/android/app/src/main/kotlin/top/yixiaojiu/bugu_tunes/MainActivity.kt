package top.yixiaojiu.bugu_tunes

import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.SharedPreferences
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.view.WindowManager.LayoutParams
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    private var priorCutoutMode = 0
    private val player by lazy { PlayerStore(this) }
    companion object {
        internal var audio: RecorderAudio? = null
    }
    private val session by lazy { SessionStore(player.dir) }
    private lateinit var controls: MethodChannel
    private val listener = SharedPreferences.OnSharedPreferenceChangeListener { _, key ->
        if (key in listOf("floating","favorites","recent","song","bpm","bar","repeat","language")) {
            controls.invokeMethod("playerChanged", player.state())
        }
    }

    private fun linkedSong(intent: Intent): String? {
        val uri = intent.data ?: return null
        if (intent.action != Intent.ACTION_VIEW || uri.scheme != "bugutunes" || uri.host != "song") return null
        return uri.getQueryParameter("id")?.takeIf { it.matches(Regex("[a-z0-9]{8}")) }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        linkedSong(intent)?.let { controls.invokeMethod("openSong", it) }
    }

    @Suppress("DEPRECATION")
    private var export: Pair<ByteArray?, MethodChannel.Result>? = null

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode != 701) {
            super.onActivityResult(requestCode, resultCode, data)
            return
        }
        val (png, reply) = export ?: return
        export = null
        if (resultCode != RESULT_OK) {
            reply.success(false)
            return
        }
        val uri = data!!.data!!
        if (png == null) {
            Diagnostics.export(player.dir, { contentResolver.openOutputStream(uri, "wt")!! }) { saved ->
                if (saved) reply.success(true) else reply.error("save", "Log export failed", null)
            }
            return
        }
        Thread {
            try {
                contentResolver.openOutputStream(uri, "wt")!!.use { it.write(png) }
                reply.success(true)
            } catch (error: Exception) {
                reply.error("save", error.message, null)
            }
        }.start()
    }

    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        controls = MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "top.yixiaojiu.bugu_tunes/recorder")
        RecorderService.onConnectionChanged = { controls.invokeMethod("connection", null) }
        val prefs = player.prefs
        prefs.registerOnSharedPreferenceChangeListener(listener)
        controls.setMethodCallHandler { call, result ->
            val service = RecorderService.connected
            when (call.method) {
                "initialize" -> {
                    val info = packageManager.getPackageInfo(packageName, 0)
                    result.success(mapOf("dir" to player.dir.path, "localDir" to filesDir.path, "version" to info.versionName,
                        "model" to Build.MODEL, "androidVersion" to Build.VERSION.RELEASE,
                        "code" to info.versionCode, "link" to linkedSong(intent)))
                }
                "accessibilityVideo", "panelVideo" -> {
                    startActivity(Intent(this, TutorialActivity::class.java).setAction(call.method))
                    result.success(null)
                }
                "readSession" -> result.success(session.read())
                "writeSession" -> {
                    session.write(call.arguments as String?)
                    result.success(null)
                }
                "audioReady" -> {
                    val loader = io.flutter.FlutterInjector.instance().flutterLoader()
                    audio = RecorderAudio(assets, loader.getLookupKeyForAsset("assets/recorder.wav"),
                        loader.getLookupKeyForAsset("assets/guitar.wav")) { controls.invokeMethod("position", it) }
                    result.success(null)
                }
                "openPractice" -> {
                    // 对齐模拟台完整画幅，避开刘海的留白只应用于工具栏。
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        val params = window.attributes
                        priorCutoutMode = params.layoutInDisplayCutoutMode
                        params.layoutInDisplayCutoutMode = LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
                        window.attributes = params
                    }
                    audio!!.openPractice(call.arguments == "guitar")
                    result.success(null)
                }
                "closePractice" -> {
                    audio!!.closePractice()
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        val params = window.attributes
                        params.layoutInDisplayCutoutMode = priorCutoutMode
                        window.attributes = params
                    }
                    result.success(null)
                }
                "pressKey", "click" -> {
                    if (service?.playing != true) {
                        if (call.method == "pressKey") audio!!.pressKey(call.arguments as Int)
                        else audio!!.click(call.arguments as Boolean)
                    }
                    result.success(null)
                }
                "liftKey" -> {
                    audio!!.liftKey()
                    result.success(null)
                }
                "preview", "tapTiles" -> {
                    if (service?.playing == true) {
                        result.error("busy","Playback in progress",null)
                        return@setMethodCallHandler
                    }
                    if (call.method == "tapTiles") {
                        audio!!.tapTiles(call.argument<List<Int>>("keys")!!, call.argument<Int>("duration")!!)
                    } else {
                        val parts = call.argument<List<Map<String, Any>>>("tracks")!!.map { part ->
                            PreviewTrack(part["instrument"] as String, part["notes"] as List<List<Number>>,
                                part["volume"] as Int)
                        }
                        audio!!.play(parts, call.argument<Int>("duration")!!,
                            call.argument<Boolean>("loop")!!, call.argument<Int>("offset")!!,
                            call.argument<Int>("resumeMs")!!)
                    }
                    result.success(null)
                }
                "previewVolumes" -> {
                    audio!!.setVolumes(call.arguments as List<Int>)
                    result.success(null)
                }
                "stepOnTiles" -> {
                    if (service?.playing != true) audio!!.stepOnTiles(call.arguments as Map<Int, Int>)
                    result.success(null)
                }
                "releaseTiles" -> {
                    audio!!.stepOnTiles(emptyMap())
                    result.success(null)
                }
                "silence" -> {
                    audio?.stop()
                    result.success(null)
                }
                "awake" -> {
                    val flag = android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                    if (call.arguments as Boolean) window.addFlags(flag) else window.clearFlags(flag)
                    result.success(null)
                }
                "writeDiagnostic" -> {
                    Diagnostics.write(player.dir, call.arguments as String)
                    result.success(null)
                }
                "saveLayout", "saveDiagnostics" -> {
                    if (export != null) {
                        result.error("busy", "Export in progress", null)
                        return@setMethodCallHandler
                    }
                    val logs = call.method == "saveDiagnostics"
                    export = Pair(if (logs) null else call.arguments as ByteArray, result)
                    val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = if (logs) "text/plain" else "image/png"
                        putExtra(Intent.EXTRA_TITLE, if (logs) "bugu-tunes-logs.txt" else "bugu-tiles.png")
                    }
                    try {
                        startActivityForResult(intent, 701)
                    } catch (error: ActivityNotFoundException) {
                        export = null
                        result.error("save", "No document picker", null)
                    }
                }
                "share" -> {
                    val intent = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_TEXT, call.arguments as String)
                    }
                    startActivity(Intent.createChooser(intent, null))
                    result.success(null)
                }
                "view" -> {
                    val id = call.arguments as String
                    val recent = player.ids("recent")
                    player.setIds("recent", (listOf(id) + (recent - id)).take(30))
                    result.success(player.state())
                }
                "status" -> result.success(player.state())
                "catalog" -> {
                    val known = call.argument<List<String>>("ids")!!.toSet()
                    if (call.argument<Boolean>("complete")!!) for (name in listOf("favorites", "recent")) {
                        val items = player.ids(name)
                        if (items.any { it !in known }) player.setIds(name, items.filter { it in known })
                    }
                    if (known.isEmpty()) {
                        RecorderService.disablePanel(prefs)
                        prefs.edit().remove("song").remove("bpm").remove("bar").remove("repeat").apply()
                    } else if (call.argument<Boolean>("reset")!!) {
                        player.select(call.argument<String>("song")!!,call.argument<Int>("bpm")!!, 0, false)
                    }
                    service?.reloadPanel(call.argument<Boolean>("reset")!!, catalogChanged = true)
                    result.success(player.state())
                }
                "settings" -> {
                    startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
                    result.success(null)
                }
                "select" -> {
                    player.select(call.argument<String>("song")!!, call.argument<Int>("bpm")!!,
                        call.argument<Int>("bar")!!, call.argument<Boolean>("repeat")!!)
                    service?.reloadPanel(true)
                    result.success(player.state())
                }
                "favorite" -> {
                    player.favorite(call.arguments as String)
                    service?.refreshLibrary()
                    result.success(player.state())
                }
                "sheetLetters" -> {
                    prefs.edit().putBoolean("sheetLetters", call.arguments as Boolean).apply()
                    result.success(player.state())
                }
                "language" -> {
                    prefs.edit().putString("language", call.arguments as String).apply()
                    service?.reloadPanel(false)
                    result.success(player.state())
                }
                "enable" -> {
                    if (service != null && prefs.contains("song")) {
                        prefs.edit().putBoolean("floating",true).apply()
                        service.syncPanel()
                    }
                    result.success(player.state())
                }
                "disable" -> {
                    RecorderService.disablePanel(prefs)
                    result.success(player.state())
                }
                "openSongApp" -> {
                    val link = call.arguments as String
                    if (!Regex("bugu-[a-z][a-z0-9-]{1,31}://import[?]from=bugu-tunes&song_id=[a-z0-9]{8}").matches(link)) {
                        result.success(false)
                        return@setMethodCallHandler
                    }
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(link)).addCategory(Intent.CATEGORY_BROWSABLE))
                        result.success(true)
                    } catch (_: ActivityNotFoundException) {
                        result.success(false)
                    } catch (_: SecurityException) {
                        result.success(false)
                    }
                }
                "openUrl" -> {
                    val url = Uri.parse(call.arguments as String)
                    if (url.scheme != "https" || url.host.isNullOrEmpty() || url.userInfo != null) {
                        result.error("url","HTTPS required",null)
                        return@setMethodCallHandler
                    }
                    try {
                        startActivity(Intent(Intent.ACTION_VIEW, url))
                        result.success(true)
                    } catch (_: ActivityNotFoundException) {
                        result.success(false)
                    }
                }
                else -> result.notImplemented()
            }
        }
    }

    override fun cleanUpFlutterEngine(flutterEngine: FlutterEngine) {
        audio?.stop()
        audio?.closePractice()
        audio = null
        RecorderService.onConnectionChanged = null
        player.prefs.unregisterOnSharedPreferenceChangeListener(listener)
        controls.setMethodCallHandler(null)
        super.cleanUpFlutterEngine(flutterEngine)
    }
}
