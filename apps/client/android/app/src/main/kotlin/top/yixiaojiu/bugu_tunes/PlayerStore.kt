package top.yixiaojiu.bugu_tunes

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

class PlayerStore(context: Context) {
    private val debug = context.applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE != 0
    val dir = File(context.filesDir, if (debug) "debug" else "release").apply { mkdirs() }
    val prefs = context.getSharedPreferences(if (debug) "recorder" else "recorder-release", Context.MODE_PRIVATE)
    val catalog = File(dir, "panel.json")
    val songs = linkedMapOf<String, JSONObject>()
    // 从分类选曲时记下顺序。播放会更新最近记录，不能让它改变上一首、下一首。
    lateinit var order: List<String>
    var rate = 1.0

    fun resetSelection() {
        val current = songs.getValue(prefs.getString("song", null)!!)
        order = sameInstrument(songs.keys, current)
        rate = prefs.getInt("bpm", 0).toDouble() / current.getInt("bpm")
    }

    fun sameInstrument(ids: Collection<String>, current: JSONObject): List<String> {
        val instrument = current.optString("instrument", "recorder")
        return ids.filter { songs[it]?.optString("instrument", "recorder") == instrument }
    }

    fun readSongs() {
        val data = JSONArray(catalog.readText())
        songs.clear()
        for (i in 0 until data.length()) {
            val item = data.getJSONObject(i)
            songs[item.getString("id")] = item
        }
        resetSelection()
    }

    fun ids(name: String): List<String> {
        val ids = JSONArray(prefs.getString(name, "[]")!!)
        return List(ids.length()) { ids.getString(it) }
    }

    fun setIds(name: String, items: List<String>) {
        prefs.edit().putString(name, JSONArray(items).toString()).apply()
    }

    fun favorite(id: String) {
        val items = ids("favorites")
        setIds("favorites", if (id in items) items - id else listOf(id) + items)
    }

    fun select(id: String, bpm: Int, bar: Int, repeat: Boolean) {
        prefs.edit().putString("song", id).putInt("bpm", bpm).putInt("bar", bar)
            .putBoolean("repeat", repeat).apply()
    }

    fun state() = mapOf(
        "connected" to (RecorderService.connected != null),
        "floating" to prefs.getBoolean("floating", false),
        "song" to prefs.getString("song", null),
        "bpm" to prefs.getInt("bpm", 0),
        "bar" to prefs.getInt("bar", 0),
        "repeat" to prefs.getBoolean("repeat", false),
        "sheetLetters" to prefs.getBoolean("sheetLetters", false),
        "language" to prefs.getString("language", "auto"),
        "favorites" to ids("favorites"), "recent" to ids("recent")
    )

    fun language(): String {
        val choice = prefs.getString("language", "auto")!!
        if (choice != "auto") return choice
        val locales = android.content.res.Resources.getSystem().configuration.locales
        val languages = List(locales.size()) { locales[it].language }
        return preferredLanguage(languages)
    }
}
