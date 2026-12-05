package com.chikki.smarthome

import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Window
import androidx.compose.ui.window.application
import androidx.compose.ui.window.rememberWindowState

fun main() = application {
    val serverUrl = System.getenv("CHIKKI_SERVER_URL")?.trim()?.trimEnd('/')
        ?.takeIf { it.isNotBlank() }
        ?: "http://localhost:8080"

    Window(
        onCloseRequest = ::exitApplication,
        title = "CHIKKI · Smart Home Assistant",
        state = rememberWindowState(width = 1200.dp, height = 780.dp),
    ) {
        ChikkiApp(defaultServerUrl = serverUrl)
    }
}
