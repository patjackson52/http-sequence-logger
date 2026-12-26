# Viewer screenshots

These Chrome screenshots use synthetic schema 1.3 examples. Open the linked files in the [viewer](../../viewer/README.md) to explore the same sessions.

| Desktop · 1440 × 1000 | What to look for |
| --- | --- |
| [Session navigator](desktop-multi-server.png) | Open [multi-session](../../examples/multi-session.ndjson) and select **multi-android**. Each of the six origins has its own lane. |
| [Local handler](desktop-handler.png) | In [handler-http](../../examples/handler-http.ndjson), select **loadTask**. The SDK calls an app handler that makes a nested request. |
| [Retry](desktop-retry.png) | Select the first request in [retry](../../examples/retry.ndjson). **Response** shows HTTP 503. The second request succeeds. |
| [Body timeout](desktop-body-timeout.png) | In [stream-read-timeout](../../examples/stream-read-timeout.ndjson), the headers arrived with HTTP 200 before the body timed out. |
| [Aligned sequences](desktop-comparison.png) | Import [retry](../../examples/retry.ndjson) and [success](../../examples/success.ndjson). Open **retry**, then choose **Compare with…** and **success**. Only the primary session retried. |

## Phone · 390 × 844

Open [viewer-three-origin](../../examples/viewer-three-origin.ndjson). Pan across the diagram to see the other origins. Select `POST /sdk/0` and open **Response**. **Back** returns to the sequence.

[<img alt="Phone sequence with HTTP exchanges and a local call" src="phone-sequence.png" width="280">](phone-sequence.png)
[<img alt="Response inspector for the selected request" src="phone-inspector.png" width="280">](phone-inspector.png)

## Refresh

From the repository root with Node 24.13.x and Chrome installed, run

```sh
npm ci
node scripts/capture-readme-screenshots.mjs
```

The script builds the viewer and opens the examples on a loopback server in an isolated browser profile. Set `WEB_TEST_CHANNEL` to use another installed Playwright Chromium channel. Inspect every image for readability and sensitive data before committing.
