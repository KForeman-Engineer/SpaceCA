import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, clearToken, getToken, setToken } from './api.js';
import { buildSat } from './orbit.js';
import { useObserver } from './hooks/useObserver.js';
import GlobeView from './components/GlobeView.jsx';
import Sidebar from './components/Sidebar.jsx';
import TelemetryPanel from './components/TelemetryPanel.jsx';
import TokenGate from './components/TokenGate.jsx';

export default function App() {
  const [token, setTokenState] = useState(getToken());
  const [gateError, setGateError] = useState('');
  const [group, setGroup] = useState('active');
  const [groupSats, setGroupSats] = useState([]);
  const [extras, setExtras] = useState({}); // -- satellites added from search results, id -> sat
  const [fresh, setFresh] = useState({}); // -- satellites whose elements were refreshed on click, id -> sat
  const [status, setStatus] = useState({ loading: false, error: '' });
  const [selectedId, setSelectedId] = useState(null);
  const [tele, setTele] = useState(null);
  const [follow, setFollow] = useState(false);
  const [flyNonce, setFlyNonce] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const [tab, setTab] = useState('search');
  const observer = useObserver();

  const logout = useCallback(() => {
    clearToken();
    setTokenState('');
    setSelectedId(null);
  }, []);

  const onApiError = useCallback(
    (e) => {
      if (e.status === 401) {
        setGateError('That token was rejected. Paste a valid one.');
        logout();
      }
      return e.message;
    },
    [logout]
  );

  // -- load the chosen satellite group
  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    setStatus({ loading: true, error: '' });
    api('/satellite', { group })
      .then((res) => {
        if (cancelled) return;
        setGroupSats(res.Data.map(buildSat).filter(Boolean));
        setStatus({ loading: false, error: '' });
      })
      .catch((e) => {
        if (cancelled) return;
        setGroupSats([]);
        setStatus({ loading: false, error: onApiError(e) });
      });
    return () => {
      cancelled = true;
    };
  }, [token, group, onApiError]);

  const satById = useMemo(() => {
    const m = new Map();
    for (const s of groupSats) m.set(s.id, s);
    for (const s of Object.values(extras)) m.set(s.id, s);
    for (const s of Object.values(fresh)) m.set(s.id, s);
    return m;
  }, [groupSats, extras, fresh]);
  const sats = useMemo(() => [...satById.values()], [satById]);
  const selected = selectedId != null ? satById.get(selectedId) || null : null;

  // -- on click: ask the API for the latest telemetry of the selected satellite
  useEffect(() => {
    if (selectedId == null) {
      setTele(null);
      return undefined;
    }
    let cancelled = false;
    setTele({ state: 'loading' });
    api('/satellite/tele', { name: String(selectedId) })
      .then((res) => {
        if (cancelled) return;
        const latest = res.Data.map(buildSat).find((s) => s && s.id === selectedId);
        if (latest) setFresh((f) => ({ ...f, [selectedId]: latest }));
        setTele({ state: 'ok', source: res.Resource });
      })
      .catch((e) => {
        if (!cancelled) setTele({ state: 'error', message: onApiError(e) });
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, onApiError]);

  // -- selecting from the sidebar adds the satellite to the globe if needed and flies to it
  const selectFromList = useCallback((sat) => {
    setExtras((x) => (x[sat.id] ? x : { ...x, [sat.id]: sat }));
    setSelectedId(sat.id);
    setFlyNonce((n) => n + 1);
  }, []);

  if (!token) {
    return (
      <TokenGate
        error={gateError}
        onSubmit={(t) => {
          setGateError('');
          setToken(t);
          setTokenState(t);
        }}
      />
    );
  }

  return (
    <div className="app">
      <GlobeView
        sats={sats}
        selected={selected}
        onSelect={setSelectedId}
        observer={observer.value}
        follow={follow}
        flyNonce={flyNonce}
      >
        {selected && (
          <TelemetryPanel
            sat={selected}
            tele={tele}
            observer={observer.value}
            follow={follow}
            onFollow={setFollow}
            onClose={() => {
              setSelectedId(null);
              setFollow(false);
            }}
          />
        )}
      </GlobeView>
      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((c) => !c)}
        tab={tab}
        onTab={setTab}
        onLogout={logout}
        search={{
          group,
          onGroup: setGroup,
          loaded: sats.length,
          status,
          selectedId,
          onSelect: selectFromList,
          onError: onApiError,
        }}
        visible={{ sats, observer, selectedId, onSelect: selectFromList }}
      />
    </div>
  );
}
