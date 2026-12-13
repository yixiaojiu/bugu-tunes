package top.yixiaojiu.bugu_tunes

import org.junit.Assert.*
import org.junit.Test

class RecorderTest {
    private val official = "com.miHoYo.Planet"
    private val bilibili = "com.miHoYo.Planet.bilibili"
    private val games = setOf(official, bilibili)
    private val simulator = "top.yixiaojiu.recorder_sim"

    @Test fun bothGamePackagesCanStartAndContinueWhenTheKeyIsClear() {
        for (game in games) {
            assertEquals(8, playableWindow(games, game, 8, 8, null))
            assertEquals(8, playableWindow(games, game, 8, 8, 8))
        }
    }

    @Test fun gameAndSimulatorTargetsAreIsolated() {
        val debug = setOf(simulator)
        assertEquals(8, playableWindow(debug, simulator, 8, 8, null))
        for (game in games) assertNull(playableWindow(debug, game, 8, 8, null))
        assertNull(playableWindow(games, simulator, 8, 8, null))
    }

    @Test fun wrongPackageUnknownWindowAndCoveredKeyDoNotAllowInput() {
        for (playingId in listOf(null, 8)) {
            assertNull(playableWindow(games, "$official.other", 8, 8, playingId))
            assertNull(playableWindow(games, null, 8, 8, playingId))
            assertNull(playableWindow(games, official, 8, null, playingId))
            assertNull(playableWindow(games, bilibili, 8, 9, playingId))
        }
    }

    @Test fun replacementWindowNeedsManualRestartEvenInAnAllowedPackage() {
        assertEquals(8, playableWindow(games, official, 8, 8, null))
        assertNull(playableWindow(games, official, 9, 9, 8))
        assertNull(playableWindow(games, bilibili, 9, 9, 8))
        assertEquals(9, playableWindow(games, bilibili, 9, 9, null))
    }

    @Test fun portraitIsForSongChoiceOnly() {
        val portrait = RecorderScreen(1200, 2670, 0, 520)
        assertFalse(portrait.landscape)
        assertFalse(RecorderScreen(1200, 1200, 0, 520).landscape)
        assertTrue(RecorderScreen(2670, 1200, 1, 520).landscape)
    }

    @Test fun reversingLandscapeInvalidatesTheScreenAndUsesSeparateSavedKeys() {
        val screen = RecorderScreen(2670, 1200, 1, 520)
        assertEquals("2670x1200_1", screen.slot)
        assertEquals(screen, screen.copy())
        val reverse = screen.copy(rotation = 3)
        assertNotEquals(screen, reverse)
        assertNotEquals(screen.slot, reverse.slot)
        assertNotEquals(screen, screen.copy(width = 2400))
    }

    @Test fun startBarClipsCrossingNoteAndPreservesRests() {
        val score = scoreAt(listOf(Beat(0,0.0,2.5), Beat(2,3.5,4.0)), 6,120,2)
        assertEquals(listOf(Tone(0,0,250), Tone(2,750,1000)), score.notes)
        assertEquals(2000, score.duration)
        assertEquals(750, scoreAt(listOf(Beat(2,3.5,4.0)), 6,120,2).notes.single().start)
    }

    @Test fun highTempoUsesAbsoluteBeatTimeEvenAcrossUnevenBars() {
        val score = scoreAt(List(376) { Beat(1,it.toDouble(),it + 1.0) },376,278,0)
        assertEquals(Tone(1,216,432),score.notes[1])
        assertEquals(81151,score.duration)
        assertTrue(score.notes.zipWithNext().all { (a,b) -> a.end == b.start })
    }

    @Test fun repeatIntervalIncludesRestsAtBothEndsOfSelectedBars() {
        val score = scoreAt(listOf(Beat(0,0.0,1.0), Beat(2,5.0,6.0)), 8,120,4)
        assertEquals(listOf(Tone(2,500,1000)),score.notes)
        assertEquals(2000,score.duration)
    }

    @Test fun localeUsesChinesePreferenceThenDeviceOrder() {
        assertEquals("zh",preferredLanguage(listOf("en","zh")))
        assertEquals("ja",preferredLanguage(listOf("fr","ja","en")))
        assertEquals("zh",preferredLanguage(listOf("fr")))
    }

    @Test fun referenceScreen() {
        val points = KeyRow.initial(2670, 1200)
        val centers = listOf(682, 899, 1117, 1335, 1553, 1770, 1988)
        points.forEachIndexed { i, point ->
            assertEquals(centers[i].toFloat(), point.x, 1f)
            assertEquals(958f, point.y, 1f)
        }
    }

    @Test fun differentDisplays() {
        for ((w, h) in listOf(1920 to 1080, 2400 to 1080, 2048 to 1536)) {
            val points = KeyRow.initial(w, h)
            assertTrue(KeyRow.ordered(points))
            assertTrue(points.all { it.x > 0 && it.x < w && it.y > 0 && it.y < h })
            assertEquals(w / 2f, points[3].x, 0.01f)
        }
    }

    @Test fun endsThenFineTune() {
        val left = KeyRow.move(KeyRow.initial(2670,1200), 0, KeyPoint(600f,900f))
        val both = KeyRow.move(left, 6, KeyPoint(1800f,960f))
        assertEquals(KeyPoint(1200f,930f), both[3])
        val corrected = KeyRow.move(both, 2, KeyPoint(1010f,913f))
        assertEquals(KeyPoint(1010f,913f), corrected[2])
        assertEquals(both[3], corrected[3])
        assertFalse(KeyRow.ordered(KeyRow.move(both, 1, both[5])))
    }

    @Test fun delaysDoNotShiftTheNextBeat() {
        val tone = Tone(4, 4000, 5333)
        assertEquals(1258L, tone.holdMillis(4000))
        assertEquals(1228L, tone.holdMillis(4030))
        assertTrue(tone.holdMillis(5300) <= 0)
    }

    @Test fun senbonzakuraKeepsSeparatePressesOnConsecutiveBeats() {
        val first = Tone(1, 0, 216)
        val second = Tone(1, 216, 432)
        assertEquals(62L, Tone(2,0,93).holdMillis(0))
        assertEquals(144L, first.holdMillis(0))
        assertEquals(72L, second.start - first.holdMillis(0))
        assertEquals(134L, second.holdMillis(226))
    }
}
