package com.antigem.jarvis

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.telephony.SmsManager
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

/**
 * JS bridge exposed to the bundled JARVIS web app as `window.JarvisNative`.
 * Everything here runs on the WebView's JS thread, so UI work is posted to the main thread.
 */
class NativeBridge(private val activity: Activity, private val webView: WebView) {

    private val context: Context = activity
    private var recognizer: SpeechRecognizer? = null
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var pendingSpeech: SpeakReq? = null

    private data class SpeakReq(val text: String, val lang: String, val pitch: Float, val rate: Float)

    init {
        try {
            tts = TextToSpeech(context) { status ->
                ttsReady = status == TextToSpeech.SUCCESS
                if (ttsReady) {
                    val p = pendingSpeech
                    pendingSpeech = null
                    if (p != null) speak(p.text, p.lang, p.pitch, p.rate)
                }
            }
        } catch (e: Exception) {
            tts = null
        }
    }

    private fun main(block: () -> Unit) {
        Handler(Looper.getMainLooper()).post(block)
    }

    private var savedSystemVol = -1
    private var savedNotifVol = -1
    private fun muteBeeps() {
        try {
            val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
            if (savedSystemVol < 0) savedSystemVol = am.getStreamVolume(AudioManager.STREAM_SYSTEM)
            if (savedNotifVol < 0) savedNotifVol = am.getStreamVolume(AudioManager.STREAM_NOTIFICATION)
            am.setStreamVolume(AudioManager.STREAM_SYSTEM, 0, 0)
            am.setStreamVolume(AudioManager.STREAM_NOTIFICATION, 0, 0)
        } catch (e: Exception) {}
    }
    private fun restoreBeeps() {
        try {
            val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
            if (savedSystemVol >= 0) am.setStreamVolume(AudioManager.STREAM_SYSTEM, savedSystemVol, 0)
            if (savedNotifVol >= 0) am.setStreamVolume(AudioManager.STREAM_NOTIFICATION, savedNotifVol, 0)
        } catch (e: Exception) {}
        savedSystemVol = -1
        savedNotifVol = -1
    }

    @JavascriptInterface
    fun available(): Boolean = true

    @JavascriptInterface
    fun openApp(name: String): Boolean {
        val needle = name.trim().lowercase()
        if (needle.isEmpty()) return false
        val pm = context.packageManager
        val probe = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val apps = pm.queryIntentActivities(probe, 0)
        val match = apps.firstOrNull {
            it.loadLabel(pm).toString().lowercase().contains(needle) ||
                it.activityInfo.packageName.lowercase().contains(needle)
        } ?: return false
        val launch = Intent(Intent.ACTION_MAIN)
            .addCategory(Intent.CATEGORY_LAUNCHER)
            .setClassName(match.activityInfo.packageName, match.activityInfo.name)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        main {
            try {
                context.startActivity(launch)
            } catch (e: Exception) {
                Toast.makeText(context, "অ্যাপ খোলা যাচ্ছে না", Toast.LENGTH_SHORT).show()
            }
        }
        return true
    }

    @JavascriptInterface
    fun findContactNumber(name: String): String {
        try {
            if (androidx.core.content.ContextCompat.checkSelfPermission(context, android.Manifest.permission.READ_CONTACTS) != android.content.pm.PackageManager.PERMISSION_GRANTED) return ""
            val uri = android.provider.ContactsContract.CommonDataKinds.Phone.CONTENT_URI
            val projection = arrayOf(
                android.provider.ContactsContract.CommonDataKinds.Phone.NUMBER,
                android.provider.ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME
            )
            val cursor = context.contentResolver.query(uri, projection, null, null, null) ?: return ""
            var exact = ""
            var partial = ""
            val needle = name.trim().lowercase()
            cursor.use { c ->
                while (c.moveToNext()) {
                    val number = c.getString(0) ?: continue
                    val display = (c.getString(1) ?: continue).lowercase()
                    if (display == needle) { exact = number; break }
                    if (partial.isEmpty() && display.contains(needle)) partial = number
                }
            }
            return exact.ifEmpty { partial }
        } catch (e: Exception) {
            return ""
        }
    }

