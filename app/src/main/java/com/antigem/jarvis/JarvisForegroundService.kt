package com.antigem.jarvis

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.core.app.NotificationCompat

/**
 * Keeps JARVIS alive in the background: listens for the wake word ("Hey JARVIS")
 * and opens the voice screen when it hears it.
 */
class JarvisForegroundService : Service() {

    private var recognizer: SpeechRecognizer? = null
    private var stopped = false
    private val handler = Handler(Looper.getMainLooper())
    private val wakeRegex = Regex("(জার্ভিস|জারভিস|jarvis)", RegexOption.IGNORE_CASE)
    private var savedSystemVol = -1
    private var savedNotifVol = -1

    private fun muteBeeps() {
        try {
            val am = getSystemService(AUDIO_SERVICE) as android.media.AudioManager
            if (savedSystemVol < 0) savedSystemVol = am.getStreamVolume(android.media.AudioManager.STREAM_SYSTEM)
            if (savedNotifVol < 0) savedNotifVol = am.getStreamVolume(android.media.AudioManager.STREAM_NOTIFICATION)
            am.setStreamVolume(android.media.AudioManager.STREAM_SYSTEM, 0, 0)
            am.setStreamVolume(android.media.AudioManager.STREAM_NOTIFICATION, 0, 0)
        } catch (e: Exception) {}
    }

    private fun restoreBeeps() {
        try {
            val am = getSystemService(AUDIO_SERVICE) as android.media.AudioManager
            if (savedSystemVol >= 0) am.setStreamVolume(android.media.AudioManager.STREAM_SYSTEM, savedSystemVol, 0)
            if (savedNotifVol >= 0) am.setStreamVolume(android.media.AudioManager.STREAM_NOTIFICATION, savedNotifVol, 0)
        } catch (e: Exception) {}
        savedSystemVol = -1
        savedNotifVol = -1
    }

    override fun onCreate() {
        super.onCreate()
        val manager = getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(
            NotificationChannel(CHANNEL, "JARVIS", NotificationManager.IMPORTANCE_LOW)
        )
        val open = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val talk = PendingIntent.getActivity(
            this, 1, Intent(this, MainActivity::class.java).putExtra("voice", true),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val stopService = PendingIntent.getService(
            this, 2, Intent(this, JarvisForegroundService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = NotificationCompat.Builder(this, CHANNEL)
            .setContentTitle("JARVIS শুনছে")
            .setContentText("“Hey JARVIS” বলুন — লোগো ছাড়াই ডাকতে পারবেন")
            .setSmallIcon(R.drawable.ic_jarvis)
            .setOngoing(true)
            .setContentIntent(open)
            .addAction(0, "🎙 কথা বলুন", talk)
            .addAction(0, "⏹ বন্ধ করুন", stopService)
            .build()
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(1, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
        } else {
            startForeground(1, notification)
        }
        startWakeListening()
        muteBeeps()
    }

    private fun startWakeListening() {
        if (!SpeechRecognizer.isRecognitionAvailable(this)) return
        if (androidx.core.content.ContextCompat.checkSelfPermission(this, android.Manifest.permission.RECORD_AUDIO) != android.content.pm.PackageManager.PERMISSION_GRANTED) return
        stopped = false
        handler.post {
            if (recognizer == null) recognizer = SpeechRecognizer.createSpeechRecognizer(this)
            recognizer?.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) {}
                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(rmsdB: Float) {}
                override fun onBufferReceived(buffer: ByteArray?) {}
                override fun onEndOfSpeech() {}
                override fun onPartialResults(partialResults: Bundle?) {
                    checkWake(partialResults)
                }
                override fun onResults(results: Bundle?) {
                    if (!checkWake(results)) restartSoon()
                }
                override fun onError(error: Int) {
                    restartSoon()
                }
                override fun onEvent(eventType: Int, params: Bundle?) {}
            })
            listen()
        }
    }

    private fun checkWake(bundle: Bundle?): Boolean {
        val text = bundle?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.joinToString(" ") ?: return false
        if (!wakeRegex.containsMatchIn(text)) return false
        onWake()
        return true
    }

    private fun listen() {
        if (stopped) return
        if (appVisible) {
            try { recognizer?.destroy() } catch (e: Exception) {}
            recognizer = null
            handler.postDelayed({ listen() }, 1500)
            return
        }
        try {
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, "bn-BD")
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            }
            recognizer?.startListening(intent)
        } catch (e: Exception) {
            restartSoon()
        }
    }

    private fun restartSoon() {
        if (stopped) return
        handler.postDelayed({ listen() }, 900)
    }

    private fun onWake() {
        try { recognizer?.cancel() } catch (e: Exception) {}
        val i = Intent(this, MainActivity::class.java)
            .putExtra("voice", true)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        try {
            val accessibility = JarvisAccessibilityService.instance
            if (accessibility != null) accessibility.startActivity(i) else startActivity(i)
        } catch (e: Exception) {
            // background activity start blocked: fall back to the notification action
        }
        restartSoon()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSelf()
            return START_NOT_STICKY
        }
        return START_STICKY
    }

    override fun onDestroy() {
        stopped = true
        restoreBeeps()
        handler.removeCallbacksAndMessages(null)
        try { recognizer?.destroy() } catch (e: Exception) {}
        recognizer = null
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val CHANNEL = "jarvis_bg"
        const val ACTION_STOP = "com.antigem.jarvis.STOP_LISTENING"

        @Volatile
        var appVisible = false
    }
}
