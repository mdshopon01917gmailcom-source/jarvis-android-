package com.antigem.jarvis

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.widget.Button
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var status: TextView
    private lateinit var bridge: NativeBridge
    private var pendingMic: PermissionRequest? = null
    private val hideHandler = android.os.Handler(android.os.Looper.getMainLooper())
    private val hideNativeBar = Runnable {
        findViewById<android.view.View>(R.id.nativeBar)?.visibility = android.view.View.GONE
        findViewById<android.view.View>(R.id.status)?.visibility = android.view.View.GONE
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        // keep the screen awake while JARVIS is in use and allow use from the lock screen
        window.addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (android.os.Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(
                android.view.WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    android.view.WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            )
        }

        webView = findViewById(R.id.webView)
        status = findViewById(R.id.status)

        findViewById<Button>(R.id.btnAccessibility).setOnClickListener {
            try {
                startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
            } catch (e: Exception) {
                startActivity(Intent(Settings.ACTION_SETTINGS))
            }
        }
        findViewById<Button>(R.id.btnNotifications).setOnClickListener {
            try {
                startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
            } catch (e: Exception) {
                startActivity(Intent(Settings.ACTION_SETTINGS))
            }
        }
        findViewById<Button>(R.id.btnService).setOnClickListener {
            val i = Intent(this, JarvisForegroundService::class.java)
            ContextCompat.startForegroundService(this, i)
            Toast.makeText(this, "JARVIS background service চালু হচ্ছে", Toast.LENGTH_SHORT).show()
        }
        findViewById<Button>(R.id.btnOverlay).setOnClickListener {
            if (Settings.canDrawOverlays(this)) {
                Toast.makeText(this, "Overlay অনুমতি আগেই আছে ✓", Toast.LENGTH_SHORT).show()
            } else {
                startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
            }
        }

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 11)
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.READ_CONTACTS), 13)
        }

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = true
            mediaPlaybackRequiresUserGesture = false
        }
        webView.webViewClient = object : WebViewClientCompat() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                assetLoader.shouldInterceptRequest(request.url)

            override fun onPageFinished(view: WebView, url: String) {
                super.onPageFinished(view, url)
                if (intent?.getBooleanExtra("voice", false) == true) {
                    intent?.removeExtra("voice")
                    view.evaluateJavascript("window.startLockVoice && window.startLockVoice()", null)
                }
            }
        }
        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread {
                    val wantsMic = request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                    if (wantsMic && ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                        request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
                    } else {
                        pendingMic = request
                        ActivityCompat.requestPermissions(this@MainActivity, arrayOf(Manifest.permission.RECORD_AUDIO), 12)
                    }
                }
            }
        }
        bridge = NativeBridge(this, webView)
        webView.addJavascriptInterface(bridge, "JarvisNative")
        webView.loadUrl("https://appassets.androidplatform.net/assets/jarvis/index.html")
    }

    override fun onDestroy() {
        try { bridge.destroy() } catch (e: Exception) {}
        try { webView.destroy() } catch (e: Exception) {}
        super.onDestroy()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == 12) {
            val granted = grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED
            val request = pendingMic
            pendingMic = null
            if (granted && request != null) request.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE))
            else request?.deny()
        }
    }

    override fun onResume() {
        super.onResume()
        JarvisForegroundService.appVisible = true
        val accessibility = JarvisAccessibilityService.isRunning()
        val notifications = JarvisNotificationListener.connected
        status.text = getString(
            R.string.status_fmt,
            if (accessibility) "✓" else "✗",
            if (notifications) "✓" else "✗"
        )
        val ready = accessibility && notifications
        findViewById<android.view.View>(R.id.nativeBar).visibility = if (ready) android.view.View.GONE else android.view.View.VISIBLE
        status.visibility = if (ready) android.view.View.GONE else android.view.View.VISIBLE
        hideHandler.removeCallbacks(hideNativeBar)
        if (!ready) hideHandler.postDelayed(hideNativeBar, 8000)
    }

    override fun onPause() {
        JarvisForegroundService.appVisible = false
        hideHandler.removeCallbacks(hideNativeBar)
        super.onPause()
    }
}
