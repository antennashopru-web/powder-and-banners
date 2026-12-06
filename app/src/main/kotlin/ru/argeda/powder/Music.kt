package ru.argeda.powder

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer

/**
 * Музыка игры: свои мелодии из assets/audio (их пишет tools/audio/gen.py).
 * Меню — марш «Знамёна», мирное время — «Мирная долина», бой — «Сеча».
 * Между темами плавный переход, после битвы — короткая победная или печальная тема.
 */
class Music(private val ctx: Context) {
    private class Voice(val mp: MediaPlayer, val track: Int) { var gain = 0f; var target = 1f }

    private val voices = ArrayList<Voice>()
    private var want = -1
    private var paused = false
    /** 0..1 из настроек */
    var volume = 0.65f
        set(v) { field = v; apply() }

    /** какую тему играть; одна и та же тема не перезапускается */
    fun play(track: Int) {
        if (track == want) return
        want = track
        for (v in voices) v.target = 0f
        if (track < 0 || volume <= 0f) return
        val mp = open(track) ?: return
        val loop = track != WIN && track != LOSE
        mp.isLooping = loop
        val v = Voice(mp, track)
        // короткую тему конца битвы играем сразу на полную громкость
        if (!loop) { v.gain = 1f; for (o in voices) o.target = 0f }
        voices.add(v)
        mp.setVolume(v.gain * volume, v.gain * volume)
        if (!paused) mp.start()
    }

    /** плавные переходы; dt в секундах реального времени */
    fun tick(dt: Double) {
        if (voices.isEmpty()) return
        val it = voices.iterator()
        while (it.hasNext()) {
            val v = it.next()
            val step = (dt / FADE).toFloat()
            v.gain = if (v.gain < v.target) minOf(v.target, v.gain + step) else maxOf(v.target, v.gain - step)
            val done = !v.mp.isLooping && !paused && !v.mp.isPlaying
            if ((v.gain <= 0f && v.target <= 0f) || done) {
                try { v.mp.release() } catch (_: Exception) {}
                it.remove()
            } else v.mp.setVolume(v.gain * volume, v.gain * volume)
        }
    }

    private fun apply() {
        if (volume <= 0f) {
            for (v in voices) try { v.mp.release() } catch (_: Exception) {}
            voices.clear()
            return
        }
        if (voices.none { it.target > 0f } && want >= 0 && want != WIN && want != LOSE) {
            val w = want; want = -1; play(w)
        }
        for (v in voices) v.mp.setVolume(v.gain * volume, v.gain * volume)
    }

    fun pause() {
        paused = true
        for (v in voices) try { if (v.mp.isPlaying) v.mp.pause() } catch (_: Exception) {}
    }

    fun resume() {
        paused = false
        for (v in voices) try { if (v.target > 0f || v.gain > 0f) v.mp.start() } catch (_: Exception) {}
    }

    fun release() {
        for (v in voices) try { v.mp.release() } catch (_: Exception) {}
        voices.clear()
    }

    private fun open(track: Int): MediaPlayer? = try {
        val fd = ctx.assets.openFd("audio/" + FILES[track] + ".ogg")
        MediaPlayer().apply {
            setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
            setDataSource(fd.fileDescriptor, fd.startOffset, fd.length)
            fd.close()
            prepare()
        }
    } catch (e: Exception) {
        android.util.Log.e("PowderMusic", "open $track", e); null
    }

    companion object {
        const val MENU = 0
        const val PEACE = 1
        const val BATTLE = 2
        const val WIN = 3
        const val LOSE = 4
        private val FILES = arrayOf("m_menu", "m_peace", "m_battle", "m_win", "m_lose")
        /** секунды на переход между темами */
        private const val FADE = 2.5
        /** уровни громкости в меню: выкл, тихо, средне, громко */
        val LEVELS = floatArrayOf(0f, 0.3f, 0.6f, 1f)
    }
}
