import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { requestSources, exportHTTP } from './export-http.mjs';
import { useClipboard } from './use-clipboard.mjs';

/** @param {number} count */
function requestCount(count) {
  return `${count} ${count === 1 ? 'request' : 'requests'}`;
}

/** @param {{text: string, filename: string}} result @param {'http'|'rest'} extension */
function downloadTranscript(result, extension) {
  const blob = new Blob([result.text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = result.filename.replace(/\.http$/, `.${extension}`);
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function RequestSource({ groups, selected, onChange }) {
  if (!groups.length) return null;
  if (groups.length === 1) {
    return (
      <p className="http-request-source">
        <strong>Request source</strong>
        <span>{groups[0].label}</span>
      </p>
    );
  }
  return (
    <label className="http-request-source">
      Request source
      <select
        aria-label="Request source"
        value={selected?.id ?? ''}
        onChange={(event) => onChange(event.target.value || null)}
      >
        <option value="">All sources</option>
        {groups.map((group) => (
          <option key={group.id} value={group.id}>
            {group.label} · {requestCount(group.requestCount)}
            {group.observationCount > group.requestCount &&
              ` · ${group.observationCount - group.requestCount} response-only`}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * Selection belongs to the host so a round trip through another view retains it.
 * @param {{session: Parameters<typeof requestSources>[0],
 *          sources?: {source_id:string, [key:string]: unknown}[],
 *          recordingSources?: Record<string, string>,
 *          selectedSourceId?: string|null,
 *          onSelectedSourceChange?: (id: string|null) => void,
 *          onSourceChange?: () => void}} props
 */
export default function HttpRequests({
  session,
  sources,
  recordingSources,
  selectedSourceId,
  onSelectedSourceChange,
  onSourceChange,
}) {
  const scopeId = useId();
  const [downloadError, setDownloadError] = useState('');
  const textRef = useRef(null);
  const options = useMemo(() => ({ sources, recordingSources }), [sources, recordingSources]);
  const groups = useMemo(() => requestSources(session, options), [session, options]);
  const selected = groups.find((group) => group.id === selectedSourceId);
  const sourceId = selected?.id ?? null;
  const result = useMemo(() => exportHTTP(session, sourceId, options), [session, sourceId, options]);
  const { copy, copied, failed } = useClipboard(result.text, JSON.stringify([session.id, sourceId]));
  const disabled = !result.observationCount;

  useEffect(() => {
    if ((selectedSourceId ?? null) !== sourceId) onSelectedSourceChange?.(sourceId);
  }, [sourceId, selectedSourceId, onSelectedSourceChange]);

  // A live append updates text within the same source without jumping to the top.
  useEffect(() => {
    setDownloadError('');
    textRef.current?.scrollTo(0, 0);
  }, [session.id, sourceId]);

  function changeSource(id) {
    onSelectedSourceChange?.(id);
    onSourceChange?.();
  }

  function download(extension) {
    setDownloadError('');
    try {
      downloadTranscript(result, extension);
    } catch {
      setDownloadError('Request download failed. Try again.');
    }
  }

  return (
    <section className="http-requests" aria-label="HTTP requests">
      <div className="http-request-controls">
        <RequestSource groups={groups} selected={selected} onChange={changeSource} />
        <div className="http-request-downloads">
          <button
            type="button"
            aria-label="Copy HTTP"
            aria-live="polite"
            title="Copy displayed HTTP to clipboard"
            disabled={disabled}
            onClick={copy}
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button type="button" disabled={disabled} onClick={() => download('http')}>
            Download .http
          </button>
          <button type="button" disabled={disabled} onClick={() => download('rest')}>
            Download .rest
          </button>
        </div>
      </div>
      <p className="http-request-scope" id={scopeId} aria-live="polite">
        {requestCount(result.requestCount)}
        {result.observationCount > result.requestCount &&
          ` · ${result.observationCount - result.requestCount} response-only observations`}
        {' · Requests and responses'}
      </p>
      {failed && (
        <p role="alert" className="notice error">
          Copy unavailable. Select the HTTP text to copy manually.
        </p>
      )}
      {downloadError && (
        <p role="alert" className="notice error">
          {downloadError}
        </p>
      )}
      {disabled ? (
        <div className="empty">
          <h2>No HTTP requests captured</h2>
          <p>This source has no recorded HTTP request or response data.</p>
        </div>
      ) : (
        <pre
          ref={textRef}
          className="http-request-text"
          role="region"
          aria-label="HTTP request file"
          aria-describedby={scopeId}
          tabIndex={0}
        >
          <code>{result.text}</code>
        </pre>
      )}
    </section>
  );
}
