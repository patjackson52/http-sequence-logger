import React, { useId, useState } from 'react';
import { Copy, Fields, RequestDetails, ResponseDetails } from './HttpDetails.jsx';
import { actorLabel, chronologicalOrder, ownerLabel, duration, statusInfo } from './ui.mjs';

export function Badge({ item }) {
  const [kind, glyph, label] = statusInfo(item);
  return (
    <span className={`badge ${kind}`}>
      {glyph} {label}
    </span>
  );
}

function InspectorHeading({ item, isHttp, mainDuration, onClose, onPrior, hasPrior }) {
  const title = isHttp
    ? `${item.method ?? 'HTTP'} ${item.path?.split('?', 1)[0] ?? 'Request start not recorded'}`
    : `${item.method || item.name}${item.isHandler ? ' · handler' : ''}`;
  const origin = isHttp
    ? `${item.origin || 'Origin not recorded'} · ${ownerLabel(item.owner)}`
    : actorLabel(item.origin);
  return (
    <header className="inspector-head">
      <div className="inspector-title">
        <button type="button" onClick={onClose} aria-label="Close inspector" title="Close inspector">
          ← Back
        </button>
        <h2 title={title}>{title}</h2>
        {hasPrior && (
          <button type="button" onClick={onPrior} title="Return to the previous selection">
            ← prior
          </button>
        )}
      </div>
      <p className="muted" title={origin}>
        {origin}
      </p>
      <div className="status-row">
        <Badge item={item} />
        {isHttp && (
          <span className="mono">{item.status ? `HTTP ${item.status}` : 'No HTTP status recorded'}</span>
        )}
        {item.kind !== 'log' && (
          <span>
            {duration(mainDuration)}
            {!isHttp ? ' elapsed' : ''}
          </span>
        )}
      </div>
      {item.isHandler && (
        <p className="muted">
          handler · {item.invocation?.dispatch || 'dispatch not recorded'} · elapsed includes nested HTTP
          and waiting
        </p>
      )}
    </header>
  );
}

function OutcomeNotice({ item, parent, isHttp }) {
  const awaited = item.invocation?.dispatch === 'awaited';
  return (
    <>
      {isHttp &&
        item.status >= 200 &&
        item.status < 400 &&
        ['timeout', 'transport_error'].includes(item.outcome) && (
          <p className="notice">
            HTTP {item.status} headers were received, then the transfer failed. Header arrival is not
            completion.
          </p>
        )}
      {item.isHandler && item.completion === 'threw' && (
        <p className="notice">
          {awaited ? 'The awaited handler rejected for' : 'The exception unwound to'}{' '}
          {actorLabel(item.invocation?.caller)}.{' '}
          {parent
            ? `The caller's own outcome is ${parent.outcome}.`
            : 'Caller completion was not recorded.'}
        </p>
      )}
      {item.isHandler && (!item.end || item.completion === 'observation_stopped') && (
        <p className="notice">
          {awaited ? 'The handler settlement was not observed.' : 'The handler exit was not observed.'} No
          return or caller resumption is inferred.
        </p>
      )}
    </>
  );
}

function Invocation({ item, parent, onSelect }) {
  const awaited = item.invocation?.dispatch === 'awaited';
  return (
    <>
      <p>
        {awaited
          ? 'Awaited handler invocation. Promise settlement does not indicate that a business result was accepted. Other JavaScript can run while the caller awaits.'
          : 'Local method invocation. Method exit does not indicate that a business result was accepted.'}
      </p>
      <Fields
        items={[
          ['Callee', actorLabel(item.origin)],
          [
            'Caller',
            item.invocation ? actorLabel(item.invocation.caller) : 'Not recorded (generic method)',
          ],
          ['Caller instrumentation', parent ? 'Instrumented' : 'Not resolved · label only'],
          ['Kind', item.isHandler ? 'handler' : 'method'],
          ['Dispatch', item.invocation?.dispatch],
          ['Arguments', 'Not captured'],
          ['Return value', 'Not captured'],
          ['Business result', 'Not captured'],
        ]}
      />
      {parent && (
        <button type="button" onClick={() => onSelect(parent.id)}>
          Open caller · {parent.method || parent.name}
        </button>
      )}
    </>
  );
}

