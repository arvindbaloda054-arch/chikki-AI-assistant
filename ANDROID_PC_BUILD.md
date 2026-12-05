# Chikki Android + PC builds

The Android and PC editions use the same Compose Multiplatform UI and the same Chikki server API. Account, payment status, devices, chat, and assistant settings are shared through the configured backend URL.

## Android

The Firebase file is at `composeApp/google-services.json` and is configured for package `com.chikki_ai_assistant`.

For the Android emulator with the backend running on the development computer:

```powershell
.\gradlew.bat :composeApp:assembleDebug -PchikkiServerUrl=http://10.0.2.2:8080
```

For a deployed backend, replace the URL:

```powershell
.\gradlew.bat :composeApp:assembleDebug -PchikkiServerUrl=https://YOUR-CHIKKI-DOMAIN
```

Install the generated APK from `composeApp/build/outputs/apk/debug/`.

## PC desktop

Run the desktop app against the local backend:

```powershell
$env:CHIKKI_SERVER_URL = "http://localhost:8080"
.\gradlew.bat :composeApp:run
```

Run it against the same deployed backend as Android:

```powershell
$env:CHIKKI_SERVER_URL = "https://YOUR-CHIKKI-DOMAIN"
.\gradlew.bat :composeApp:run
```

Package a Windows installer:

```powershell
$env:CHIKKI_SERVER_URL = "https://YOUR-CHIKKI-DOMAIN"
.\gradlew.bat :composeApp:packageMsi
```

## Important

The server currently listens on port `8080`; the previous native defaults pointing at port `3000` were corrected. Replace `YOUR-CHIKKI-DOMAIN` with the actual deployed server URL before distributing the Android APK or PC installer.

The PC control companion remains separately allowlisted: it can open HTTP(S) URLs and lock the screen, but it does not execute arbitrary shell commands or access private files.
