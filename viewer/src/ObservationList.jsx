import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Badge } from './Inspector.jsx';
import { filterSessionItems } from './model.mjs';
import { chronologicalOrder, duration, ownerLabel } from './ui.mjs';

const PAGE_SIZE = 200;

// Keep each recording on its own clock, in file order. Context-only ancestors
// support drawing the diagram, but aren't matches for the list.
function chronologicalItems(session, projection, collapsed) {
  return [
    ...projection.exchanges,
    ...projection.operations.filter((item) => projection.directIds.has(item.id)),
  ]
    .filter((item) => !item.ancestorIds.some((id) => collapsed?.has(id)))
    .sort(chronologicalOrder(session));
}

/**
 * Chronological counterpart to Sequence. Selection and collapse are controlled
 * by the host. Pass a projection to share filtering with an existing toolbar.
 * @param {{session: Parameters<typeof filterSessionItems>[0],
 *          filters?: Parameters<typeof filterSessionItems>[1],
 *          projection?: ReturnType<typeof filterSessionItems>,
 *          collapsed?: ReadonlySet<string>, selectedId?: string | null,
 *          onSelect: (id: string) => void}} props
 */
export default function ObservationList({ session, filters, projection, collapsed, selectedId, onSelect }) {
  const items = useMemo(
    () => chronologicalItems(session, projection ?? filterSessionItems(session, filters), collapsed),
    [session, projection, filters, collapsed],
  );
  const [page, setPage] = useState(0);
  const list = useRef(null);
  const pages = Math.ceil(items.length / PAGE_SIZE);
  const current = Math.max(0, Math.min(page, pages - 1));
  useEffect(() => setPage(0), [session.id, filters]);
  useEffect(() => {
    list.current.scrollTop = 0;
  }, [current, session.id, filters]);

  return (
    <div className="chronological-list">
      <div ref={list} className="observation-rows">
        {items.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE).map((item) => {
          const http = item.kind === 'http';
          return (
            <button
              key={item.id}
              className={`list-row ${selectedId === item.id ? 'active' : ''}`}
              aria-current={selectedId === item.id || undefined}
              onClick={() => onSelect(item.id)}
            >
              <strong>
                {http
                  ? `${item.method} ${item.path}`
                  : `↦ ${item.method || item.name}${item.isHandler ? ' · handler' : ''}`}
              </strong>
              <span className="list-source">
                {http ? item.origin : item.component} · {ownerLabel(item.owner)}
              </span>
              <Badge item={item} />
              <span className="list-duration">
                {item.status ? `HTTP ${item.status} · ` : ''}
                {duration(item.durationNs)}
              </span>
            </button>
          );
        })}
        {!items.length && (
          <p className="muted">No visible observations. Check your filters and collapsed methods.</p>
        )}
      </div>
      {pages > 1 && (
        <nav aria-label="Observation pages">
          <button disabled={!current} onClick={() => setPage(current - 1)}>
            Previous
          </button>
          <span aria-live="polite">
            Page {current + 1} of {pages}
          </span>
          <button disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}>
            Next
          </button>
        </nav>
      )}
    </div>
  );
}