function Timing({ item, isHttp, parent, mainDuration }) {
  return (
    <>
      <section>
        <h3>Observed timing</h3>
        <Fields
          items={[
            ['Started', item.start?.timestamp ?? 'Not observed'],
            ['Start monotonic ns', item.start?.monotonic_ns],
            ['Start sequence', item.start?.sequence],
            ...(isHttp
              ? [
                  ['Response headers', item.responseEvent?.timestamp],
                  ['Time to headers', duration(item.timeToHeadersNs)],
                ]
              : []),
            ['Ended', item.end?.timestamp ?? 'Not observed'],
            ['End monotonic ns', item.end?.monotonic_ns],
            ['End sequence', item.end?.sequence],
            ['Duration', duration(mainDuration)],
            ['Recorded interval ns', item.end?.data.duration_ns],
            ['Recording', item.recordingId],
            ['Schema', item.start?.schema_version ?? item.rawEvents[0]?.schema_version],
          ]}
        />
        {item.isHandler && parent && (
          <p>
            {item.completion === 'observation_stopped'
              ? 'Waiting observed until capture stopped'
              : item.end
                ? item.invocation?.dispatch === 'awaited'
                  ? 'Caller awaited handler settlement; other JavaScript can run'
                  : 'Caller waited for the observed synchronous invocation'
                : 'Caller waiting exit was not observed'}
            .
          </p>
        )}
        <p className="notice">
          Order follows each recording's sequence. Durations use its monotonic clock. Wall clocks and
          monotonic origins are independent across recordings and devices.
        </p>
        {item.returnedEarly && (
          <p className="notice">
            {item.end
              ? 'The request completed after its parent method ended.'
              : 'The parent method ended while this request was still observed in flight.'}{' '}
            The causal parent is preserved; this is not a handler resumption.
          </p>
        )}
      </section>
      {item.metrics?.map((m, i) => (
        <section key={i}>
          <h3>Native metrics {i + 1}</h3>
          <pre>{JSON.stringify(m.data || m, null, 2)}</pre>
        </section>
      ))}
    </>
  );
}

function Attribution({ item, isHttp, parent, all, onSelect }) {
  const context = (item.start || item.rawEvents[0])?.context;
  const previous =
    item.attempt?.previous_span_id &&
    all.find(
      (x) =>
        x.recordingId === item.recordingId &&
        x.traceId === item.traceId &&
        x.spanId === item.attempt.previous_span_id,
    );
  return (
    <>
      <section>
        <h3>Attribution</h3>
        {isHttp && (
          <Fields
            items={[
              ['Initiator', actorLabel(item.initiator)],
              ['Executor', actorLabel(item.executor)],
              ['Adapter', item.start?.data.adapter],
              ['Callsite', item.start?.data.origin?.callsite],
              ['Attempt', item.attempt],
            ]}
          />
        )}
        <Fields
          copy
          items={[
            ['Trace ID', item.traceId],
            ['Span ID', context?.span_id],
            ['Parent span ID', context?.parent_span_id ?? '— (missing)'],
            ['Parent scope', context?.parent_scope],
            ['Service', item.serviceName],
            ['Span role', item.spanRole],
            ['Session namespace', (item.start || item.rawEvents[0])?.session_namespace],
            ['Session ID', (item.start || item.rawEvents[0])?.session_id],
            ['Source reference', item.provenance],
            ['Recording ID', item.recordingId],
            ['Start event ID', item.start?.event_id],
            ['End event ID', item.end?.event_id],
          ]}
        />
        {parent && (
          <button type="button" onClick={() => onSelect(parent.id)}>
            {parent.isHandler ? 'Inside invocation' : 'Parent method'} · {parent.method || parent.name} →
            open
          </button>
        )}
        {previous && (
          <button type="button" onClick={() => onSelect(previous.id)}>
            Open previous attempt
          </button>
        )}
        <p className="muted">
          Remote ancestry joins matching trace and parent span IDs. Each source retains its own recording,
          session and clock.
        </p>
      </section>
    </>
  );
}

