import React from 'react';

const VIEWS = [
  ['sequence', 'Sequence'],
  ['list', 'List'],
  ['http', 'HTTP requests'],
];
const KINDS = [
  ['all', 'All kinds'],
  ['http', 'HTTP only'],
  ['local', 'Local calls only'],
];
const OWNERS = [
  ['all', 'All'],
  ['integrator', 'App'],
  ['sdk', 'SDK'],
  ['system', 'System'],
  ['unknown', 'Unknown'],
];
const OUTCOMES = [
  ['any', 'Any outcome'],
  ['success', 'Success'],
  ['failed', 'Failed'],
  ['incomplete', 'Incomplete'],
  ['cancelled', 'Cancelled'],
];
const icons = {
  filters: 'M3 5h6m4 0h8M3 12h12m4 0h2M3 19h3m4 0h11M9 3v4m6 3v4m-9 3v4',
  compare: 'M3 7h17l-4-4m5 14H4l4 4',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  collapse: 'm6 3 6 6 6-6M6 21l6-6 6 6',
  expand: 'm6 9 6-6 6 6M6 15l6 6 6-6',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  clear: 'M6 6l12 12M18 6 6 18',
  sidebar: 'M3 4h18v16H3zM9 4v16',
};

export function Icon({ name }) {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name]} />
    </svg>
  );
}

function Segments({ label, value, choices, onChange }) {
  return (
    <div role="group" aria-label={label} className="segments">
      {choices.map(([key, text]) => (
        <button key={key} aria-pressed={value === key} onClick={() => onChange(key)}>
          {text}
        </button>
      ))}
    </div>
  );
}

function KindFilter({ filters, setFilter }) {
  return (
    <Segments
      label="Kind filter"
      value={filters.kind}
      choices={KINDS}
      onChange={(v) => setFilter('kind', v)}
    />
  );
}

export function FilterControls({ session, filters, setFilter, onClear }) {
  const { origins } = filters;
  const toggleOrigin = (origin) =>
    setFilter(
      'origins',
      origins.includes(origin) ? origins.filter((o) => o !== origin) : [...origins, origin],
    );
  return (
    <div className="filter-controls">
      <section>
        <h3>Kind</h3>
        <KindFilter filters={filters} setFilter={setFilter} />
      </section>
      <section>
        <h3>Owner</h3>
        <Segments
          label="Owner filter"
          value={filters.owner}
          choices={OWNERS}
          onChange={(v) => setFilter('owner', v)}
        />
      </section>
      <section>
        <h3>Outcome</h3>
        <Segments
          label="Outcome filter"
          value={filters.outcome}
          choices={OUTCOMES}
          onChange={(v) => setFilter('outcome', v)}
        />
      </section>
      {session?.origins.length > 0 && (
        <section>
          <h3>
            Origins <span>{origins.length ? `${origins.length} selected` : 'All origins'}</span>
          </h3>
          <div className="origins">
            {session.origins.map((origin) => (
              <button
                key={origin}
                title={origin}
                aria-label={`Origin ${origin}`}
                aria-pressed={origins.includes(origin)}
                onClick={() => toggleOrigin(origin)}
              >
                {origin}
              </button>
            ))}
          </div>
        </section>
      )}
      {filters.recordingId && (
        <button onClick={() => setFilter('recordingId', null)}>Show all recording periods</button>
      )}
      <button onClick={onClear}>Clear filters</button>
    </div>
  );
}

function CompareButton({ onCompare }) {
  return (
    <button className="compare-button" aria-label="Compare with…" title="Compare with…" onClick={onCompare}>
      <Icon name="compare" />
      <span>Compare with…</span>
    </button>
  );
}

function FilterButton({ active, openSheet }) {
  return (
    <button
      className="filter-button"
      aria-label="Filters"
      title="Filters"
      aria-haspopup="dialog"
      onClick={() => openSheet('filters')}
    >
      <Icon name="filters" />
      <span>Filters</span>
      {!!active && <b>{active}</b>}
    </button>
  );
}

