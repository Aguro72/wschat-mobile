# WSChat Mobile — Real-Time Android Chat Client

A cross-platform mobile messaging client built with **React Native** and **Expo SDK 58**, packaged as a standalone Android APK (`com.cicadian.wschatmobile`) via **EAS Build** with **Over-The-Air (OTA) auto-updates** enabled via **Expo Updates**.

Connects directly to the live **[WSChat Django Channels Backend](https://wschat-ik5p.onrender.com)** over secure WebSockets (`wss://`).

---

## Download & Try It on Android

- **Direct Android APK Download (GitHub Release):** [Download wschat-mobile-v1.0.0.apk](https://github.com/Aguro72/wschat-mobile/releases/latest/download/wschat-mobile-v1.0.0.apk)
- **All Mobile Releases:** [View on GitHub Releases](https://github.com/Aguro72/wschat-mobile/releases)
- **Live Web Companion:** [https://wschat-ik5p.onrender.com](https://wschat-ik5p.onrender.com)

> *Install Note: Android may prompt "Install unknown apps" since this APK is distributed directly outside the Play Store—tap Allow to install.*

---

## Instant Demo Login (No Sign-Up Required)**[Watch Demo Video][(https://youtu.be/wASxdzWXujg?si=W6V7xFwtj7pRp05R)](https://youtu.be/r09qhRG2lvI)**

Use either pre-populated test account to explore real-time messaging across the Android APK and web app:

| Role | Username | Password |
| :--- | :--- | :--- |
| **Reviewer Account 1** | `demo` | `demo1234` |
| **Reviewer Account 2** *(for testing live 1-to-1 DMs)* | `demo2` | `dem12345` |

> *Note: Hosted on Render's free tier—if the server has been idle for 15+ minutes, the initial login may take ~30–50 seconds while the container wakes up.*

---

## Screenshots

| Login & Sign Up | Lobby, DMs & Unread Badges | Live WebSocket Chat |
| :---: | :---: | :---: |
| ![Auth Screen](docs/screenshots/mobile-auth.jpg) | ![Lobby Screen](docs/screenshots/mobile-lobby.jpg) | ![Chat Screen](docs/screenshots/mobile-chat.jpg) |

---

## Key Features

- **Real-Time WebSocket Messaging:** Instant message delivery, persistent chat history (last 50 messages), and live typing indicators.
- **1-to-1 Direct Messages & Live Unread Badges:** Browse registered users, start locked private DM conversations, and receive real-time unread message count badges.
- **Custom Group Rooms:** Join any group chat room by name with quick-access saved recent room chips.
- **Persistent Session & Auth Validation:**
  - Login and registration flows with password confirmation validation.
  - Persistent local session storage (`AsyncStorage`) so users stay signed in across app restarts.
- **Over-The-Air (OTA) Updates:** Configured with `expo-updates` (`EAS Update`) to deliver UI and JavaScript improvements directly to installed APKs without requiring manual reinstalls.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | React Native, Expo SDK 58 |
| **Real-Time Protocol** | Native WebSocket API (`wss://`) with HMAC Token Auth |
| **Local Storage** | `@react-native-async-storage/async-storage` |
| **Build & Distribution** | EAS Build (Android APK) & EAS Update (OTA Channels) |
| **Backend API** | Django 6 + Django Channels + Neon PostgreSQL (`wschat`) |

---

## Project Structure

```text
wschat-mobile/
├── App.js                  # Root navigation, session persistence, and room/lobby state
├── index.js                # Expo app entry point
├── app.json                # Expo app config, package identifier & OTA runtime version
├── eas.json                # EAS Build & Update channel profiles
├── package.json            # Project dependencies
├── docs/
│   └── screenshots/        # Mobile UI screenshots
└── src/
    ├── AuthScreen.js       # Login & Sign Up screen with password confirmation
    ├── ChatScreen.js       # Live WebSocket room/DM messaging UI & typing indicators
    └── config.js           # Backend API & WebSocket host configuration
```

---

## Local Development

1. **Clone the repository:**
   ```bash
   git clone https://github.com
   cd wschat-mobile
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Verify backend endpoint in `src/config.js`:**
   ```javascript
   export const API_BASE_URL = "https://wschat-ik5p.onrender.com";
   export const WS_BASE_URL = "wss://wschat-ik5p.onrender.com";
   ```

4. **Start the Expo development server:**
   ```bash
   npx expo start
   ```
   Scan the QR code with **Expo Go** on Android or run in an Android emulator.

---

## Building & Publishing Updates (EAS)

- **Build Standalone Android APK:**
  ```bash
  eas build -p android --profile preview
  ```

- **Publish Over-The-Air (OTA) JS/UI Update:**
  ```bash
  eas update --branch preview --message "Describe your update"
  ```

---

## Related Projects

- **[WSChat Backend (`wschat`)](https://github.com/Aguro72/wschat):** Django Channels + Daphne ASGI backend and Bootstrap 5 web client.

---

## Author

**Aguro72** — Full-Stack Web & Mobile Developer