function Outcome({ item }) {
  const ended = item.end?.data;
  return (
    <>
      <Fields
        items={[
          ['Completion', ended?.completion ?? '—'],
          ['Outcome', ended?.outcome ?? '—'],
          ['Error', ended?.error === null ? 'None (error: null)' : (ended?.error ?? '—')],
          ['Stop reason', item.end?.extensions?.['capture.observation_stop_reason'] ?? '—'],
        ]}
      />
      {ended?.error?.stage === 'unknown' && (
        <p className="notice">stage=unknown is a method error stage, not a network classification.</p>
      )}
    </>
  );
}

function Children({ item, session, all, onSelect, onToggleCollapse, collapsed }) {
  const children = all
    .filter((child) => child.parentId === item.id && child.parentResolved)
    .sort(chronologicalOrder(session));
  return (
    <>
      <p>{children.length} direct children, ordered by sequence within each recording.</p>
      {children.map((child) => (
        <button type="button" className="child-row" key={child.id} onClick={() => onSelect(child.id)}>
          <strong>{child.request ? `${child.method} ${child.path}` : `↦ ${child.name}`}</strong>
          <span>
            {child.origin && typeof child.origin === 'string' ? child.origin : ownerLabel(child.owner)}
          </span>
          <Badge item={child} />
          {session.recordings.length > 1 && <small>Recording {child.recordingId}</small>}
          {child.request && (
            <small>
              Initiator: {actorLabel(child.initiator)} · Executor: {actorLabel(child.executor)}
            </small>
          )}
          {child.returnedEarly && (
            <small>
              {child.end
                ? 'Completed after parent method ended'
                : 'Parent method ended before request completion was observed'}
            </small>
          )}
        </button>
      ))}
      {children.length > 0 && onToggleCollapse && (
        <button type="button" onClick={() => onToggleCollapse(item.id)}>
          {collapsed ? 'Expand' : 'Collapse'} child requests and calls
        </button>
      )}
    </>
  );
}

function RawEvents({ item }) {
  // Live captures can provide an event without its original NDJSON source.
  const lines = item.rawEvents.map(
    (event, index) => item.rawSources?.[index]?.text ?? JSON.stringify(event),
  );
  return (
    <>
      <p className="muted">Recorded values are displayed as inert text. The viewer adds no redaction.</p>
      <Copy text={lines.join('\n')} label="Copy recorded NDJSON" />
      {item.rawEvents.map((event, index) => {
        const source = item.rawSources?.[index];
        return (
          <section key={event.event_id}>
            <h3>{event.event_type}</h3>
            {source && (
              <p className="muted">
                {source.fileName} · line {source.line}
              </p>
            )}
            <pre>{lines[index]}</pre>
          </section>
        );
      })}
    </>
  );
}

/** @param {{tabs: string[], selected: string, panelId: string, onSelect: (tab: string) => void}} props */
function InspectorTabs({ tabs, selected, panelId, onSelect }) {
  function navigate(event, index) {
    const last = tabs.length - 1;
    let next;
    switch (event.key) {
      case 'ArrowLeft':
        next = index === 0 ? last : index - 1;
        break;
      case 'ArrowRight':
        next = index === last ? 0 : index + 1;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = last;
        break;
      default:
        return;
    }
    event.preventDefault();
    event.currentTarget.parentElement.children[next].focus();
    onSelect(tabs[next]);
  }
  return (
    <div role="tablist" aria-label="Inspector views" className="tabs">
      {tabs.map((tab, index) => (
        <button
          type="button"
          role="tab"
          key={tab}
          aria-selected={selected === tab}
          aria-controls={panelId}
          tabIndex={selected === tab ? 0 : -1}
          onKeyDown={(event) => navigate(event, index)}
          onClick={() => onSelect(tab)}
        >
          {tab}
        </button>
      ))}
    </div>
  );
}

