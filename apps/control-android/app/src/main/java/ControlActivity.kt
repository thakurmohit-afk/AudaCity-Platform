package `in`.audacity.platform.dev.control

import android.annotation.SuppressLint
import android.os.Bundle
import android.os.CancellationSignal
import android.hardware.biometrics.BiometricPrompt
import androidx.compose.foundation.background
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.Alignment
import androidx.compose.ui.graphics.Brush
import android.webkit.*
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.Proxy
import java.net.URL

// Development only. Port forwarding must already be configured by the local operator.
private suspend fun pair(port: Int, code: String): String = withContext(Dispatchers.IO) {
    require(port in 1024..65535 && code.matches(Regex("[a-f0-9]{10}")))
    val origin = "http://127.0.0.1:$port"
    val request = URL("$origin/api/v1/login").openConnection(Proxy.NO_PROXY) as HttpURLConnection
    try {
        request.instanceFollowRedirects = false
        request.connectTimeout = 4000
        request.readTimeout = 5000
        request.requestMethod = "POST"
        request.doOutput = true
        request.setRequestProperty("Content-Type", "application/json")
        request.outputStream.use { it.write(JSONObject().put("code", code).toString().toByteArray()) }
        check(request.responseCode == 200 && request.contentLength in 1..1024)
        val body = request.inputStream.bufferedReader().use { it.readText() }
        val token = JSONObject(body).getString("token")
        check(token.matches(Regex("[a-zA-Z0-9_-]{43}")))
        "$origin/#$token"
    } finally {
        request.disconnect()
    }
}

class ControlActivity : ComponentActivity() {
    private var enabled by mutableStateOf(false)
    private var locked by mutableStateOf(false)
    private var notice by mutableStateOf("")
    private var attempt: CancellationSignal? = null

    override fun onStop() {
        if (enabled) locked = true
        attempt?.cancel()
        attempt = null
        super.onStop()
    }

    private fun authenticate() {
        if (attempt != null) return
        val signal = CancellationSignal()
        attempt = signal
        notice = ""
        val prompt = BiometricPrompt.Builder(this)
            .setTitle("Unlock AudaCity Control")
            .setNegativeButton("Cancel", mainExecutor) { _, _ -> attempt = null }
            .build()
        prompt.authenticate(signal, mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                if (attempt !== signal || signal.isCanceled) return
                attempt = null
                enabled = true
                locked = false
                notice = ""
            }
            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                if (attempt !== signal) return
                attempt = null
                notice = errString.toString()
            }
        })
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        setContent {
            val theme = darkColorScheme(primary=Color(0xffffcdaf), surface=Color(0xff15121c))
            MaterialTheme(colorScheme=theme) {
                Surface(Modifier.fillMaxSize()) {
                    var link by remember { mutableStateOf<String?>(null) }
                    val disconnect: () -> Unit = {
                        attempt?.cancel()
                        attempt = null
                        link = null
                        enabled = false
                        locked = false
                        notice = ""
                    }
                    Column(Modifier.safeDrawingPadding()) {
                        val current = link
                        if (current == null) PairScreen { link = it }
                        else if (locked) {
                            Column(Modifier.fillMaxSize().padding(28.dp),
                                verticalArrangement = Arrangement.Center,
                                horizontalAlignment = Alignment.CenterHorizontally) {
                                Text("AudaCity", style = MaterialTheme.typography.displaySmall)
                                Text("Control is locked")
                                if (notice.isNotEmpty()) Text(notice)
                                Button(onClick = { authenticate() }) { Text("Unlock") }
                                TextButton(onClick = disconnect) { Text("Forget session") }
                            }
                        } else {
                            Row(Modifier.fillMaxWidth(), horizontalArrangement=Arrangement.SpaceBetween) {
                                TextButton(onClick = { if (enabled) locked = true else authenticate() }) {
                                    Text(if (enabled) "Lock now" else "Enable biometric lock")
                                }
                                TextButton(onClick = disconnect) { Text("Disconnect") }
                            }
                            if (notice.isNotEmpty()) Text(notice)
                            ControlView(current)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PairScreen(ready: (String) -> Unit) {
    var port by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    Column(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(
        Color(0xff492838), Color(0xff211725), Color(0xff110f17)
    ))).imePadding().verticalScroll(rememberScrollState()).padding(26.dp), verticalArrangement = Arrangement.spacedBy(18.dp)) {
        Spacer(Modifier.height(24.dp))
        Text("AUDACITY   /   POCKET CONTROL", color=MaterialTheme.colorScheme.primary)
        Text("Pair your phone", style=MaterialTheme.typography.headlineLarge)
        Text("Connect over authorized USB forwarding. Open Settings → Pair Android on your host.")
        OutlinedTextField(port, { port=it.filter(Char::isDigit).take(5) },
            label={ Text("Forwarded port") }, singleLine=true,
            keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Number))
        OutlinedTextField(code, { code=it.trim().lowercase().take(10) }, singleLine=true,
            visualTransformation=PasswordVisualTransformation(), label={ Text("One-time code") })
        if (error) Text("Check the port and request a new code.", color=MaterialTheme.colorScheme.error)
        Button(onClick={
            busy=true
            scope.launch {
                try { ready(pair(port.toInt(),code)) }
                catch (_: Exception) { error=true }
                finally { busy=false; code="" }
            }
        }, enabled=!busy && code.length==10 && port.isNotEmpty()) {
            Text(if (busy) "Connecting…" else "Connect")
        }
        Text("Local simulation only", style=MaterialTheme.typography.labelMedium)
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun ControlView(link: String) {
    val origin = link.substringBefore("/#")
    AndroidView(modifier=Modifier.fillMaxSize(), factory={ context ->
        WebView(context).apply {
            settings.apply {
                javaScriptEnabled=true
                domStorageEnabled=true
                allowFileAccess=false
                allowContentAccess=false
                cacheMode=WebSettings.LOAD_NO_CACHE
            }
            webViewClient = object: WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) =
                    !request.url.toString().startsWith("$origin/")
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                    if (request.url.toString().startsWith("$origin/")) null
                    else WebResourceResponse("text/plain","UTF-8",null)
            }
            loadUrl(link)
        }
    }, onReset=null, onRelease={ it.stopLoading(); it.clearHistory(); it.destroy() }, update={})
}
