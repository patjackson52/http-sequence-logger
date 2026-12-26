import React, { useMemo, useState } from 'react';
import Base64Value, { Base64Control } from './Base64Value.jsx';
import { formatJSON } from './export-http.mjs';
import { bodyIsPartial, inspectCapturedBody } from './request-base64.mjs';
import { useClipboard } from './use-clipboard.mjs';

/** @param {{text: string, label?: string, title?: string}} props */
export function Copy({ text, label = 'Copy', title }) {
  const { copy, copied, failed } = useClipboard(text);
  return (
    <button type="button" className="small" title={title} aria-live="polite" onClick={copy}>
      {failed ? 'Copy unavailable' : copied ? 'Copied' : label}
    </button>
  );
}

/** @param {{items: [string, unknown][], copy?: boolean}} props */
export function Fields({ items, copy = false }) {
  return (
    <dl>
      {items.map(([key, value]) => {
        const text =
          value == null
            ? 'Not recorded'
            : typeof value === 'object'
              ? JSON.stringify(value)
              : String(value);
        return (
          <React.Fragment key={key}>
            <dt>{key}</dt>
            <dd>
              {text}
              {copy && value != null && <Copy text={text} title={`Copy ${key}`} />}
            </dd>
          </React.Fragment>
        );
      })}
    </dl>
  );
}

