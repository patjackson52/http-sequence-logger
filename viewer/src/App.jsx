import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Sequence from './Sequence.jsx';
import Comparison from './Comparison.jsx';
import HttpRequests from './HttpRequests.jsx';
import { downloadSVG } from './export-svg.mjs';
import { CollectorClient } from './collector-client.mjs';
import LiveConnection from './LiveConnection.jsx';
import Explorer, { RecordingPeriods } from './Explorer.jsx';
import { useLogExplorer } from './use-log-explorer.mjs';
import { InspectorPane, trapTab } from './InspectorPane.jsx';
import ImportPage from './ImportPage.jsx';
import ObservationList from './ObservationList.jsx';
import WorkspaceToolbar, { FilterControls, Icon } from './WorkspaceToolbar.jsx';
import { readCaptureFile } from './read-capture-file.mjs';
import './shell.css';
import { filterSessionItems, IMPORT_LIMITS } from './model.mjs';

import { loadSample, loadMalformedSample } from './samples.mjs';
const defaults = { search: '', owner: 'all', outcome: 'any', origins: [], kind: 'all', recordingId: null };

function App() {
  const [capture, setCapture] = useState(null),
    [sessionId, setSessionId] = useState(null),
    [screen, setScreen] = useState('import'),
    [sample, setSample] = useState('multi-session'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [filters, setFilters] = useState(defaults),
    [selectedId, setSelectedId] = useState(null),
    [inspectorOpen, setInspectorOpen] = useState(false),
    [history, setHistory] = useState([]),
    [collapsed, setCollapsed] = useState(new Set()),
    [expanded, setExpanded] = useState({});
  const [navigatorOverride, setNavigatorOpen] = useState(null),
    [sheet, setSheet] = useState(null),
    [mobileSearch, setMobileSearch] = useState(false),
    [view, setView] = useState('sequence');
  const [width, setWidth] = useState(() => window.innerWidth);
  const overlay = width < 1100;
  const navigatorOpen = navigatorOverride ?? width >= 960;
  const [inspectorWidth, setInspectorWidth] = useState(420);
  const [collection, setCollection] = useState(null);
  const [live, setLive] = useState({ state: 'idle', count: 0 }),
    [pairing, setPairing] = useState([]),
    [pairingOpen, setPairingOpen] = useState(false);
  const automaticLive = !!document.querySelector('meta[name=network-log-collector][content="1"]');
  const [device, setDevice] = useState(null),
    [followLatest, setFollowLatest] = useState(true);
  const [sources, setSources] = useState([]),
    [liveSessions, setLiveSessions] = useState([]),
    [sourceFilter, setSourceFilter] = useState(null);
  const [known, setKnown] = useState({ sources: [], sessions: [], more: null }),
    [machineName, setMachineName] = useState(null),
    [imported, setImported] = useState(null),
    [origin, setOrigin] = useState({ kind: 'live' });
  const explorer = useLogExplorer(),
    openSeq = useRef(0);
  const [recordingSources, setRecordingSources] = useState({}),
    [requestEpoch, setRequestEpoch] = useState(0),
    [requestSource, setRequestSource] = useState({ scope: null, id: null });
  const httpView = view === 'http';
  const followLatestRef = useRef(true),
    latestSessionRef = useRef(null);
  function followNewest(value) {
    if (liveRef.current) liveRef.current.followLatest = value;
    followLatestRef.current = value;
    setFollowLatest(value);
    if (value && liveRef.current) {
      liveRef.current.select(sourceFilter ? { source_id: sourceFilter } : {});
      return;
    }
    if (value && capture?.sessions.length) changeSession(capture.sessions.at(-1).id, true);
  }
  const liveRef = useRef(),
    liveWorkerBusy = useRef(false),
    pendingLive = useRef(null),
    liveToken = useRef(null);
  const sequenceRef = useRef();
  const [comparison, setComparison] = useState(null),
    [collectorEpoch, setCollectorEpoch] = useState(0);
  const comparisonRef = useRef(null),
    comparisonPending = useRef(null),
    comparisonTrigger = useRef(null),
    comparisonFollow = useRef(null);
  const [exportError, setExportError] = useState('');
  function exportDiagram() {
    setExportError('');
    try {
      const result = sequenceRef.current?.exportSVG();
      if (!result) throw new Error();
      downloadSVG(result.svg, result.filename);
    } catch {
      setExportError('SVG export failed. Try a smaller selection or reload the capture.');
    }
  }
  const inputRef = useRef(),
    workerRef = useRef(),
    generation = useRef(0),
    focusBeforeInspector = useRef(null),
    sheetRef = useRef(null),
    sheetTrigger = useRef(null);
  const session = capture?.sessions.find((s) => s.id === sessionId) || capture?.sessions[0];
  const requestScope = JSON.stringify([session?.id ?? null, requestEpoch]);
  const selectedRequestSource = requestSource.scope === requestScope ? requestSource.id : null;
  const selectRequestSource = useCallback(
    (id) => setRequestSource({ scope: requestScope, id }),
    [requestScope],
  );
  const projection = useMemo(
    () => (session ? filterSessionItems(session, filters) : null),
    [session, filters],
  );

  useEffect(() => {
    const params = new URLSearchParams(location.hash.slice(1)),
      token = params.get('collector');
    if (token) {
      window.history.replaceState(null, '', location.pathname + location.search);
      liveToken.current = token;
    }
    if (automaticLive || token) startLive(token);
    return () => {
      liveRef.current?.stop();
      workerRef.current?.terminate();
    };
  }, []);

  const item = useMemo(
    () =>
      selectedId &&
      session &&
      (session.operations.find((x) => x.id === selectedId) ??
        session.exchanges.find((x) => x.id === selectedId)),
    [session, selectedId],
  );

  function ingestLive(text, provenance = {}) {
    const payload = typeof text === 'object' ? text : { text, recordingSources: provenance };
    text = payload.text;
    if (comparisonRef.current) {
      comparisonPending.current = payload;
      return;
    }
    if (!text) {
      ++generation.current;
      workerRef.current?.terminate();
      liveWorkerBusy.current = false;
      pendingLive.current = null;
      setCapture(null);
      setRecordingSources({});
      setRequestEpoch((value) => value + 1);
      setScreen('import');
      return;
    }
    pendingLive.current = payload;
    if (liveWorkerBusy.current) return;
    flushLive();
  }
  function flushLive() {
    const payload = pendingLive.current;
    if (payload === null) return;
    const { text, recordingSources: provenance } = payload;
    pendingLive.current = null;
    liveWorkerBusy.current = true;
    const current = generation.current;
    const worker = new Worker(new URL('./import-worker.mjs', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    worker.onmessage = ({ data }) => {
      worker.terminate();
      liveWorkerBusy.current = false;
      if (current !== generation.current) return;
      if (comparisonRef.current) {
        comparisonPending.current = payload;
        if (pendingLive.current !== null) flushLive();
        return;
      }
      if (data.error) setError(data.error);
      else {
        setCapture(data.result);
        setRecordingSources(provenance);
        const chosen = liveRef.current?.selection;
        const newest = chosen?.session_id
          ? JSON.stringify([chosen.session_namespace, chosen.session_id])
          : data.result.sessions.at(-1)?.id;
        if (followLatestRef.current && newest !== latestSessionRef.current) {
          setSelectedId(null);
          setInspectorOpen(false);
          setHistory([]);
          setFilters(defaults);
          setCollapsed(new Set());
        }
        latestSessionRef.current = newest;
        setSessionId((old) =>
          followLatestRef.current ? newest : data.result.sessions.some((s) => s.id === old) ? old : newest,
        );
        if (data.result.sessions.length) {
          setScreen('workspace');
        }
      }
      if (pendingLive.current !== null) flushLive();
    };
    worker.onerror = (e) => {
      worker.terminate();
      liveWorkerBusy.current = false;
      setError(e.message);
    };
    worker.postMessage({
      id: current,
      files: [{ name: 'Live collector capture', text }],
      limits: { maxFileBytes: 64 * 1024 * 1024 },
    });
  }
  function startLive(token = liveToken.current, selection = {}) {
    ++openSeq.current;
    setCollection(null);
    setRecordingSources({});
    setRequestEpoch((value) => value + 1);
    if (!automaticLive && !token) return;
    setPairing([]);
    setPairingOpen(false);
    setSources([]);
    setLiveSessions([]);
    setSourceFilter(selection.source_id ?? null);
    setDevice(null);
    setCapture(null);
    setOrigin({ kind: 'live' });
    setScreen('import');
    latestSessionRef.current = null;
    setBusy(false);
    liveRef.current?.stop();
    ++generation.current;
    workerRef.current?.terminate();
    liveWorkerBusy.current = false;
    pendingLive.current = null;
    setError('');
    setSessionId(null);
    setSelectedId(null);
    setInspectorOpen(false);
    setFilters(defaults);
    setCollapsed(new Set());
    const client = new CollectorClient({
      token,
      automatic: automaticLive,
      onSources: (value) => {
        if (liveRef.current === client) {
          setSources(value);
          setKnown((k) => ({ ...k, sources: value }));
        }
      },
      onSessions: (value, next) => {
        if (liveRef.current === client) {
          setLiveSessions(value);
          setKnown((k) => ({ ...k, sessions: value, more: next }));
        }
      },
      onMachine: (value) => {
        if (liveRef.current === client) setMachineName(value);
      },
      onCapture: (text, _count, provenance) => {
        if (liveRef.current === client) ingestLive(text, provenance);
      },
      onCollection: (status) => {
        if (liveRef.current === client) setCollection(status);
      },
      onStatus: (status) => {
        if (liveRef.current === client) setLive(status);
      },
      onPairing: (value) => {
        if (liveRef.current === client) setPairing(value);
      },
      onDevice: (value) => {
        if (liveRef.current === client) setDevice(value);
      },
      onReset: () => {
        if (liveRef.current !== client) return;
        setRecordingSources({});
        setRequestEpoch((value) => value + 1);
        if (comparisonRef.current) {
          comparisonPending.current = '';
          setCollectorEpoch((v) => v + 1);
          return;
        }
        latestSessionRef.current = null;
        ++generation.current;
        workerRef.current?.terminate();
        liveWorkerBusy.current = false;
        pendingLive.current = null;
        setCapture(null);
        setSessionId(null);
        setSelectedId(null);
        setInspectorOpen(false);
        setHistory([]);
        setFilters(defaults);
        setCollapsed(new Set());
        setDevice(null);
        setPairing([]);
        setPairingOpen(false);
        setSources([]);
        setLiveSessions([]);
        setKnown({ sources: [], sessions: [], more: null });
        setSourceFilter(null);
        setScreen('import');
      },
    });
    client.followLatest = followLatestRef.current;
    client.selection = { ...selection };
    liveRef.current = client;
    client.run();
  }
  function stopLive() {
    ++generation.current;
    workerRef.current?.terminate();
    liveRef.current?.stop();
    liveRef.current = null;
    pendingLive.current = null;
    liveWorkerBusy.current = false;
    setPairing([]);
    setPairingOpen(false);
    setLive({ state: 'idle', count: 0 });
  }
  async function downloadLive() {
    try {
      const blob = await liveRef.current.download(),
        url = URL.createObjectURL(blob),
        anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'capture.ndjson';
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(e.message);
    }
  }
  const modalOpen = !httpView && overlay && inspectorOpen && !!item && screen === 'workspace';
  const liveControls = (
    <LiveConnection
      workspace={screen === 'workspace' && !!session}
      collection={collection}
      canCollect={!!liveRef.current?.selection.session_id}
      onCollect={() => liveRef.current?.collectRelated()}
      onCancelCollection={() => liveRef.current?.cancelCollection().catch((e) => setError(e.message))}
      followLatest={followLatest}
      onFollowLatest={followNewest}
      live={live}
      available={automaticLive || !!liveToken.current}
      device={device}
      pairing={pairing}
      pairingOpen={pairingOpen}
      onTogglePairing={async () => {
        if (pairingOpen) {
          setPairingOpen(false);
          setPairing([]);
          return;
        }
        const client = liveRef.current;
        try {
          if ((await client?.pairing()) && liveRef.current === client) setPairingOpen(true);
        } catch (e) {
          setError(e.message);
        }
      }}
      onStart={() => startLive()}
      onStop={stopLive}
      onDownload={downloadLive}
      onError={setError}
      inert={modalOpen}
    />
  );
  useEffect(() => {
    const measure = () => setWidth(window.innerWidth);
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  useEffect(() => {
    if (sheet) {
      sheetRef.current?.querySelector('button,input,select,summary')?.focus();
    }
  }, [sheet]);
  useEffect(() => {
    const key = (e) => {
      if (comparisonRef.current) return;
      if (e.key === 'Escape') {
        if (sheet) closeSheet();
        else if (inspectorOpen) closeInspector();
      }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [sheet, inspectorOpen]);
  function openSheet(kind) {
    sheetTrigger.current = document.activeElement;
    setSheet(kind);
  }
  function closeSheet() {
    const trigger = sheetTrigger.current;
    sheetTrigger.current = null;
    setSheet(null);
    requestAnimationFrame(() => trigger?.isConnected && trigger.focus());
  }
  function closeInspector() {
    setInspectorOpen(false);
    requestAnimationFrame(
      () => focusBeforeInspector.current?.isConnected && focusBeforeInspector.current.focus(),
    );
  }
  function select(id, options = {}) {
    followNewest(false);
    if (options.open === false) {
      setSelectedId(id);
      return;
    }
    if (id !== selectedId && selectedId) setHistory((h) => [...h, selectedId]);
    if (!inspectorOpen) focusBeforeInspector.current = document.activeElement;
    setSelectedId(id);
    setInspectorOpen(true);
  }
  function changeSession(id, following = false) {
    if (!following) {
      followNewest(false);
      ++openSeq.current;
    }
    if (liveRef.current && !following) {
      const [namespace, logicalId] = JSON.parse(id);
      liveRef.current.select({
        ...(sourceFilter ? { source_id: sourceFilter } : {}),
        session_namespace: namespace,
        session_id: logicalId,
      });
    }
    setSessionId(id);
    setFilters(defaults);
    setSelectedId(null);
    setInspectorOpen(false);
    setHistory([]);
    setCollapsed(new Set());
    closeSheet();
    setScreen('workspace');
  }
  function toggleCollapse(id) {
    followNewest(false);
    setCollapsed((old) => {
      const next = new Set(old);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }
  const setFilter = (key, value) => {
    followNewest(false);
    setFilters((old) => ({ ...old, [key]: value }));
  };
  async function parse(files, { open = false, origin: from = { kind: 'import' } } = {}) {
    stopLive();
    setSources([]);
    setRecordingSources({});
    setRequestEpoch((value) => value + 1);
    const current = ++generation.current;
    setBusy(true);
    setError('');
    workerRef.current?.terminate();
    const worker = new Worker(new URL('./import-worker.mjs', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    worker.onmessage = ({ data }) => {
      if (current !== generation.current) return;
      setBusy(false);
      if (data.error) setError(data.error);
      else {
        setCapture(data.result);
        setOrigin(from);
        if (from.kind === 'import') setImported(data.result);
        setSessionId(data.result.sessions[0]?.id);
        setScreen(open && data.result.sessions.length ? 'workspace' : 'import');
        setSelectedId(null);
        setInspectorOpen(false);
        setHistory([]);
        setFilters(defaults);
        setCollapsed(new Set());
      }
      worker.terminate();
    };
    worker.onerror = (e) => {
      if (current === generation.current) {
        setBusy(false);
        setError(`Import failed: ${e.message}`);
      }
      worker.terminate();
    };
    worker.postMessage({ id: current, files });
  }
  async function readFiles(fileList) {
    const files = [...fileList];
    if (!files.length) return;
    const seq = ++openSeq.current;
    if (
      files.some((f) => f.size > IMPORT_LIMITS.maxFileBytes) ||
      files.reduce((n, f) => n + f.size, 0) > IMPORT_LIMITS.maxTotalBytes
    ) {
      setError('Choose files no larger than 16 MiB each and 64 MiB combined.');
      return;
    }
    try {
      const decoded = await Promise.all(
        files.map(async (f) => ({ name: f.name, text: await readCaptureFile(f) })),
      );
      if (seq === openSeq.current) {
        closeSheet();
        await parse(decoded);
      }
    } catch (e) {
      if (seq === openSeq.current) setError(e.message);
    }
  }
  async function openSample(malformed = false) {
    const seq = ++openSeq.current;
    try {
      const files = await (malformed ? loadMalformedSample() : loadSample(sample));
      if (seq === openSeq.current) await parse(files);
    } catch (e) {
      if (seq === openSeq.current) setError(e.message);
    }
  }
  const clearFilters = () => setFilters(defaults);
  function chooseSource(source) {
    ++openSeq.current;
    followNewest(false);
    if (!liveRef.current) {
      startLive(undefined, source ? { source_id: source.source_id } : {});
      return;
    }
    setSourceFilter(source?.source_id ?? null);
    liveRef.current.select(source ? { source_id: source.source_id } : {});
  }
  function openLiveSession(s) {
    ++openSeq.current;
    const id = JSON.stringify([s.session_namespace, s.session_id]);
    if (liveRef.current) {
      changeSession(id);
      return;
    }
    followNewest(false);
    closeSheet();
    startLive(undefined, {
      ...(sourceFilter ? { source_id: sourceFilter } : {}),
      session_namespace: s.session_namespace,
      session_id: s.session_id,
    });
  }
  function openImported(id) {
    if (!imported) return;
    if (capture !== imported) {
      stopLive();
      ++openSeq.current;
      setBusy(false);
      setSources([]);
      setRecordingSources({});
      setRequestEpoch((value) => value + 1);
      setCapture(imported);
      setOrigin({ kind: 'import' });
    }
    if (id === null) {
      closeSheet();
      setScreen('import');
      return;
    }
    changeSession(id);
  }
  // Folder logs reuse the import pipeline; size is checked before live pauses so a rejected open leaves live running.
  async function openLog(folder, entry) {
    const seq = ++openSeq.current,
      fail = (message) => {
        if (seq === openSeq.current) setError(message);
      };
    setError('');
    let file, text;
    try {
      file = await entry.handle.getFile();
    } catch (e) {
      fail(`Couldn’t read ${entry.path}: ${e.message}`);
      return;
    }
    if (seq !== openSeq.current) return;
    if (file.size > IMPORT_LIMITS.maxFileBytes) {
      fail(`${entry.name} is larger than 16 MiB; import a smaller capture.`);
      return;
    }
    try {
      text = await readCaptureFile(file);
    } catch (e) {
      fail(`Couldn’t read ${entry.path}: ${e.message}`);
      return;
    }
    if (seq !== openSeq.current) return;
    closeSheet();
    parse([{ name: file.name, text }], {
      open: true,
      origin: { kind: 'folder', key: `${folder.id}:${entry.path}` },
    });
  }
  // Stable callbacks through a ref keep the memoized explorer from re-rendering on unrelated App state (live flushes, typing).
  const explorerActions = useRef({});
  explorerActions.current = {
    chooseSource,
    openLiveSession,
    openImported,
    openLog,
    changeSession,
    startLive,
    more: () => liveRef.current?.moreSessions(),
    choose: () => inputRef.current?.click(),
  };
  const explorerHandlers = useMemo(() => {
    const a = explorerActions;
    return {
      onAllDevices: () => a.current.chooseSource(null),
      onSource: (x) => a.current.chooseSource(x),
      onLiveSession: (x) => a.current.openLiveSession(x),
      onMoreSessions: () => a.current.more(),
      onResume: () => a.current.startLive(),
      onImportedSession: (x) => a.current.openImported(x),
      onOpenLog: (f, e) => a.current.openLog(f, e),
      onSelectSession: (x) => a.current.changeSession(x),
      onChooseFiles: () => a.current.choose(),
    };
  }, []);
  const explorerCurrent = useMemo(
    () => ({ kind: origin.kind, key: origin.key, sessionId: session?.id }),
    [origin, session?.id],
  );
  const explorerView = (
    <Explorer
      explorer={explorer}
      machineName={machineName}
      liveAvailable={automaticLive || !!liveToken.current}
      liveState={live.state === 'idle' ? 'idle' : 'live'}
      sources={known.sources}
      sessions={known.sessions}
      moreSessions={live.state !== 'idle' ? known.more : null}
      sourceFilter={sourceFilter}
      imported={imported}
      current={explorerCurrent}
      openSessions={origin.kind === 'folder' ? capture?.sessions : null}
      {...explorerHandlers}
    />
  );
  const navigatorTree = (
    <>
      {explorerView}
      {!httpView && session && session.recordings.length > 1 && (
        <RecordingPeriods session={session} filters={filters} setFilter={setFilter} />
      )}
    </>
  );
  function enterComparison() {
    comparisonTrigger.current = document.activeElement;
    comparisonFollow.current = liveRef.current?.followLatest;
    if (liveRef.current) liveRef.current.followLatest = false;
    const value = { capture, session, sourceFilter };
    comparisonRef.current = value;
    setComparison(value);
  }
  function exitComparison() {
    comparisonRef.current = null;
    setComparison(null);
    if (liveRef.current) liveRef.current.followLatest = comparisonFollow.current;
    const pending = comparisonPending.current;
    comparisonPending.current = null;
    if (pending !== null) ingestLive(pending);
    requestAnimationFrame(() => {
      const trigger = comparisonTrigger.current?.isConnected
        ? comparisonTrigger.current
        : [...document.querySelectorAll('button')].find(
            (button) => button.textContent === 'Compare with…' && button.getClientRects().length,
          );
      trigger?.focus({ preventScroll: true });
    });
  }

  if (comparison)
    return (
      <Comparison
        capture={comparison.capture}
        primarySession={comparison.session}
        sourceFilter={comparison.sourceFilter}
        collector={liveRef.current}
        retainedSessions={liveSessions}
        sources={sources}
        collectorEpoch={collectorEpoch}
        onExit={exitComparison}
      />
    );
  return (
    <>
      <input
        inert={modalOpen || !!sheet}
        ref={inputRef}
        className="sr-only"
        type="file"
        multiple
        accept=".ndjson,.jsonl,.json,.txt"
        aria-label="Choose NDJSON files"
        onChange={(e) => {
          readFiles(e.target.files);
          e.target.value = '';
        }}
      />
      {screen === 'import' || !session ? (
        <ImportPage
          inert={!!sheet}
          capture={capture}
          session={session}
          liveControls={liveControls}
          explorer={explorerView}
          busy={busy}
          error={error}
          sample={sample}
          setSample={setSample}
          openSample={openSample}
          onChoose={() => inputRef.current.click()}
          readFiles={readFiles}
          onBack={() => setScreen('workspace')}
          onOpen={changeSession}
        />
      ) : (
        <div className="workspace" inert={!!sheet}>
          <header className="topbar" inert={modalOpen}>
            <button
              aria-label="Toggle session navigator"
              title="Toggle session navigator"
              aria-expanded={navigatorOpen}
              onClick={() => setNavigatorOpen(!navigatorOpen)}
            >
              <Icon name="sidebar" />
            </button>
            <strong className="wordmark">↔ Network Log Lab</strong>
            <span className="file-name">{capture.files.map((f) => f.name).join(', ')}</span>
            <button
              className={capture.diagnostics.length ? 'warning' : ''}
              onClick={() => setScreen('import')}
            >
              {capture.diagnostics.length} diagnostics
            </button>
            <button onClick={() => setScreen('import')}>Import…</button>
          </header>

          {liveControls}
          {error && (
            <p role="alert" className="notice error">
              {error}
            </p>
          )}
          <div className="workspace-body">
            {navigatorOpen && (
              <nav inert={modalOpen} className="session-nav" aria-label="Logs and sessions">
                {navigatorTree}
              </nav>
            )}
            <main className="workspace-main" inert={modalOpen}>
              <WorkspaceToolbar
                session={session}
                view={view}
                setView={setView}
                filters={filters}
                setFilter={setFilter}
                onClear={clearFilters}
                projection={projection}
                onCompare={enterComparison}
                openSheet={openSheet}
                mobileSearch={mobileSearch}
                setMobileSearch={setMobileSearch}
                collapsed={collapsed}
                onToggleAll={() => {
                  followNewest(false);
                  setCollapsed(collapsed.size ? new Set() : new Set(session.operations.map((o) => o.id)));
                }}
                onExport={exportDiagram}
              />
              {!httpView && exportError && (
                <p role="alert" className="notice error">
                  {exportError}
                </p>
              )}
              {session.invalid && (
                <div className="notice">
                  This session has contradictory records. Inspect diagnostics before drawing conclusions.{' '}
                  <button onClick={() => setScreen('import')}>View diagnostics</button>
                </div>
              )}
              {view === 'sequence' && projection.visibleIds.size === 0 && (
                <div className="empty">
                  <h2>No exchanges match</h2>
                  <p>Nothing matches the current search and filters.</p>
                  <button onClick={clearFilters}>Clear search and filters</button>
                </div>
              )}
              {httpView && (
                <HttpRequests
                  key={`${session.id}:${requestEpoch}`}
                  session={session}
                  sources={sources}
                  recordingSources={recordingSources}
                  selectedSourceId={selectedRequestSource}
                  onSelectedSourceChange={selectRequestSource}
                  onSourceChange={() => followNewest(false)}
                />
              )}
              <div className="diagram-host" hidden={view !== 'sequence' || !projection.visibleIds.size}>
                <Sequence
                  exportRef={sequenceRef}
                  session={session}
                  filters={filters}
                  collapsed={collapsed}
                  expandedOwners={expanded[session.id] || new Set()}
                  selectedId={selectedId}
                  onSelect={select}
                  onToggleCollapse={toggleCollapse}
                  onToggleOwner={(owner) =>
                    setExpanded((old) => {
                      const next = new Set(old[session.id] || []);
                      next.has(owner) ? next.delete(owner) : next.add(owner);
                      return { ...old, [session.id]: next };
                    })
                  }
                  onClose={closeInspector}
                  onToggleHttpOnly={() => setFilter('kind', filters.kind === 'http' ? 'all' : 'http')}
                />
              </div>
              {view === 'list' && (
                <ObservationList
                  session={session}
                  filters={filters}
                  projection={projection}
                  collapsed={collapsed}
                  selectedId={selectedId}
                  onSelect={select}
                />
              )}
              {view === 'sequence' && (
                <footer className="diagram-note">
                  Event order · Compressed spacing does not indicate duration.
                  <span>↑↓ select · Enter inspect · Esc close</span>
                </footer>
              )}
            </main>
            {!httpView && item && inspectorOpen && (
              <InspectorPane
                overlay={overlay}
                width={inspectorWidth}
                setWidth={setInspectorWidth}
                item={item}
                session={session}
                onSelect={select}
                onClose={closeInspector}
                hasPrior={history.length > 0}
                onPrior={() => {
                  setSelectedId(history.at(-1));
                  setHistory(history.slice(0, -1));
                }}
                onToggleCollapse={toggleCollapse}
                collapsed={collapsed.has(item.id)}
              />
            )}
          </div>
        </div>
      )}
      {sheet && (
        <div className="sheet-backdrop" onClick={closeSheet}>
          <section
            ref={sheetRef}
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-label={sheet === 'sessions' ? 'Open log or session' : 'Filters'}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={trapTab}
          >
            <header>
              <h2>{sheet === 'sessions' ? 'Logs and sessions' : 'Filters'}</h2>
              <button className="sheet-close" onClick={closeSheet}>
                Done
              </button>
            </header>
            {sheet === 'sessions' ? (
              <>
                {navigatorTree}
                <button
                  onClick={() => {
                    closeSheet();
                    setScreen('import');
                  }}
                >
                  Import files
                </button>
              </>
            ) : (
              <FilterControls
                session={session}
                filters={filters}
                setFilter={setFilter}
                onClear={clearFilters}
              />
            )}
          </section>
        </div>
      )}
    </>
  );
}
export default App;
