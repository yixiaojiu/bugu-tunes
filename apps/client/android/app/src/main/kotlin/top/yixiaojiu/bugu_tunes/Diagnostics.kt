package top.yixiaojiu.bugu_tunes

import java.io.File
import java.io.IOException
import java.io.OutputStream
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.Executors

// 同一进程内的 Flutter 和无障碍服务共用队列，Activity 退出不影响服务记录。
internal object Diagnostics {
    private val queue = Executors.newSingleThreadExecutor()

    fun write(dir: File, event: String) {
        val now = System.currentTimeMillis()
        queue.execute {
            try {
                files(dir).write(now, event)
            } catch (_: IOException) {
                // 日志写入失败不能中断演奏。
            }
        }
    }

    private lateinit var log: DiagnosticFiles
    private fun files(dir: File): DiagnosticFiles {
        if (!::log.isInitialized) log = DiagnosticFiles(File(dir, "logs"))
        return log
    }

    fun export(dir: File, output: () -> OutputStream, done: (Boolean) -> Unit) {
        queue.execute {
            try {
                output().use { files(dir).export(System.currentTimeMillis(), it) }
                done(true)
            } catch (_: Exception) {
                done(false)
            }
        }
    }
}

internal class DiagnosticFiles(private val dir: File) {
    private val format = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS", Locale.ROOT)
    private val logName = Regex("""\d{4}-\d\d-\d\d\.[01]\.log""")
    private var day = ""

    private fun recent(now: Long): List<File> {
        format.timeZone = TimeZone.getDefault()
        dir.mkdirs()
        val date = Calendar.getInstance().apply { timeInMillis = now }
        val days = List(3) {
            val name = format.format(date.time).take(10)
            date.add(Calendar.DATE, -1)
            name
        }
        val files = dir.listFiles() ?: throw IOException("Cannot list logs")
        return files.filter {
            if (!logName.matches(it.name)) return@filter false
            if (it.name.take(10) in days) return@filter true
            if (!it.delete()) throw IOException("Cannot expire log")
            false
        }.sortedBy { it.name }
    }

    fun write(now: Long, event: String) {
        format.timeZone = TimeZone.getDefault()
        val stamp = format.format(now)
        val today = stamp.take(10)
        if (day != today) {
            recent(now)
            day = today
        }
        val bytes = "$stamp ${event.take(4096)}\n".toByteArray()
        val file = File(dir, "$day.1.log")
        if (file.length() + bytes.size > 500_000 && !file.renameTo(File(dir, "$day.0.log"))) {
            throw IOException("Cannot rotate log")
        }
        file.appendBytes(bytes)
    }

    fun export(now: Long, output: OutputStream) {
        val files = recent(now)
        if (files.isEmpty()) throw IOException("No logs")
        files.forEach { file -> file.inputStream().use { it.copyTo(output) } }
    }
}
