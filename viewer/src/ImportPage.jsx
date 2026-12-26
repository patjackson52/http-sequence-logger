import React from 'react';
import { sampleOptions } from './samples.mjs';

function SessionSummary({ session }) {
  const s = session.summary;
  const incomplete = s.unfinished_requests + s.unknown_outcomes;
  return (
    <span>
      {s.requests} requests
      {!!s.failed_requests && <b className="error"> · {s.failed_requests} failed</b>}
      {!!incomplete && <span className="warning"> · {incomplete} incomplete</span>}
      {!!s.handler_calls && ` · ${s.handler_calls} handler calls`}
      {!!s.unfinished_handler_calls && ` · ${s.unfinished_handler_calls} unfinished handlers`}
      {!!s.unknown_handler_outcomes && ` · ${s.unknown_handler_outcomes} unknown handler outcomes`}
      {session.incomplete && ' · recording incomplete'}
    </span>
  );
}

function ImportResult({ capture, onOpen }) {
  return (
    <section className="import-result">
      <h2>Sessions ({capture.sessions.length})</h2>
      <details className="import-details" open={capture.diagnostics.length > 0}>
        <summary>
          {capture.events.length} events · {capture.files.length} files · {capture.diagnostics.length}{' '}
          diagnostics
        </summary>
        {capture.files.map((f) => (
          <p key={f.id}>
            <strong>{f.name}</strong> · {(f.bytes / 1024).toFixed(1)} KiB · {f.lines} lines · {f.events}{' '}
            accepted events
          </p>
        ))}
        {capture.diagnostics.length === 0 ? (
          <p className="success-text">✓ No validation issues</p>
        ) : (
          <>
            <p className="muted">
              Invalid JSON and schema lines are skipped. You can inspect conflicting records. A missing end
              marks an incomplete observation.
            </p>
            <ol className="diagnostics">
              {capture.diagnostics.map((d, i) => (
                <li key={i}>
                  <b className={d.severity}>{d.severity}</b> {d.fileName}
                  {d.line && ` · line ${d.line}`} {d.message}
                </li>
              ))}
            </ol>
          </>
        )}
      </details>
      {capture.sessions.map((s) => (
        <div key={s.id} className="import-session">
          <div>
            <h3>{s.name}</h3>
            <SessionSummary session={s} />
            <details>
              <summary>Recording details</summary>
              <p className="mono">
                {s.namespace} / {s.sessionId}
              </p>
              {s.recordings.map((r, i) => (
                <p className="muted" key={r.id}>
                  Recording {i + 1} · schema {r.schemaVersion} ·{' '}
                  {r.producer?.platform ?? 'platform not recorded'} ·{' '}
                  {r.start?.data.id_source ?? 'ID source not recorded'}
                </p>
              ))}
            </details>
          </div>
          <button onClick={() => onOpen(s.id)}>Open</button>
        </div>
      ))}
    </section>
  );
}

export default function ImportPage({
  inert,
  capture,
  session,
  liveControls,
  explorer,
  busy,
  error,
  sample,
  setSample,
  openSample,
  onChoose,
  readFiles,
  onBack,
  onOpen,
}) {
  return (
    <main className="import-page" inert={inert}>
      <header>
        <strong className="wordmark">↔ Network Log Lab</strong>
        {session && <button onClick={onBack}>Back to workspace →</button>}
      </header>
      {liveControls}
      <div className="import-body">
        {explorer}
        <div className="import-content">
          {busy && <p role="status">Validating and reconstructing capture…</p>}
          {error && (
            <p role="alert" className="notice error">
              {error}
            </p>
          )}
          {capture && <ImportResult capture={capture} onOpen={onOpen} />}
          <section className="import-intro">
            <h1>Open a capture</h1>
            <p>
              Trace HTTP requests and calls between your app and SDK. Files stay in this browser. The viewer
              never contacts URLs in your log.
            </p>
          </section>
          <div
            className="drop-zone"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              readFiles(e.dataTransfer.files);
            }}
          >
            <button className="primary" disabled={busy} onClick={onChoose}>
              Choose files…
            </button>
            <h2>or drop NDJSON files here</h2>
            <p className="muted">
              One JSON event per line · 16 MiB per file · 64 MiB combined · 100,000 events
            </p>
          </div>
          <section className="sample-card">
            <h2>Try a sample</h2>
            <select aria-label="Sample scenario" value={sample} onChange={(e) => setSample(e.target.value)}>
              {sampleOptions.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <button disabled={busy} onClick={() => openSample()}>
              Open sample
            </button>
            <button disabled={busy} onClick={() => openSample(true)}>
              Open malformed sample
            </button>
          </section>
          <footer>Refreshing the page clears imported data.</footer>
        </div>
      </div>
    </main>
  );
}
