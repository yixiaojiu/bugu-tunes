package top.yixiaojiu.bugu_tunes

import java.io.ByteArrayOutputStream
import java.io.File
import java.util.Calendar
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class DiagnosticsTest {
    @get:Rule val temp = TemporaryFolder()

    private fun day(offset: Int) = Calendar.getInstance().apply {
        set(2026, Calendar.DECEMBER, 30 + offset, 12, 0, 0)
    }.timeInMillis

    @Test fun cleanOnWriteRestartAndExport() {
        val dir = File(temp.root, "logs")
        val logs = DiagnosticFiles(dir)
        repeat(4) { logs.write(day(it), "event$it") }
        assertEquals(3, dir.listFiles()!!.size)
        val reopened = DiagnosticFiles(dir)
        reopened.write(day(4), "event4")
        assertEquals(3, dir.listFiles()!!.size)
        val bytes = ByteArrayOutputStream()
        reopened.export(day(5), bytes)
        assertEquals(2, dir.listFiles()!!.size)
        assertEquals(listOf("event3", "event4"), bytes.toString("UTF-8").trim().lines().map { it.substringAfter(' ') })
    }

    @Test fun rotationKeepsLatestEventsWithinBudget() {
        val dir = File(temp.root, "logs")
        val logs = DiagnosticFiles(dir)
        val line = "测".repeat(3000)
        repeat(4) { i ->
            logs.write(day(i), "first")
            repeat(130) { logs.write(day(i), line) }
            logs.write(day(i), "failed$i")
        }
        val bytes = ByteArrayOutputStream()
        logs.export(day(3), bytes)
        assertTrue(bytes.size() <= 3_000_000)
        assertEquals(6, dir.listFiles()!!.size)
        assertTrue(dir.listFiles()!!.all { it.length() <= 500_000 })
        val text = bytes.toString("UTF-8")
        assertFalse(text.contains("first"))
        assertFalse(text.contains("failed0"))
        assertTrue(text.endsWith("failed3\n"))
    }
}
