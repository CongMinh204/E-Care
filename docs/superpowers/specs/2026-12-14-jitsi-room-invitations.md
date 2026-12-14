# Jitsi Room Invitations Design

## Goal and approved scope

Replace the working-tree Stringee video flow with Jitsi room invitations. The owner selected opening Jitsi in the browser only; installing or launching the Jitsi Meet app is excluded. The doctor and patient use the same Wi-Fi; both also need Internet access to the hosted Jitsi service. The patient must have E-Care open to discover a new invitation.

This design supersedes the Stringee design for this feature. The owner authorized implementation after selecting browser-only use. Commits, deployment and provider-account changes remain outside that authorization. Preserve existing unrelated working-tree changes, SIM/QR calling, reviews, appointment reminders, and clinical workflows.

## User flow

1. The responsible doctor creates an invitation from the existing video action.
2. E-Care shows an explicit **Mở phòng Jitsi** button. Clicking it opens the room in a separate tab. The doctor starts the room first, including Jitsi login when required.
3. While E-Care is visible, the patient sees **Bác sĩ {name} mời bác tham gia gọi video.**, with large **Tham gia** and **Từ chối** buttons.
4. **Tham gia** asks E-Care's backend to accept the invitation, then opens the returned HTTPS link in a system-browser surface. On Mobile, use Expo WebBrowser rather than a generic link handler that could route an HTTPS app link to the Jitsi app. The browser handles camera, microphone, and room controls.
5. Each participant leaves using Jitsi's controls. E-Care displays invitation status only; it never claims that media connected or the other person left.

The public service can show a pre-join screen, ask for a display name or permissions, and offer the Jitsi app. Select **Continue on the web** when offered; never require installing or opening that app. Verify this route on the target phone before replacing Stringee. If the host/browser forces native-app use, report that as a blocker instead of silently falling back to the app. Do not promise one-tap connection. No background invitation delivery, push notifications, embedded video, Jitsi SDK, recording, or call-history database is included.

## Provider and network boundary

- Initial prototype host: `https://meet.jit.si`. Check the actual desktop/Android flow before removing Stringee. The first participant must authenticate or wait for a moderator. The doctor handles room creation/login.
- Jitsi explicitly describes `meet.jit.si` integration as testing rather than production use. A production application needs a separately selected JaaS or self-hosted deployment; this plan does not silently provision either.
- Backend configuration `ECARE_JITSI_BASE_URL`, default `https://meet.jit.si`, must be an HTTPS origin without credentials, query, fragment, or path. Reject invalid configuration without logging values that might contain credentials.
- E-Care's local backend is reachable by the phone using the computer's LAN IP. Never use `localhost` as the phone's API host. Web and Mobile must point to the same backend instance. Check bind address, firewall and Wi-Fi client isolation.
- No provider answer callback, public backend endpoint, Cloudflare tunnel, or inbound Internet connection to E-Care is required by this design. Keep existing `/api/v1` JWT authorization for every invitation endpoint.
- Room names use a fresh `ecare-` prefix plus 32 random UUID hexadecimal characters, independent of application invitation IDs. They contain no patient names, phone numbers, diagnoses, sequential IDs, or medical information.
- Room links are bearer access: E-Care authorization governs link disclosure, not who can enter Jitsi after receiving a forwarded link. Neither an application expiry nor revoking an E-Care account revokes an already disclosed public Jitsi link. Do not log links or tokens. This prototype does not enforce medical-room membership at the provider.

## Invitation lifecycle

Use a single-instance, synchronized in-memory registry, not SQL. Backend restarts clear invitation metadata. Keep at most 1,000 entries with scheduled pruning and fail closed when full.

- States: `PENDING`, `ACCEPTED`, `DECLINED`, `CANCELLED`, `EXPIRED`.
- A pending invitation expires 60 seconds after creation. Accept, decline and cancel serialize on the same registry operation, so only one conflicting transition wins.
- At most one `PENDING` invitation per doctor and per patient account. Accepted rooms do not reserve a busy state: E-Care cannot observe their actual lifetime. Do not describe this as one active call per person.
- Accepted metadata stays available for reopening until two hours after creation. This is a metadata deadline, not a provider room shutdown. Retain other terminal states until that deadline too, so the doctor can inspect the result; cleanup removes them afterwards.
- Only the responsible doctor creates the invitation. Both users must be active and the patient must have an Elderly account. Recheck accounts, patient identity and current responsibility whenever returning a room link and when accepting.
- Only the intended patient accepts or declines. The creating doctor cancels only `PENDING` invitations. Wrong participants receive `403`; expired or incompatible transitions receive `409`; an unknown invitation receives `404`. Repeated accept by the intended patient while already `ACCEPTED` returns the same room, allowing recovery from a failed external launch. Repeated matching decline/cancel is idempotent.
- An accepted invitation cannot be cancelled as if that would end the external meeting. Show **Đóng** for the E-Care dialog and **Mở lại phòng Jitsi** while its metadata remains available.
- Closing the doctor's dialog cancels an unaccepted invitation as a best effort. A browser crash or failed cancellation is bounded by the 60-second expiry. Returning to E-Care can reopen an accepted room; switching apps must not cancel it.
- Audit creation and invitation acceptance using `VIDEO_INVITATION_CREATE` and `VIDEO_INVITATION_ACCEPT`, without the room URL. These are invitation events, not proof of a connected call. If an audit write fails, return an error and do not disclose a new link or leave an apparently successful transition.

