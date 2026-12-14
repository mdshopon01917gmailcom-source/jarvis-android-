package com.antigem.jarvis

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.os.IBinder
import androidx.core.app.NotificationCompat

/**
 * Keeps JARVIS alive in the background (voice, wake word, automation hooks).
 */
class JarvisForegroundService : Service() {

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
        val notification = NotificationCompat.Builder(this, CHANNEL)
            .setContentTitle("JARVIS চলছে")
            .setContentText("ব্যাকগ্রাউন্ড অ্যাপ কন্ট্রোল ও ভয়েস প্রস্তুত")
            .setSmallIcon(R.drawable.ic_jarvis)
            .setOngoing(true)
            .setContentIntent(open)
            .addAction(0, "🎙 কথা বলুন", talk)
            .build()
        startForeground(1, notification)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int = START_STICKY

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val CHANNEL = "jarvis_bg"
    }
}