function Search({ filters, setFilter, mobile }) {
  return (
    <label className="search-label">
      <Icon name="search" />
      <input
        type="search"
        aria-label={mobile ? 'Mobile search' : 'Search paths and component names'}
        placeholder="Search…"
        title="Search paths, methods and components"
        value={filters.search}
        onChange={(e) => setFilter('search', e.target.value)}
        autoFocus={mobile}
      />
    </label>
  );
}

function Counts({ session, projection, failed }) {
  return (
    <span className="match-counts" aria-live="polite">
      {projection.exchanges.length} of {session.exchanges.length} requests
      {!!failed && <b className="error"> · {failed} failed</b>}
      {!!session.handlers?.length && (
        <span>
          {' '}
          · {projection.handlers.length} of {session.handlers.length} handler calls
        </span>
      )}
    </span>
  );
}

export default function WorkspaceToolbar({
  session,
  view,
  setView,
  filters,
  setFilter,
  onClear,
  projection,
  onCompare,
  openSheet,
  mobileSearch,
  setMobileSearch,
  collapsed,
  onToggleAll,
  onExport,
}) {
  const http = view === 'http';
  const failed = React.useMemo(
    () => projection.exchanges.reduce((total, item) => total + Number(item.classification === 'failed'), 0),
    [projection],
  );
  const active = [
    filters.kind !== 'all',
    filters.owner !== 'all',
    filters.outcome !== 'any',
    filters.origins.length,
    filters.recordingId,
  ].filter(Boolean).length;
  const collapse = collapsed.size ? 'Expand all methods' : 'Collapse all methods';
  const platform = session.recordings[0]?.producer?.platform;
  const metadata = [
    platform,
    `${session.origins.length} origins`,
    `${session.recordings.length} recording${session.recordings.length === 1 ? '' : 's'}`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <header className="mobile-bar">
        <button title={session.name} aria-haspopup="dialog" onClick={() => openSheet('sessions')}>
          <Icon name="sidebar" />
          <span>
            <strong>{session.name}</strong>
            <small>
              {http ? (
                `${session.exchanges.length} session requests`
              ) : (
                <Counts session={session} projection={projection} failed={failed} />
              )}
            </small>
          </span>
        </button>
        <CompareButton onCompare={onCompare} />
        {!http && (
          <>
            <button
              aria-label="Search"
              aria-expanded={mobileSearch}
              title="Search"
              onClick={() => setMobileSearch(!mobileSearch)}
            >
              <Icon name="search" />
              {!!filters.search && <b>1</b>}
            </button>
            <FilterButton active={active} openSheet={openSheet} />
          </>
        )}
      </header>
      {!http && mobileSearch && (
        <div className="mobile-search">
          <Search filters={filters} setFilter={setFilter} mobile />
        </div>
      )}
      <div className="toolbar">
        <div className="session-title">
          <h1 title={session.name}>{session.name}</h1>
          <span title={metadata}>{metadata}</span>
        </div>
        {!http && (
          <>
            <Search filters={filters} setFilter={setFilter} />
            <FilterButton active={active} openSheet={openSheet} />
            {projection.filtersActive && (
              <button
                className="clear-button"
                aria-label="Clear filters"
                title="Clear filters"
                onClick={onClear}
              >
                <Icon name="clear" />
              </button>
            )}
          </>
        )}
        <CompareButton onCompare={onCompare} />
      </div>
      <div className="view-controls">
        <Segments label="View" value={view} choices={VIEWS} onChange={setView} />
        {!http && (
          <>
            <Counts session={session} projection={projection} failed={failed} />
            <KindFilter filters={filters} setFilter={setFilter} />
            {session.operations.length > 0 && (
              <button className="collapse-all" aria-label={collapse} title={collapse} onClick={onToggleAll}>
                <Icon name={collapsed.size ? 'expand' : 'collapse'} />
                <span>{collapse}</span>
              </button>
            )}
            <button
              className="download-svg"
              aria-label="Download SVG"
              title="Download the full current sequence, including offscreen rows"
              onClick={onExport}
              disabled={!projection.visibleIds.size}
            >
              <Icon name="download" />
              <span>SVG</span>
            </button>
          </>
        )}
      </div>
    </>
  );
}