## REST contract

Continue using thin controllers, explicit `ApiResponse<T>` builders, English developer messages, null omission, and centralized exceptions.

`VideoInvitationResponse` contains `invitationId: string`, `patientId: number`, `doctorName: string`, `status: VideoInvitationStatus`, `invitationExpiresAt: ISO instant`, `roomExpiresAt: ISO instant`, and optional `roomUrl: string`.

| Endpoint | Success payload and disclosure |
| --- | --- |
| `POST /api/v1/doctor/patients/{patientId}/video-calls` | `201`, invitation including doctor room URL |
| `GET /api/v1/video-calls/incoming` | `200`, own pending invitation or null; never a room URL |
| `GET /api/v1/video-calls/{id}` | `200`, participant-only status; room URL for doctor, or for intended patient after acceptance, subject to fresh authorization |
| `POST /api/v1/video-calls/{id}/accept` | `200`, intended patient only, accepted invitation with room URL |
| `POST /api/v1/video-calls/{id}/decline` | `200`, intended patient only, declined invitation without room URL |
| `DELETE /api/v1/video-calls/{id}` | `200`, creator only, cancelled pending invitation without room URL |

For `GET` status, terminal `DECLINED`, `CANCELLED`, or `EXPIRED` responses never include the link. The doctor may retrieve `ACCEPTED` metadata while authorized; a patient may only retrieve a link in `ACCEPTED` state.

Mobile polls pending invitations every two seconds only while authenticated and foregrounded. Web polls its open invitation every two seconds while visible. Never overlap requests; abort or ignore late responses after logout, unmount, patient changes or visibility changes. Polling resumes with a fresh fetch on return. Show a plain Vietnamese connection error with a retry action; do not turn a failed request into "no invitation" or retry in a tight loop.

Do not request camera/microphone permissions inside E-Care for this flow. Browser launch failures must leave an accepted invitation recoverable, show **Không mở được phòng gọi. Bác hãy thử lại.**, and allow reopening. An `openBrowserAsync` result is a browser lifecycle result, not evidence that media connected or the meeting ended.

## Acceptance

- Two real devices on the same Wi-Fi receive the invitation and see/hear each other in Jitsi with the tunnel and callback proxy stopped.
- The doctor can start the room with the required login; a patient can join in the browser without installing or launching Jitsi Meet. Verify with the Jitsi app absent, and check that an installed Jitsi app does not intercept E-Care's browser launch. Record exact browser/platform versions and extra prompts rather than promising untested iOS behavior.
- Wrong doctors/accounts, expired invitations, accept-versus-cancel races and forwarded API IDs do not disclose links.
- Permission denial, blocked popups, missing connectivity and failed external launch produce recoverable, accurate behavior.
- Jitsi keeps working when E-Care goes into the background. Returning to E-Care does not create another invitation or cancel the accepted one.
- Neither E-Care user is told that closing its dialog disconnects the other participant. Jitsi leave controls release that client's media.
- Existing SIM/QR, review, reminder and patient navigation flows remain usable.

## Sources checked on 2026-12-14

- [Jitsi integration and production boundary](https://jitsi.org/api/)
- [Joining and first-participant authentication](https://jitsi.github.io/handbook/docs/user-guide/user-guide-join-jitsi-meeting/)
- [Mobile app and browser options](https://jitsi.github.io/handbook/docs/user-guide/user-guide-jitsi-meet-on-mobile/)
- [Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/)
- [Expo WebBrowser, SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/webbrowser/)

These documents establish supported approaches, not successful device acceptance for this checkout.

## Device acceptance record, 2026-12-14

The owner opened the Doctor room through Web. The signed-in Elderly phone entered the
room in Chrome Custom Tabs on Samsung SM-A115F / Android 12 / Chrome 158.0.8127.107.
Jitsi Meet was not installed. Native runtime API configuration and phone-to-backend
HTTP 200 were verified over LAN; no public provider callback tunnel was used.

Browser inspection found one remote participant, live playing local/remote video, and
a live playing remote audio track. The owner confirmed that Web received the phone's
picture and sound. Leaving with the Jitsi control left zero live media tracks; closing
the browser returned to E-Care, which retained its authorized reopening action.

iOS, installed-app interception and the complete hardware error matrix remain untested.
The desktop browser was operated by the owner; its version was not captured.

## Expo Go acceptance, 2026-12-14

Verified on the same Samsung using Expo Go 58.0.5 (`host.exp.exponent`), with Metro
in `--go --lan` mode. The patient logged in separately, received a new real invitation,
and opened Jitsi in Chrome through **Tham gia**. Browser inspection showed one remote
participant, playing local/remote videos and live remote audio. The owner confirmed
both picture and sound on Web. Leaving the meeting produced zero live media tracks.
No E-Care APK build, reinstall or application source change was needed for this test.
TypeScript and lint of the video files passed. The transient Metro service remains in
Expo Go mode; the custom development APK remains installed with its data preserved.
