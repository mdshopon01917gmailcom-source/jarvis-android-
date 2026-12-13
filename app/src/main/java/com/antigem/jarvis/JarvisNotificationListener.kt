package com.antigem.jarvis

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/**
 * Keeps the last 30 notifications in memory so JARVIS can read them.
 * Requires the user to grant notification access in Android Settings.
 */
class JarvisNotificationListener : NotificationListenerService() {

    override fun onListenerConnected() {
        connected = true
    }

    override fun onListenerDisconnected() {
        connected = false
    }

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        val extras = sbn.notification.extras
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString().orEmpty()
        if (title.isBlank() && text.isBlank()) return
        synchronized(lock) {
            recent.addLast(Notif(sbn.packageName, title, text, sbn.postTime))
            while (recent.size > 30) recent.removeFirst()
        }
    }

    data class Notif(val pkg: String, val title: String, val text: String, val time: Long)

    companion object {
        @Volatile
        var connected = false

        private val lock = Any()
        private val recent = ArrayDeque<Notif>()

        fun snapshot(): List<Notif> = synchronized(lock) { recent.toList() }
    }
}
