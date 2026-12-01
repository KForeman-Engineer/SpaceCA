import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { buildSat, isSunlit, lookAt, passesFor, stateAt, sunEci, sunElevation } from '../orbit.js';
import { fmtTime } from './TelemetryPanel.jsx';

export const GROUPS = ['active', 'visual', 'stations', 'weather', 'science', 'last-30-days'];
const PASS_SATELLITE_CAP = 1000; // -- keeps the 12 h pass search to a few seconds
const MIN_ELEVATIONS = [0, 5, 10, 20, 30];

function SatButton({ sat, selected, onSelect, children }) {
  return (
    <li>
      <button className={`item ${selected ? 'sel' : ''}`} onClick={() => onSelect(sat)}>
        <span className="name">{sat.name}</span>
        <span className="meta">{children}</span>
      </button>
    </li>
  );
}

// ---------------------------------------------------------------- search tab
function SearchTab({ group, onGroup, loaded, status, selectedId, onSelect, onError }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [message, setMessage] = useState('');
  const seq = useRef(0);

  const run = async (path, text) => {
    const mine = ++seq.current;
    try {
      const res = await api(path, { query: text });
      if (mine !== seq.current) return;
      setResults(res.Data.map(buildSat).filter(Boolean));
      setMessage(res.Resource === 'Database' ? '' : `Found via ${res.Resource}`);
    } catch (e) {
      if (mine !== seq.current) return;
      onError(e);
      setResults([]);
      setMessage(e.status === 404 ? '' : e.message);
    }
  };

  // -- instant search of the local database as you type (online providers are rate limited, so that is manual)
  useEffect(() => {
    const text = query.trim();
    if (!text) {
      seq.current++;
      setResults(null);
      setMessage('');
      return undefined;
    }
    const id = setTimeout(() => run('/internal/search', text), 350);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  return (
    <div className="tab">
      <label className="field">
        Satellite group
        <select value={group} onChange={(e) => onGroup(e.target.value)}>
          {GROUPS.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
      </label>
      <small className={status.error ? 'warn' : 'muted'}>
        {status.loading ? 'Loading satellites…' : status.error || `${loaded} satellites on the globe`}
      </small>

      <label className="field">
        Search by name or NORAD ID
        <input
          type="search"
          value={query}
          placeholder="ISS, 25544, STARLINK…"
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>

      {results && (
        <>
          <ul className="list">
            {results.map((s) => (
              <SatButton key={s.id} sat={s} selected={s.id === selectedId} onSelect={onSelect}>
                {s.id}
              </SatButton>
            ))}
          </ul>
          {results.length === 0 && <p className="muted">No match in the local database.</p>}
          {message && <p className="muted">{message}</p>}
          {results.length === 0 && (
            <button className="primary" onClick={() => run('/external/search', query.trim())}>
              Search online providers
            </button>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- visible tab
function VisibleTab({ sats, observer, selectedId, onSelect }) {
  const obs = observer.value;
  const [minEl, setMinEl] = useState(10);
  const [now, setNow] = useState({ rows: [], sunEl: null });
  const [passes, setPasses] = useState(null);
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState({ lat: '', lng: '' });

  // -- what is above the horizon right now, refreshed every 2 s
  useEffect(() => {
    if (!obs) return undefined;
    const run = () => {
      const date = new Date();
      const sun = sunEci(date);
      const sunEl = sunElevation(date, obs, sun);
      const rows = [];
      for (const sat of sats) {
        const st = stateAt(sat.satrec, date);
        if (!st) continue;
        const look = lookAt(st, obs);
        if (look.el >= minEl) rows.push({ sat, ...look, eye: sunEl < -6 && isSunlit(st.eci, sun) });
      }
      rows.sort((a, b) => b.el - a.el);
      setNow({ rows: rows.slice(0, 200), sunEl });
    };
    run();
    const id = setInterval(run, 2000);
    return () => clearInterval(id);
  }, [sats, obs, minEl]);

  useEffect(() => setPasses(null), [sats, obs, minEl]);

  const findPasses = async () => {
    setBusy(true);
    const start = new Date();
    const subset = sats.slice(0, PASS_SATELLITE_CAP);
    const list = [];
    for (let i = 0; i < subset.length; i++) {
      for (const p of passesFor(subset[i].satrec, obs, start, 12, minEl, 90)) list.push({ sat: subset[i], ...p });
      if (i % 25 === 24) await new Promise((r) => setTimeout(r)); // -- let the UI breathe
    }
    list.sort((a, b) => a.start - b.start);
    setPasses(list.slice(0, 150));
    setBusy(false);
  };

  const applyManual = (e) => {
    e.preventDefault();
    const lat = Number(manual.lat);
    const lng = Number(manual.lng);
    if (manual.lat !== '' && manual.lng !== '' && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      observer.set({ lat, lng, alt: 0 });
    }
  };

  return (
    <div className="tab">
      <div className="location">
        {obs ? (
          <small>
            Your location: {obs.lat.toFixed(3)}°, {obs.lng.toFixed(3)}°
          </small>
        ) : (
          <small className="warn">
            {observer.state === 'locating' ? 'Locating you…' : 'Location needed to find visible satellites.'}
          </small>
        )}
        <button onClick={observer.locate} disabled={observer.state === 'locating'}>
          Use my location
        </button>
      </div>
      {(observer.state === 'denied' || observer.state === 'unsupported') && (
        <p className="warn">Location unavailable. Enter it below.</p>
      )}
      <form className="manual" onSubmit={applyManual}>
        <input placeholder="Latitude" inputMode="decimal" value={manual.lat} onChange={(e) => setManual({ ...manual, lat: e.target.value })} />
        <input placeholder="Longitude" inputMode="decimal" value={manual.lng} onChange={(e) => setManual({ ...manual, lng: e.target.value })} />
        <button>Set</button>
      </form>

      {obs && (
        <>
          <label className="field">
            Minimum elevation
            <select value={minEl} onChange={(e) => setMinEl(Number(e.target.value))}>
              {MIN_ELEVATIONS.map((v) => (
                <option key={v} value={v}>
                  {v}°
                </option>
              ))}
            </select>
          </label>

          <h4>
            Above you now ({now.rows.length}){' '}
            <small className="muted">{now.sunEl !== null && (now.sunEl < -6 ? 'sky is dark' : 'sky is bright')}</small>
          </h4>
          <ul className="list">
            {now.rows.map(({ sat, el, az, eye }) => (
              <SatButton key={sat.id} sat={sat} selected={sat.id === selectedId} onSelect={onSelect}>
                {eye && <span className="badge eye">naked eye</span>} {el.toFixed(0)}° el, {az.toFixed(0)}° az
              </SatButton>
            ))}
          </ul>
          {now.rows.length === 0 && <p className="muted">Nothing above {minEl}° right now.</p>}

          <h4>Upcoming passes (12 h)</h4>
          <button className="primary" onClick={findPasses} disabled={busy}>
            {busy ? 'Calculating…' : sats.length > PASS_SATELLITE_CAP ? `Find passes (first ${PASS_SATELLITE_CAP} of ${sats.length} satellites)` : `Find passes for ${sats.length} satellites`}
          </button>
          {passes && (
            <ul className="list">
              {passes.map((p) => (
                <SatButton key={`${p.sat.id}-${p.start}`} sat={p.sat} selected={p.sat.id === selectedId} onSelect={onSelect}>
                  {p.visual && <span className="badge eye">naked eye</span>} {p.ongoing ? 'now' : fmtTime(p.start)}
                  {', '}
                  {Math.max(1, Math.round((p.end - p.start) / 60000))} min, max {p.maxEl.toFixed(0)}°
                </SatButton>
              ))}
              {passes.length === 0 && <p className="muted">No passes above {minEl}° in the next 12 hours.</p>}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

/** Collapsible left panel: search + visible-from-here. */
export default function Sidebar({ collapsed, onToggle, tab, onTab, onLogout, search, visible }) {
  return (
    <>
      <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`} aria-hidden={collapsed}>
        <header>
          <h1>SpaceCA</h1>
          <button className="link" onClick={onLogout}>
            Change token
          </button>
        </header>
        <nav className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'search'} onClick={() => onTab('search')}>
            Search
          </button>
          <button role="tab" aria-selected={tab === 'visible'} onClick={() => onTab('visible')}>
            Visible from here
          </button>
        </nav>
        <div className="body">{tab === 'search' ? <SearchTab {...search} /> : <VisibleTab {...visible} />}</div>
      </aside>
      <button
        className={`sidebar-toggle ${collapsed ? 'collapsed' : ''}`}
        onClick={onToggle}
        aria-label={collapsed ? 'Open side panel' : 'Collapse side panel'}
        aria-expanded={!collapsed}
      >
        {collapsed ? '›' : '‹'}
      </button>
    </>
  );
}
