# E-Care Mobile

## Browser-only Jitsi invitations

An Elderly user receives the responsible Doctor's invitation while E-Care is open.
**Tham gia** first accepts the invitation on the backend, then opens its HTTPS room in
a system-browser surface using Expo WebBrowser (Android Custom Tabs / iOS Safari).
Installing or launching the Jitsi Meet app is not part of this flow. If Jitsi offers
an app, select **Continue on the web**. Browser/device compatibility requires real-device
verification. Do not fall back to the native Jitsi app when browser joining fails.

Jitsi handles camera, microphone permissions and leaving the meeting. E-Care does not
capture media. Returning to E-Care leaves **Mở lại phòng Jitsi** available for the accepted
invitation during its metadata lifetime. A failed browser launch can be retried without
creating another invitation. Reopening checks authorization again. Backgrounding E-Care
pauses invitation polling and does not cancel an accepted room.

Set `EXPO_PUBLIC_API_URL` to the computer's reachable LAN address, such as
`http://192.168.1.10:8080`, before starting Metro. Do not use `localhost` on a real phone.
Use the same Wi-Fi and backend instance as the Doctor. A local `.env.local` override
takes priority over `.env`; remove stale localhost/old-IP API overrides when testing over LAN. Both devices need Internet access
to Jitsi. No Cloudflare tunnel, public callback, Stringee credentials or Jitsi SDK is used.
The Doctor starts the room first and completes the public host's moderator login.

`EXPO_PUBLIC_JITSI_BASE_URL` defaults to `https://meet.jit.si` and must match backend
`ECARE_JITSI_BASE_URL`. Use an HTTPS origin without credentials, path or trailing slash.
Only room URLs at that trusted origin can be launched. No application secrets belong in
`EXPO_PUBLIC_*` variables. `meet.jit.si` is for prototype integration; see the Web README
for the API contract, public-room limitations and production hosting boundary.

Pending invitations expire after 60 seconds; accepted metadata is available for two hours.
Metadata expiry does not shut down the external room. The app cannot determine whether
someone connected or left Jitsi. End a meeting inside the browser. Invitation delivery
requires E-Care to be visible; no push/background receiving or call recording is included.

The project uses Expo 58 and React Native 0.88.1. Install compatible modules with
`npx expo install`, not a forced dependency upgrade. Expo WebBrowser supports Expo Go;
an existing development binary needs rebuilding if the native module is missing.
Generated Android/iOS directories remain ignored; native configuration stays in `app.json`.

```bash
npm install
npx expo start --dev-client --lan --clear
npm test
npx tsc --noEmit
npm run lint
```

Real-device acceptance must cover browser-only joining with Jitsi Meet absent, app-link
interception when it is already installed, real two-way media, denied permissions, launch
retry, returning to E-Care and leaving in the browser. No iOS acceptance is implied by
unit tests or a successful TypeScript check.

## Local-device development verification

The tested Samsung SM-A115F runs Android 12 with an `armeabi-v7a` runtime, despite its
64-bit-capable CPU. Build for the device-reported ABI rather than guessing from the
model name. Expo-generated native directories remain ignored.

LAN development requires the phone to reach both backend TCP 8080 and Metro TCP 8081.
Restrict firewall exceptions to the actual phone and computer LAN IPs. The current
workstation uses a transient user service `ecare-mobile-metro.service` to keep Metro
alive; it is not enabled at login. Use `systemctl --user stop ecare-mobile-metro.service`
before starting another Metro on 8081. A Wi-Fi/IP change requires updating the public
API address and restarting Metro in LAN mode. No public callback tunnel is involved.

## Verified Expo Go flow

Expo Go 58.0.5 was tested on Samsung SM-A115F / Android 12 on 2026-12-14,
with the current Expo 58 project. Patient login, receiving a real Doctor invitation,
**Tham gia**, and opening Jitsi in Chrome Custom Tabs all worked. The owner confirmed
picture and sound on Web. The Jitsi app was absent; no custom E-Care APK was built or
installed for this Expo Go test. Leaving the room released all live browser media tracks.

For Expo Go, launch Metro from this directory with:

```bash
npx expo start --go --lan --clear
```

Stop an existing Metro on 8081 first (the workstation's transient service is currently
configured for Expo Go). Use `--dev-client` instead when testing the separately installed
E-Care development APK. Expo Go and that APK keep separate login sessions. Keep the
backend reachable over LAN and keep E-Care visible while waiting for an invitation.
This result covers the current dependencies and tested Android device; it does not
prove iOS or future unbundled native dependencies are compatible with Expo Go.