    @JavascriptInterface
    fun sendWhatsApp(number: String, message: String): Boolean {
        return try {
            val digits = number.replace(Regex("[^0-9]"), "")
            val url = "https://wa.me/" + digits + "?text=" + Uri.encode(message)
            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            Handler(Looper.getMainLooper()).postDelayed({ pressWhatsAppSend(0) }, 4500)
            true
        } catch (e: Exception) {
            false
        }
    }

    private fun pressWhatsAppSend(attempt: Int) {
        val acc = JarvisAccessibilityService.instance ?: return
        if (acc.clickByViewId("com.whatsapp:id/send")) return
        if (acc.clickByText("Send") || acc.clickByText("পাঠান") || acc.clickByText("পাঠাও")) return
        if (attempt < 4) Handler(Looper.getMainLooper()).postDelayed({ pressWhatsAppSend(attempt + 1) }, 1600)
    }

    @JavascriptInterface
    fun launchPackage(pkg: String): Boolean {
        val launch = context.packageManager.getLaunchIntentForPackage(pkg) ?: return false
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        main {
            try { context.startActivity(launch) } catch (e: Exception) {}
        }
        return true
    }

    @JavascriptInterface
    fun clickTextInApp(text: String): Boolean =
        JarvisAccessibilityService.instance?.clickByText(text) ?: false

    @JavascriptInterface
    fun typeIntoField(text: String): Boolean =
        JarvisAccessibilityService.instance?.typeText(text) ?: false

    @JavascriptInterface
    fun screenText(): String =
        JarvisAccessibilityService.instance?.screenText(2000) ?: ""

    @JavascriptInterface
    fun pressBack(): Boolean = JarvisAccessibilityService.instance?.globalBack() ?: false

    @JavascriptInterface
    fun openUrl(url: String) {
        main {
            try {
                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            } catch (e: Exception) {
                Toast.makeText(context, "লিংক খোলা যাচ্ছে না", Toast.LENGTH_SHORT).show()
            }
        }
    }

