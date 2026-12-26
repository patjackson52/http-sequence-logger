# Verify capture and playback

Use Node 24.13.x from the repository root. Install Chrome for the browser checks.

```sh
npm ci
npm run validate
npm test
npm run build:viewer
npm run check:viewer-shell
npm run check:comparison
```

## Inspect a recorded session

Run `npm run viewer` and open the URL it prints. Import [retry](examples/retry.ndjson) and [success](examples/success.ndjson).

1. Open **retry**. Select the first `POST /verify` and check **Response** for HTTP 503. The next request should show HTTP 200 and a successful terminal outcome.
2. Choose **Compare with…** and select **success**. In **Aligned sequences**, find the extra request in the primary session. Inspect the adjacent pair to compare the responses.
3. At a phone width, return to the single session. Open **List**, inspect the same request and use **Back**. Check that the search and filters remain accessible.

[Reference screenshots](docs/screenshots/README.md) show the expected states. The [CLI replay instructions](sequence-diff/README.md#replay-a-viewer-export) cover replaying a comparison with the same snapshots and matching profile.

## Verify a producer

| Target | Exercise | Verify before shipping |
| --- | --- | --- |
| Android | Follow [Android setup](android/README.md) and run `npm run android:live` with an authorized target. Exercise a sign-in and a retry. | Run the [release checks](android/RELEASE.md) and inspect the app's release dependencies. |
| Browser | Run `npm run check:web-browser` for the sample, storage recovery, transfer and playback. | Run `npm run check:web-release` and check the consuming app's production bundle. |
| iOS | Follow the [Swift transfer and sample guide](ios/README.md). Exercise a manually instrumented request and reconnect. | Verify the shipping target excludes debug capture and transfer. Check device permissions separately on hardware. |
| Server | Follow [server integration](docs/integration/SERVER.md). Trace a request from an approved client origin. | Confirm the recorded trace ID, distinct spans and expected parent links. |

For a real integration, save a capture from the tested app and run `node validate.mjs /path/to/capture.ndjson`. Check missing records and redaction, then compare the visible calls with the action performed. Interrupt delivery and reconnect to verify recovery. Keep logs, pairing material and run evidence private. Record the tested build, device and any unverified behavior in the release evidence.
