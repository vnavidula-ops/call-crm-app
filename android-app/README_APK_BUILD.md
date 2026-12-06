# Call CRM — Native Android Studio & APK Build Guide

## 1. Project Details
- **Application Name**: Call CRM
- **Package Name**: `com.callcrm.app`
- **Firebase Project**: `call-and-visit-crm`
- **Firestore Database ID**: `ai-studio-85af36df-3e21-4591-84a6-bd01f703251f`
- **Minimum SDK**: Android 8.0 (API 26)
- **Target / Compile SDK**: Android 15 (API 35)

## 2. Opening in Android Studio
1. Download `CallCRM-AndroidStudio-Project.zip` from the **Android APK** tab in Call CRM (or copy `/android-app`).
2. Extract the archive and open the `CallCRM-Android` folder in **Android Studio Ladybug (2024.2+)**.
3. Download your Android `google-services.json` from Firebase Console (`call-and-visit-crm` -> Project Settings -> Add Android App with package `com.callcrm.app`) and place it at:
   `app/google-services.json`
4. Click **Sync Project with Gradle Files**.

## 3. Firebase Authentication & Security Rules
- In Firebase Console -> Authentication -> Sign-in method, enable **Email/Password** (for the 4 staff logins) and **Google** if needed.
- Deploy `firebase/firestore.rules` (included in the ZIP) to your Firestore database `ai-studio-85af36df-3e21-4591-84a6-bd01f703251f` so Staff users are strictly isolated to their own records and Admin retains full oversight.

## 4. Call Capture & 3CX Permissions on Android Phones
- On first launch, grant **Phone**, **Call Logs**, **Camera**, and **Notifications** permissions.
- `CallStateReceiver` captures cellular call endings, inspects active SIM slot (`SIM 1` -> CMG, `SIM 2` -> JE) via `SubscriptionManager`, and opens the **Editable Call Preview** notification without auto-saving incomplete records.
- For **3CX VoIP calls**: Android restricts standard `CallLog` access for third-party VoIP apps. Enable **Notification Access** for *Call CRM 3CX Call Listener* in Android Settings **or** point your 3CX server CDR webhook to `/api/webhooks/3cx`.

## 5. Generating the Signed APK
### Option A: Android Studio GUI
1. Go to **Build > Generate Signed App Bundle / APK...**
2. Select **APK** and create or choose your `.jks` signing keystore.
3. Choose **release** build variant and click **Create**.
4. Output APK: `app/release/app-release.apk`.

### Option B: Gradle CLI
```bash
./gradlew assembleDebug
# or for release:
./gradlew assembleRelease
```
