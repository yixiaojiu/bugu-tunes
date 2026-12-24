package top.yixiaojiu.bugu_tunes

import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.SharedPreferences
import android.net.Uri
import android.provider.Settings
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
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
    private var export: Pair<ByteArray, MethodChannel.Result>? = null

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
                "preview", "tapTiles" -> {
                    if (service?.playing == true) {
                        result.error("busy","Playback in progress",null)
                        return@setMethodCallHandler
                    }
                    if (call.method == "tapTiles") {
                        audio!!.tapTiles(call.argument<List<Int>>("keys")!!, call.argument<Int>("duration")!!)
                    } else {
                        audio!!.play(call.argument<List<List<Number>>>("notes")!!, call.argument<Int>("duration")!!,
                            call.argument<Boolean>("loop")!!, call.argument<Int>("offset")!!,
                            call.argument<String>("instrument")!!)
                    }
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
                "saveLayout" -> {
                    export = Pair(call.arguments as ByteArray, result)
                    val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "image/png"
                        putExtra(Intent.EXTRA_TITLE, "bugu-tiles.png")
                    }
                    startActivityForResult(intent, 701)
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
        audio = null
        RecorderService.onConnectionChanged = null
        player.prefs.unregisterOnSharedPreferenceChangeListener(listener)
        controls.setMethodCallHandler(null)
        super.cleanUpFlutterEngine(flutterEngine)
    }
}