/** @typedef {ReturnType<typeof import('./model.mjs').importFiles>['sessions'][number]} Session */

/**
 * The host controls navigation and tree state. Keep this component keyed by the
 * selected item ID to preserve the active tab when a live observation updates.
 * @param {{item: Session['exchanges'][number] | Session['operations'][number],
 *          session: Session, onSelect: (id: string) => void, onClose: () => void,
 *          onPrior?: () => void, hasPrior?: boolean,
 *          onToggleCollapse?: (id: string) => void, collapsed?: boolean}} props
 */
export default function Inspector({
  item,
  session,
  onSelect,
  onClose,
  onPrior,
  hasPrior,
  onToggleCollapse,
  collapsed,
}) {
  const isHttp = item.kind === 'http' || !!item.rawEvents?.some((e) => e.event_type.startsWith('http.'));
  const tabs =
    item.kind === 'log'
      ? ['Logs', 'Attribution', 'Raw events']
      : isHttp
        ? ['Request', 'Response', 'Timing', 'Attribution', 'Raw events']
        : ['Invocation', 'Timing', 'Attribution', 'Outcome', 'Children', 'Raw events'];
  if (item.kind !== 'log' && item.messages?.length) tabs.splice(tabs.length - 1, 0, 'Logs');
  const panelId = useId();
  const [selected, setTab] = useState(tabs[0]);
  const tab = tabs.includes(selected) ? selected : tabs[0];
  const all = [...session.operations, ...session.exchanges];
  const parent = item.parentResolved ? all.find((x) => x.id === item.parentId) : null;
  const mainDuration =
    item.isHandler && (!item.completion || item.completion === 'observation_stopped')
      ? null
      : item.durationNs;
  return (
    <div className="inspector" role="region" aria-label="Details inspector">
      <InspectorHeading
        item={item}
        isHttp={isHttp}
        mainDuration={mainDuration}
        onClose={onClose}
        onPrior={onPrior}
        hasPrior={hasPrior}
      />
      <OutcomeNotice item={item} isHttp={isHttp} parent={parent} />
      <InspectorTabs tabs={tabs} selected={tab} panelId={panelId} onSelect={setTab} />
      <div
        className="inspector-content"
        role="tabpanel"
        key={tab}
        id={panelId}
        aria-label={tab}
        tabIndex={0}
      >
        {tab === 'Request' && <RequestDetails item={item} />}
        {tab === 'Response' && <ResponseDetails item={item} />}
        {tab === 'Invocation' && <Invocation item={item} parent={parent} onSelect={onSelect} />}
        {tab === 'Timing' && (
          <Timing item={item} isHttp={isHttp} parent={parent} mainDuration={mainDuration} />
        )}
        {tab === 'Attribution' && (
          <Attribution item={item} isHttp={isHttp} parent={parent} all={all} onSelect={onSelect} />
        )}
        {tab === 'Outcome' && <Outcome item={item} />}
        {tab === 'Children' && (
          <Children
            item={item}
            all={all}
            session={session}
            onSelect={onSelect}
            onToggleCollapse={onToggleCollapse}
            collapsed={collapsed}
          />
        )}
        {tab === 'Logs' && (
          <>
            {item.messages.map((e) => (
              <section key={e.event_id}>
                <h3>
                  {e.data.level || 'log'} · {e.timestamp}
                </h3>
                <pre>{e.data.message}</pre>
              </section>
            ))}
          </>
        )}
        {tab === 'Raw events' && <RawEvents item={item} />}
      </div>
    </div>
  );
}
