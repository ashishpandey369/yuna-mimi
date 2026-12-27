# Yuna — `android_app` (Android Floating Companion)

Wraps `../web_view/` (and `../3d model/` bundled under `assets/`) inside a **Kotlin Android app + floating overlay service** (`SYSTEM_ALERT_WINDOW`) so Yuna can sit and be dragged above other apps.

## Files
- `AndroidManifest.xml` — Permissions for floating overlay (`SYSTEM_ALERT_WINDOW`), foreground service, and WebView loading.
- `MainActivity.kt` — Checks/requests overlay permission and starts/stops `FloatingYunaService`.
- `FloatingYunaService.kt` — Foreground service displaying Yuna in a draggable transparent `WebView`.

## Next Step to Build APK
Open this folder in **Android Studio**, create a Gradle wrapper module referencing these files, copy `web_view/` + `3d model/` into `app/src/main/assets/`, and build/run on your Android phone.
