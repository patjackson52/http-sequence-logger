import React, { useState } from 'react';
import { swapProfile } from './comparison-state.mjs';
export const documentOf = (snapshot) => snapshot.document || snapshot.sequence;
export function metadataText(snapshot) {
  const starts = documentOf(snapshot).events.filter((e) => e.event_type === 'session.started');
  return (
    [
      ...new Set(
        starts.map((e) => {
          const p = e.data.producer;
          return `${p?.platform || 'platform not recorded'} · ${p?.app_id || 'app not recorded'} · ${p?.app_version || 'version not recorded'} · build ${p?.build || p?.build_number || 'not recorded'}`;
        }),
      ),
    ].join(' | ') || 'Producer/build not recorded'
  );
}
function Identity({ side, snapshot }) {
  const doc = documentOf(snapshot);
  return (
    <div className={`comparison-identity ${side}`}>
      <strong>{side === 'primary' ? 'P · Primary' : 'S · Secondary'}</strong>
      <span className="mono" title={doc.session.namespace + ' / ' + doc.session.id}>
        {doc.session.namespace} / {doc.session.id}
      </span>
      <div className="comparison-metadata">
        <small>{metadataText(snapshot)}</small>
        <small>
          {doc.events.length} events · {snapshot.scope?.kind || snapshot.scope?.type || 'whole-session'}
          {snapshot.scope?.source_id ? ` · source ${snapshot.scope.source_id}` : ''}
        </small>
      </div>
    </div>
  );
}

