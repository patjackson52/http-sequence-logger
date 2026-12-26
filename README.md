# HTTP sequence logger

Current **1.3** capture format and **version 2** source-aware transfer for mobile, browser and server development SDKs. Includes Kotlin Android and browser recorders with auth samples, a Swift transfer package and manually instrumented iOS demo, a local desktop collector, and an interactive web sequence viewer.

Repository: [patjackson52/http-sequence-logger](https://github.com/patjackson52/http-sequence-logger) · [Wiki quick start](https://github.com/patjackson52/http-sequence-logger/wiki) · [Screenshots](docs/screenshots/README.md) · [MIT license](LICENSE).

Shipyard project **P-11** manages this repository. The Android sample's separate
`dev.networklog.sample.dev` install slot publishes through Shipyard Deploy;
see [onboarding, build and publication commands](docs/integration/SHIPYARD.md).

Compare sessions through the viewer's **Compare with…** workflow or the [standalone sequence diff module and CLI](sequence-diff/README.md). Both use the same engine. The [viewer guide](viewer/README.md#compare-two-sessions) covers all three production layouts, paired inspection, explicit matching, frozen collector snapshots and reproducible exports.

## Explore the viewer

Run `npm ci` and `npm run viewer` with Node 24.13.x. Import [retry.ndjson](examples/retry.ndjson), open the session and select the first request. **Response** shows why it failed. The second request completes successfully.

[![HTTP 503 followed by a successful retry, with the first response selected](docs/screenshots/desktop-retry.png)](docs/screenshots/desktop-retry.png)

Use **List** to follow event order or **HTTP requests** for the source transcript. On a phone, pan across the [sequence](docs/screenshots/phone-sequence.png) and tap an exchange to open its [inspector](docs/screenshots/phone-inspector.png). Import [success.ndjson](examples/success.ndjson) as well to [compare the two sessions](docs/screenshots/desktop-comparison.png).

[All screenshots and examples](docs/screenshots/README.md) · [Viewer controls](viewer/README.md) · [Embed the viewer](viewer/README.md#embedding-a-recorded-capture)

## For agents

Start with [AGENTS.md](AGENTS.md) for the task guides, API boundaries and checks.
For an existing client app, use the [integration prompt](docs/integration/AGENT-PROMPT.md)
and [API reference](docs/integration/REFERENCE.md). For server logs, see [server integration](docs/integration/SERVER.md) and [adapters](docs/integration/ADAPTERS.md).

## Stream logs into the viewer

For the Android sample, install Node **24.13.x**, JDK **17**, Android SDK Platform **35** and platform-tools. Connect a phone with USB debugging authorized, or start an API 26+ emulator. In a new checkout:

```sh
git clone https://github.com/patjackson52/http-sequence-logger.git
cd http-sequence-logger
npm ci
npm run android:live
```

If you already have a checkout, run the last two commands from its root. This builds the viewer and debug app, installs/runs the sample on the selected device, and opens **[the live viewer](http://127.0.0.1:4319/)**. If more than one device is attached, use `npm run android:live -- --device SERIAL`. Leave the collector terminal running.

To start collection without choosing an app or device:

```sh
npm start
```

The collector discovers participating apps on all authorized Android devices and booted iOS simulators. Apps publish a private descriptor through their debug bootstrap. Optional device/package/bundle filters narrow discovery; missing tools/permissions appear as adapter diagnostics. Physical iOS uses explicitly paired HTTPS, with optional Bonjour candidate discovery. Browser debug pages register through a same-origin Node relay and deliver continuously while active. Frontends can start before the collector.

| Workflow | Command from the logger checkout |
| --- | --- |
| Discover participating devices/apps and open viewer | `npm start` |
| Build/install/run Android sample | `npm run android:live -- --device SERIAL` |
| Filter to an instrumented Android app | `npm run collector -- --android YOUR_APPLICATION_ID --open` |
| Disable Android or simulator discovery | `npm start -- --no-android --no-ios` |
| Inspect status or diagnose setup | `npm run collector -- status` or `npm run collector -- doctor` |
| Show collector/sample options | `npm run collector -- --help` or `npm run android:live -- --help` |
| File import without collector | `npm run viewer` at port `4173` |

Open **http://127.0.0.1:4319/** normally after refresh. Devices and environments → Apps → Sessions groups sources without changing logical session identities. **Follow newest session** follows arrivals until you inspect/filter. **Pause live** and file import pause viewer updates while collection continues.

The collector retains captures in `artifacts/collector-v2/capture.sqlite`; **Save capture** downloads NDJSON and **Download SVG** saves the current diagram. The **HTTP requests** view selects an App + SDK or backend source and downloads its session requests as `.http` or `.rest`. Native originals stay in private canonical journals; browser originals stay in IndexedDB. Earlier state/captures are left untouched, with no migration or compatibility requirement. Keep pairing, manifest, credentials and TLS files private. [Collector defaults and diagnostics](collector/README.md) · [Locations and retrieval](docs/integration/TRANSPORT.md#where-every-file-lives) · [Troubleshooting](docs/integration/TRANSPORT.md#troubleshooting-by-symptom) · [Viewer controls](viewer/README.md).

## Related server sources

Server contexts emit structured JSON through existing application logging. Configure bounded local journal or authenticated Cloudflare retained-log collection separately from canonical/mapping/custom parsing. Select a client session and use **Refresh related logs** to query matching trace IDs, track status and cancel. The viewer connects remote spans across independent recordings and preserves original provenance. [Server setup](docs/integration/SERVER.md) · [Adapters](docs/integration/ADAPTERS.md) · [Reusable integration skill](skills/http-sequence-logger/SKILL.md).

## Run the browser sample

```sh
npm ci
npm run web:sample
```

Open `http://127.0.0.1:4180`. The simulated auth flow uses two local servers, a small SDK, Fetch, and an SDK-awaited app handler making an XHR request. It includes expected token expiry and refresh; no account is needed. A separate action exercises two public APIs. Export NDJSON from the development panel, or start the collector for automatic foreground delivery through its same-origin relay.

The [browser SDK](web-sdk/README.md) includes manual customer-client recording, bounded memory/IndexedDB storage, redaction and a small production no-op entry. [Existing frontend integration](docs/integration/WEB.md) explains source installation, build aliases, log locations and delivery. Run `npm run check:web-types` and `npm run check:web-release` for typed consumer and shipping isolation checks. [Historical browser captures](samples/web/README.md).

## Run the Android sample

See [Android setup and integration](android/README.md). The MIT-licensed sample makes real HTTPS requests to three free public services, records both SDK-owned and manually instrumented app requests, and exports local NDJSON. No service registration is required.

- [Historical schema-1.2 native captures](samples/realtime/README.md): Android emulator and iOS simulator delivery evidence.
- Historical Android schema-1.1 captures: [success](samples/live/successful-sign-in.ndjson), [recovery](samples/live/recovered-sign-in.ndjson), [both sessions](samples/live/multi-session.ndjson). These preserve previous evidence and are unsupported by the current importer/collector.
- [End-to-end verification](E2E.md).
- [Historical native captures delivered through the collector](samples/transfer/README.md): Android recovery and iOS HTTP/TLS/offline recovery.
- [SDK → app handler → SDK tracing](HANDLER-TRACING.md): local calls, nested HTTP, explicit return/throw/cancel, and incomplete observation.

## API and capture format

- [Contract](CONTRACT.md): event semantics, identity, timing, capture fidelity, and importer behavior.
- [Standalone JSON Schema](schema/event.schema.json): JSON Schema 2020-12 for one event/NDJSON line.
- [Adapter contract](ADAPTERS.md): native wrappers and the client-independent recording API.
- [Customer manual logging](MANUAL-LOGGING.md): required public API, defaults, and Kotlin/Swift integration sketches.
- [Debug-only Kotlin integration](android/RELEASE.md): small production API, manual logging, R8/ProGuard rules, and binary audits.
- [Example manifest](examples/manifest.json): scenarios, descriptions, and expected summaries.
- [Multi-session capture](examples/multi-session.ndjson): 14 requests, six origins, two sessions, three recording periods.

## Validate locally

Use Node.js 24.13.x from this directory:

```sh
npm ci
npm run validate
npm test
node validate.mjs /absolute/path/to/capture.ndjson
node validate.mjs --help
```

Validation performs JSON Schema checks and additional relationship, timing, body-byte, retry, and outcome checks. Exit code `0` means no detected contradictions; warnings can still identify missing data. Exit code `1` means invalid input; `2` means the CLI was called without a filename.

`interrupted.ndjson` and `handler-interrupted.ndjson` deliberately produce warnings for missing lifecycle ends. The importer preserves those records rather than inventing completion.

## Reference scenarios

| File | Expected behavior |
| --- | --- |
| [success](examples/success.ndjson) | App → SDK → API, HTTP 200; duplicate query parameters and headers retained |
| [direct-integrator](examples/direct-integrator.ndjson) | Generated session ID; request executes in integrator code through a custom adapter |
| [http-error](examples/http-error.ndjson) | HTTP 400 with an inspectable JSON error body |
| [timeout](examples/timeout.ndjson) | No response; null status and unavailable body |
| [retry](examples/retry.ndjson) | HTTP 503, backoff, then HTTP 200 under one successful method operation |
| [concurrent](examples/concurrent.ndjson) | Overlapping iOS requests finish in reverse order; native metrics arrive later |
| [cancelled](examples/cancelled.ndjson) | Cancellation remains distinct from HTTP and transport errors |
| [interrupted](examples/interrupted.ndjson) | Unfinished request and method blocks survive an interrupted recording |
| [redacted-truncated](examples/redacted-truncated.ndjson) | Both capture conditions are visible; partial JSON is retained as text |
| [redirect](examples/redirect.ndjson) | New origin/attempt; redirect response body is unavailable |
| [multi-session](examples/multi-session.ndjson) | Interleaved sessions and a reused external session ID; 12 requests in the resumed session |
| [manual-minimal](examples/manual-minimal.ndjson) | Customer request without method spans or complete metadata |
| [manual-observation-stopped](examples/manual-observation-stopped.ndjson) | Known HTTP status, explicitly unknown transfer outcome |
| [stream-read-timeout](examples/stream-read-timeout.ndjson) | Calling method returns at headers; later body timeout remains a failure |
| [ios-partial-metrics](examples/ios-partial-metrics.ndjson) | Failed TLS phase retains start and null end |
| [ios-logical-transactions](examples/ios-logical-transactions.ndjson) | Multiple native transaction snapshots under one logical task |
| [handler-http](examples/handler-http.ndjson) | SDK → app handler → HTTP → app return → SDK resumes |
| [handler-no-http](examples/handler-no-http.ndjson) | Handler call and return without any HTTP |
| [handler-throw](examples/handler-throw.ndjson) | Handler exception caught by a successful SDK caller |
| [handler-cancelled](examples/handler-cancelled.ndjson) | Cancellation exit stays distinct from normal return |
| [handler-stopped](examples/handler-stopped.ndjson) | Observation stops without claiming method exit |
| [handler-interrupted](examples/handler-interrupted.ndjson) | Missing handler end remains unfinished |

All examples are synthetic. Hosts use reserved `.example` names. Readable event/recording IDs make review easier; real producers should generate collision-resistant IDs. The generated session example uses a UUID.

## Maintain the contract

`scripts/build-schema.mjs` is the authoring source for the standalone JSON Schema. `scripts/build-examples.mjs` generates deterministic NDJSON and the manifest. Consumers can use the generated schema directly without either script or Node.js.

```sh
npm run generate
npm test
```

The tests check generated-file reproducibility, all reference examples, import recovery, and rejection of contradictory records. Modify the authoring sources and regenerate; do not edit generated files independently.

Schema `1.3` supports synchronous and explicitly awaited handlers. The viewer and collector accept only this schema. Keep historical recordings in their original format. SDKs are source-integrated development prototypes, not published production releases. Dependencies and lockfile are scoped to this repository, independent of the surrounding application.
