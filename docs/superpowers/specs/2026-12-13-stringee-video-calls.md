# Stringee Video Calls Design

## Goal

Replace the Doctor patient-list video simulation with a real one-to-one video call to the patient's E-Care mobile app. Preserve QR-based SIM calling and the current clinical workflows.

## Current implementation

- `web/src/doctor/AgendaDialog.tsx` contains the simulated call, including a simulated patient phone. Its buttons only update React state.
- `mobile/src/elderly/DemoVideoCall.tsx` is a separate development simulation.
- Stringee dependencies, token endpoints and incoming-call handling were removed from the working tree. Earlier versions are reference material, not a patch to restore wholesale.
- Mobile uses Expo 58 and React Native 0.88.1. Compatibility with the selected native Stringee package needs a build and device test.

Paths in this document are relative to `05_Development`.

## Confirmed foreground scope

The owner confirmed that the patient only needs to receive calls while E-Care is open and visible. Push registration and background-call delivery are excluded from this release. The current video screens still simulate calls. This design describes the implementation to build.

- Only the current responsible Doctor can initiate a video call. The patient must have an active Elderly user account. A previous completed appointment is not required.
- Web uses its real camera and microphone. Mobile shows the verified doctor's name with large Vietnamese Answer and Decline controls.
- Accepting connects two real devices. Both users can mute, disable video and end the call. Mobile can switch cameras.
- Web keeps the existing main video area and small local preview. Remove the simulated phone and the doctor's ability to simulate patient actions from the real call screen.
- Show connecting, ringing, connected, rejected, busy, unanswered, ended and failed states. Start duration only after the SDK reports an answered call. Ring for at most 60 seconds.
- A caller may cancel while ringing. Closing the dialog, leaving the page or logging out ends the local session and releases resources. Ignore late callbacks from closed sessions.
- The patient app must be open and in the foreground. Backgrounding or locking Mobile ends the call and releases camera/microphone access. Reconnecting to receive new calls must not redial an ended call.
- Keep one local call per client. Decline a second incoming call while busy. Multiple signed-in patient devices compete for a single server-side claim.
- No call-result form, recording, SQL call-history table, automatic review completion, alert resolution or appointment updates.

## Backend and provider boundary

The backend issues short-lived Stringee tokens and keeps short-lived invitation metadata in a thread-safe registry. It chooses opaque provider identities and the recipient itself. Clients cannot select arbitrary recipient IDs. A single backend instance is the initial deployment assumption. Restarting it invalidates pending invitations. A shared registry is required before running multiple instances.

The Stringee project's own authenticated answer callback must check the invitation's exact caller/recipient pair, expiry and current account/assignment before routing app-to-app video. Receiver verification is also required before displaying the doctor's name or answering. Do not rely solely on hiding controls or provider token issuance for authorization. Do not use the permissive sample answer URL for release.

Use a random caller identity per invitation. Unclaimed invitation expiry is 60 seconds. A claimed session has a 90-second lease renewed by each connected client every 30 seconds, up to a proposed two-hour maximum measured from creation. If both clients disappear, expired lease state is removed and they can start another call. Both clients end the call at that deadline, using the server-provided session expiry. The registry holds at most 1,000 entries. Stringee access-token lifetime is 15 minutes. Renew the foreground receiver token before expiry or on the SDK renewal request. Caller renewal retains the same identity and checks the current assignment. Both identities are server-derived, with no phone number or sequential application user ID exposed to Stringee.

Only the intended Elderly account can claim an invitation, atomically and once. The routing callback's retries are idempotent for the same provider call ID. Binding a provider call ID is independent of the receiver claim so callback ordering cannot break a valid call. A different provider call ID cannot reuse the invitation. Cancellation and receiver claims must serialize on the invitation.

Authorization is rechecked at invitation creation, provider routing, receiver claim, token renewal and connected heartbeats. Reassignment or account locking is detected on the next heartbeat, within approximately 30 seconds when requests reach the server.

Application REST endpoints use `/api/v1`, typed `ApiResponse` envelopes, explicit controller builders and centralized errors. The provider callback uses Stringee's required SCCO protocol and provider authentication, with no application JWT. Exempt only its exact path from application login checks. Keep secrets in backend environment variables. Do not log tokens, SDP, media, callback credentials or full request bodies. Disable recording in routing instructions.

## Acceptance

A responsible doctor on Chrome/Edge and an Elderly user in a native foreground build can see and hear each other. Either can end the call, and device camera/microphone indicators turn off. Cancel, decline, offline recipient, denied permissions, expired invitations, replay, wrong recipients and changed responsibility produce accurate Vietnamese feedback without starting another call.

Foreground-only support is owner-approved. The single-instance registry, 60-second ringing timeout, 15-minute token lifetime, two-hour maximum session and heartbeat lease durations remain proposed engineering decisions for this implementation.

## References checked on 2026-12-13

- [Stringee Web video setup](https://developer.stringee.com/docs/getting-started/getting-started-stringee-web-sdk)
- [Stringee React Native setup and video views](https://developer.stringee.com/docs/getting-started/getting-started-stringee-react-native-sdk)
- [Stringee client authentication](https://developer.stringee.com/docs/client-authentication)
- [Expo SDK 58 reference](https://docs.expo.dev/versions/v58.0.0/)

These sources establish SDK capabilities. They do not prove compatibility with this project's complete native build.