function LayoutTabs({ layout, setLayout }) {
  return (
    <div role="tablist" aria-label="Comparison layout">
      {[
        ['aligned', 'Aligned sequences', 'Aligned'],
        ['outline', 'Change outline', 'Outline'],
        ['connections', 'Order connections', 'Order'],
      ].map(([key, label, short]) => (
        <button
          key={key}
          role="tab"
          aria-label={label}
          aria-selected={layout === key}
          tabIndex={layout === key ? 0 : -1}
          onKeyDown={(e) => {
            const keys = ['aligned', 'outline', 'connections'];
            let next;
            if (e.key === 'ArrowRight') next = (keys.indexOf(key) + 1) % 3;
            else if (e.key === 'ArrowLeft') next = (keys.indexOf(key) + 2) % 3;
            else if (e.key === 'Home') next = 0;
            else if (e.key === 'End') next = 2;
            else return;
            e.preventDefault();
            setLayout(keys[next]);
            e.currentTarget.parentElement.children[next]?.focus();
          }}
          onClick={() => setLayout(key)}
        >
          <span>{label}</span>
          <span>{short}</span>
        </button>
      ))}
    </div>
  );
}
export default function ComparisonToolbar({
  result,
  primary,
  busy,
  navOpen,
  setNavOpen,
  onExit,
  openPicker,
  compute,
  layout,
  setLayout,
  search,
  setSearch,
  filter,
  setFilter,
  collapseEqual,
  setCollapseEqual,
  navigate,
  projection,
  openDialog,
  exportJSON,
  exportSnapshots,
  children,
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const diff = result?.diff;
  const filtered = !!search || filter !== 'all' || collapseEqual;
  return (
    <div
      className={`comparison-toolbar ${detailsOpen ? 'with-details' : ''} ${controlsOpen ? 'with-controls' : ''}`}
    >
      <header className="comparison-topbar">
        <button
          aria-label="Toggle comparison navigator"
          aria-expanded={navOpen}
          onClick={() => setNavOpen(!navOpen)}
        >
          ☰
        </button>
        {result && (
          <div aria-label="Comparison summary" className="comparison-summary">
            <strong>
              {diff.result === 'equal'
                ? 'Equal within scope'
                : diff.result === 'different'
                  ? `Different${diff.summary.uncertain_pairs ? ' with uncertainty' : ''}`
                  : 'Inconclusive'}
            </strong>
            <span>
              {diff.summary.changed_pairs} changed · {diff.summary.unresolved} unresolved ·{' '}
              {diff.summary.uncertain_pairs} uncertain
            </span>
          </div>
        )}
        {result && (
          <div className="comparison-actions">
            <button onClick={() => openDialog('rules')}>Comparison rules</button>
            <button onClick={exportJSON}>Export JSON</button>
            <button onClick={exportSnapshots}>Export snapshots</button>
          </div>
        )}
        <button aria-expanded={detailsOpen} onClick={() => setDetailsOpen(!detailsOpen)}>
          Details
        </button>
        <button aria-label="Exit comparison" onClick={onExit}>
          Exit<span> comparison</span>
        </button>
      </header>
      <div className="comparison-identities">
        {primary && <Identity side="primary" snapshot={result?.snapshots.primary || primary} />}
        <button
          disabled={!result || busy}
          aria-label="Swap primary and secondary"
          onClick={() =>
            compute(
              { primary: result.snapshots.secondary, secondary: result.snapshots.primary },
              swapProfile(diff.profile),
              { swapped: true },
            )
          }
        >
          ⇄ Swap
        </button>
        {result && <Identity side="secondary" snapshot={result.snapshots.secondary} />}
        <button disabled={busy} onClick={openPicker}>
          Compare with…
        </button>
      </div>
      {children}
      {result && (
        <>
          <div className="comparison-metadata">
            <div className="comparison-snapshot">
              Snapshot {result.at} ·{' '}
              {Object.entries(result.snapshots)
                .map(
                  ([side, s]) =>
                    `${side}: ${s.scope?.kind || s.scope?.type || 'whole-session'}${s.scope?.source_id ? ' ' + s.scope.source_id : ''}${s.boundary?.high_water != null ? ' @ ' + s.boundary.high_water : ''}`,
                )
                .join(' · ')}{' '}
              · UI filters only hide presentation.
            </div>
            <div className="comparison-counts">
              <span>
                {diff.pairs.length} nodes ·{' '}
                {diff.pairs.filter((p) => (p.primary || p.secondary).kind === 'http').length} HTTP pairs
                · P {diff.pairs.filter((p) => p.primary?.kind === 'http').length} / S{' '}
                {diff.pairs.filter((p) => p.secondary?.kind === 'http').length} requests
              </span>
              <span>
                {diff.summary.matched} matched · {diff.summary.primary_only} primary only ·{' '}
                {diff.summary.secondary_only} secondary only · {diff.summary.unresolved} unresolved
              </span>
              <span>
                Δ {diff.summary.changed_pairs} changed · {diff.summary.field_changes} fields · ⇅{' '}
                {diff.summary.order_changes} order · ? {diff.summary.uncertain_pairs} uncertain (may
                overlap)
              </span>
            </div>
          </div>
          <div className="comparison-controls">
            <LayoutTabs layout={layout} setLayout={setLayout} />
            <button
              className="comparison-controls-toggle"
              aria-label="Controls and counts"
              aria-expanded={controlsOpen}
              onClick={() => setControlsOpen(!controlsOpen)}
            >
              {filtered ? 'Filtered' : 'Controls'}
            </button>
            <div className="comparison-filters">
              <input
                type="search"
                aria-label="Search both sessions"
                placeholder="Search both sessions…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <label>
                Show{' '}
                <select
                  aria-label="Comparison filter"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  {[
                    ['all', 'All'],
                    ['changed', 'Changed'],
                    ['one-sided', 'One-sided'],
                    ['unresolved', 'Unresolved'],
                    ['order', 'Order'],
                    ['unknown', 'Unknown'],
                    ['unknown-only', 'Unknown only'],
                  ].map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <button aria-pressed={collapseEqual} onClick={() => setCollapseEqual(!collapseEqual)}>
                Collapse unchanged
              </button>
              <button
                aria-label="Previous difference"
                onClick={() => navigate(projection.differences, -1, { revealHidden: true })}
              >
                ‹
              </button>
              <button
                aria-label="Next difference"
                onClick={() => navigate(projection.differences, 1, { revealHidden: true })}
              >
                ›
              </button>
              <button
                onClick={() => navigate(projection.unknownOnly, 1, { revealHidden: true })}
                disabled={!projection.unknownOnly.length}
              >
                Find unknown-only ({projection.unknownOnly.length})
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