    @JavascriptInterface
    fun makeCall(number: String) {
        main {
            try {
                context.startActivity(Intent(Intent.ACTION_CALL, Uri.parse("tel:$number")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            } catch (e: Exception) {
                try {
                    context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$number")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                } catch (e2: Exception) {
                    Toast.makeText(context, "কল করা যাচ্ছে না", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    @JavascriptInterface
    fun sendSms(number: String, text: String): Boolean {
        return try {
            val sms = if (android.os.Build.VERSION.SDK_INT >= 31) {
                context.getSystemService(SmsManager::class.java)
            } else {
                @Suppress("DEPRECATION")
                SmsManager.getDefault()
            }
            sms.sendTextMessage(number, null, text, null, null)
            true
        } catch (e: Exception) {
            main {
                try {
                    context.startActivity(
                        Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:$number"))
                            .putExtra("sms_body", text)
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    )
                } catch (e2: Exception) {
                    Toast.makeText(context, "SMS পাঠানো যাচ্ছে না", Toast.LENGTH_SHORT).show()
                }
            }
            false
        }
    }

    @JavascriptInterface
    fun notifications(limit: Int): String {
        val arr = JSONArray()
        val max = if (limit in 1..50) limit else 10
        JarvisNotificationListener.snapshot().takeLast(max).forEach { n ->
            arr.put(JSONObject().apply {
                put("app", n.pkg)
                put("title", n.title)
                put("text", n.text)
                put("time", n.time)
            })
        }
        return arr.toString()
    }

    @JavascriptInterface
    fun clickText(text: String): Boolean =
        JarvisAccessibilityService.instance?.clickByText(text) ?: false

    @JavascriptInterface
    fun back(): Boolean = JarvisAccessibilityService.instance?.globalBack() ?: false

    @JavascriptInterface
    fun home(): Boolean = JarvisAccessibilityService.instance?.globalHome() ?: false

    @JavascriptInterface
    fun accessibilityEnabled(): Boolean = JarvisAccessibilityService.isRunning()

    @JavascriptInterface
    fun notificationsEnabled(): Boolean = JarvisNotificationListener.connected

    @JavascriptInterface
    fun nativeSpeechAvailable(): Boolean = SpeechRecognizer.isRecognitionAvailable(context)

    @JavascriptInterface
    fun ttsAvailable(): Boolean = tts != null

    @JavascriptInterface
    fun speak(text: String, lang: String, pitch: Float, rate: Float): Boolean {
        val engine = tts ?: return false
        if (!ttsReady) {
            pendingSpeech = SpeakReq(text, lang, pitch, rate)
            return true
        }
        return try {
            val locale = Locale.forLanguageTag(lang.replace('_', '-'))
            val result = engine.setLanguage(locale)
            if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) {
                engine.setLanguage(Locale.getDefault())
            }
            engine.setPitch(pitch.coerceIn(0.5f, 2f))
            engine.setSpeechRate(rate.coerceIn(0.5f, 2f))
            engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, "jarvis")
            true
        } catch (e: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun stopSpeaking() {
        main {
            try { tts?.stop() } catch (e: Exception) {}
        }
    }

    @JavascriptInterface
    fun speakNative(text: String, lang: String, pitch: Double, rate: Double): Boolean =
        speak(text, lang, pitch.toFloat(), rate.toFloat())

    @JavascriptInterface
    fun stopNativeSpeech() { stopSpeaking() }

    @JavascriptInterface
    fun startVoiceInput(lang: String) {
        activity.runOnUiThread {
            try {
                if (recognizer == null) recognizer = SpeechRecognizer.createSpeechRecognizer(activity)
                recognizer?.setRecognitionListener(object : RecognitionListener {
                    override fun onReadyForSpeech(params: Bundle?) {}
                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(rmsdB: Float) {}
                    override fun onBufferReceived(buffer: ByteArray?) {}
                    override fun onEndOfSpeech() {}
                    override fun onError(error: Int) { restoreBeeps(); emit("", true, "error:$error") }
                    override fun onResults(results: Bundle?) {
                        restoreBeeps()
                        val list = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        emit(list?.firstOrNull() ?: "", true, null)
                    }
                    override fun onPartialResults(partialResults: Bundle?) {
                        val list = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        emit(list?.firstOrNull() ?: "", false, null)
                    }
                    override fun onEvent(eventType: Int, params: Bundle?) {}
                })
                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang)
                    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                    putExtra(RecognizerIntent.EXTRA_PROMPT, "জার্ভিস শুনছে…")
                }
                recognizer?.startListening(intent)
                muteBeeps()
            } catch (e: Exception) {
                emit("", true, "error:" + e.message)
            }
        }
    }

    @JavascriptInterface
    fun stopVoiceInput() {
        activity.runOnUiThread {
            try { recognizer?.stopListening() } catch (e: Exception) {}
            restoreBeeps()
        }
    }

    private fun emit(text: String, final: Boolean, error: String?) {
        main {
            val t = JSONObject.quote(text)
            val err = if (error != null) JSONObject.quote(error) else "null"
            webView.evaluateJavascript(
                "window.onNativeSpeech && window.onNativeSpeech($t, $final, $err)", null
            )
        }
    }

    fun destroy() {
        try { recognizer?.destroy() } catch (e: Exception) {}
        recognizer = null
        try { tts?.shutdown() } catch (e: Exception) {}
        tts = null
    }

    @JavascriptInterface
    fun toast(message: String) {
        main { Toast.makeText(context, message, Toast.LENGTH_SHORT).show() }
    }
}