function Headers({ title, headers, base64 = false }) {
  const count = headers?.entries.length;
  return (
    <section>
      <h3>
        {title}{' '}
        <span>
          {headers
            ? `${headers.availability} · ${count} ${count === 1 ? 'entry' : 'entries'}`
            : 'Not recorded'}
        </span>
      </h3>
      {headers && (
        <>
          {count > 0 && (
            <table aria-label={title}>
              <tbody>
                {headers.entries.map((h, i) => (
                  <tr key={i}>
                    <th>{h.name}</th>
                    <td className={h.redacted ? 'sensitive' : ''}>
                      {base64 ? <Base64Value value={h.value} header disabled={h.redacted} /> : h.value}
                      {h.redacted ? ' · redacted' : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="muted header-representation">
            {headers.reason && <span className="sensitive">{headers.reason} · </span>}
            {headers.representation} representation · order{' '}
            {headers.order_preserved ? 'preserved' : 'not preserved'}
          </p>
        </>
      )}
    </section>
  );
}

function BodyPreview({ body, base64 }) {
  const [expanded, setExpanded] = useState(false);
  const [pretty, setPretty] = useState(true);
  const [decodedValue, setDecodedValue] = useState(null);
  const { data: raw, encoding } = body.content;
  const match = useMemo(() => (base64 ? inspectCapturedBody(body) : null), [base64, body]);
  const formatted = useMemo(() => (encoding === 'utf-8' ? formatJSON(raw) : raw), [encoding, raw]);
  const decoded = !!match && decodedValue === raw;
  const text = decoded ? match.decoded : pretty ? formatted : raw;
  const clipped = text.length > 160;
  return (
    <>
      <div className="actions">
        {match && (
          <Base64Control
            count={match.count}
            active={decoded}
            onClick={() => setDecodedValue(decoded ? null : raw)}
          />
        )}
        {formatted !== raw && !decoded && (
          <button type="button" onClick={() => setPretty(!pretty)}>
            {pretty ? 'Raw' : 'Pretty'}
          </button>
        )}
        <Copy text={raw} title="Copy the original recorded content" />
        {clipped && (
          <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Collapse' : 'Expand'}
          </button>
        )}
      </div>
      {decoded && <p className="base64-preview-label">Decoded preview</p>}
      <pre>{expanded || !clipped ? text : text.slice(0, 160) + '…'}</pre>
    </>
  );
}

function Body({ title, body, base64 = false }) {
  const partial = bodyIsPartial(body);
  const labels = [
    body?.availability ?? 'Not recorded',
    body?.redacted && 'Redacted',
    body?.truncated && 'Truncated',
    partial && 'Partial',
  ];
  return (
    <section className="payload">
      <h3>
        {title} <span>{labels.filter(Boolean).join(' · ')}</span>
      </h3>
      {body && (
        <>
          {body.reason && <p className="notice">{body.reason}</p>}
          {body.redacted && (
            <p className="notice">Values were redacted before logging. Originals are not in this file.</p>
          )}
          {body.truncated && (
            <p className="notice">The capture is truncated. Missing bytes cannot be recovered here.</p>
          )}
          {partial && (
            <p className="notice">
              Only part of the transfer was observed. Stored bytes and transfer bytes describe different
              measurements.
            </p>
          )}
          {body.content?.data != null && <BodyPreview body={body} base64={base64} />}
          <details>
            <summary>
              Capture details · {body.stored_bytes} B stored{body.media_type && ` · ${body.media_type}`}
            </summary>
            <Fields
              items={[
                ['Observed bytes', body.observed_bytes ?? 'unknown'],
                ['Total bytes', body.total_bytes ?? 'unknown'],
                ['Representation', body.representation],
                ['Storage encoding', body.content?.encoding ?? 'no content'],
                ['Charset', body.charset],
                ['Content encoding', body.content_encoding],
              ]}
            />
          </details>
        </>
      )}
    </section>
  );
}

function UrlDetails({ request }) {
  let url;
  try {
    url = new URL(request?.url);
  } catch {
    /* An orphan observation may have no request. */
  }
  const query = url ? [...url.searchParams] : [];
  return (
    <>
      <section>
        <h3>
          URL {request?.url_redacted && <span className="sensitive">Redacted</span>}
          {request?.url && <Copy text={request.url} label="Copy URL" />}
        </h3>
        <pre className="request-url">
          {request ? `${request.method} ${request.url}` : 'Request start not recorded'}
        </pre>
        {url && (
          <details>
            <summary>URL details</summary>
            <Fields
              items={[
                ['Origin', url.origin],
                ['Host', url.hostname],
                ['Port', url.port || (url.protocol === 'https:' ? '443 (default)' : '80 (default)')],
                ['Path', url.pathname],
                ['URL redacted', request.url_redacted],
                ['Method source', request.method_source],
                ['Configured method', request.configured_method],
                ['Request target', request.request_target],
              ]}
            />
          </details>
        )}
      </section>
      {query.length > 0 && (
        <section>
          <h3>
            Query parameters <span>{query.length}</span>
          </h3>
          <table aria-label="Query parameters">
            <tbody>
              {query.map(([key, value], i) => (
                <tr key={i}>
                  <th>{key}</th>
                  <td>
                    <Base64Value value={value} disabled={request.url_redacted} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}

export function RequestDetails({ item }) {
  return (
    <>
      <UrlDetails request={item.request} />
      <Body title="Request body" body={item.requestBody} base64 />
      <Headers title="Request headers" headers={item.request?.headers} base64 />
    </>
  );
}

export function ResponseDetails({ item }) {
  const ended = item.end?.data;
  return (
    <>
      <section>
        <h3>Response</h3>
        <Fields
          items={[
            [
              'Status',
              item.status
                ? `HTTP ${item.status}${item.response?.status_text ? ' ' + item.response.status_text : ''}`
                : 'No status recorded',
            ],
            ['Terminal outcome', item.outcome],
            ['Application outcome', ended?.application_outcome],
            ['End reason', ended?.end_reason],
            ['Error', ended?.error === null ? 'None (error: null)' : ended?.error],
          ]}
        />
        <details>
          <summary>Response details</summary>
          <Fields
            items={[
              ['Headers observed', item.responseEvent?.timestamp],
              ['Effective URL', item.response?.url],
            ]}
          />
        </details>
      </section>
      <Body title="Response body" body={item.responseBody} />
      {item.rawEvents
        .filter((e) => e.event_type === 'http.response.headers')
        .map((e) => (
          <Headers
            key={e.event_id}
            title={`${e.data.phase} response headers · ${e.data.response.status_code}`}
            headers={e.data.response.headers}
          />
        ))}
      {item.trailers?.map((e, i) => (
        <Headers
          key={i}
          title={`Trailers · ${e.data?.direction || e.direction || ''}`}
          headers={e.data?.headers || e.headers}
        />
      ))}
    </>
  );
}
