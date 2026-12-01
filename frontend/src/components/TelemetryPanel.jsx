import { useEffect, useMemo, useState } from 'react';
import { isNakedEye, isSunlit, lookAt, passesFor, stateAt, sunEci, sunElevation } from '../orbit.js';

export const fmtTime = (ms) => {
  const d = new Date(ms);
  const today = new Date().toDateString() === d.toDateString();
  const t = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return today ? t : `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} ${t}`;
};

const num = (v, digits = 2) => (Number.isFinite(v) ? v.toFixed(digits) : '-');

function Row({ label, value }) {
  return (
    <div className="row">
      <span>{label}</span>
      <b>{value}</b>
    </div>
  );
}

/** Small live telemetry card shown beside the selected satellite. */
export default function TelemetryPanel({ sat, tele, observer, follow, onFollow, onClose }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 500);
    return () => clearInterval(id);
  }, []);

  const nextPass = useMemo(
    () => (observer ? passesFor(sat.satrec, observer, new Date(), 24, 10, 30)[0] : null),
    [sat, observer]
  );

  const st = stateAt(sat.satrec, now);
  const o = sat.omm;
  const look = st && observer ? lookAt(st, observer) : null;
  let visibility = null;
  if (look && observer) {
    const sun = sunEci(now);
    const sunlit = isSunlit(st.eci, sun);
    visibility = {
      sunlit,
      eye: look.el >= 10 && isNakedEye(sunElevation(now, observer, sun), sunlit),
    };
  }
  const epochAgeH = (now - Date.parse(`${o.EPOCH}Z`)) / 3600000;

  return (
    <div className="telemetry">
      <header>
        <div>
          <h3>{sat.name}</h3>
          <small>NORAD {sat.id}</small>
        </div>
        <button className="icon" onClick={onClose} aria-label="Close telemetry">
          ×
        </button>
      </header>

      {st ? (
        <>
          <Row label="Latitude" value={`${num(st.lat, 3)}°`} />
          <Row label="Longitude" value={`${num(st.lng, 3)}°`} />
          <Row label="Altitude" value={`${num(st.altKm, 1)} km`} />
          <Row label="Speed" value={`${num(st.speed, 2)} km/s`} />
        </>
      ) : (
        <p className="warn">Orbit can no longer be propagated (stale or decayed elements).</p>
      )}
      <Row label="Period" value={`${num(1440 / o.MEAN_MOTION, 1)} min`} />
      <Row label="Inclination" value={`${num(o.INCLINATION, 2)}°`} />
      <Row label="Eccentricity" value={num(o.ECCENTRICITY, 5)} />
      <Row label="Elements age" value={`${num(epochAgeH, 1)} h`} />

      {look && (
        <>
          <h4>From you</h4>
          <Row label="Azimuth" value={`${num(look.az, 1)}°`} />
          <Row label="Elevation" value={`${num(look.el, 1)}°`} />
          <Row label="Range" value={`${num(look.range, 0)} km`} />
          <Row
            label="Visible"
            value={look.el < 0 ? 'Below horizon' : visibility.eye ? 'Yes, naked eye' : 'Above horizon (not visually)'}
          />
        </>
      )}
      {observer && (
        <Row
          label="Next pass"
          value={nextPass ? (nextPass.ongoing ? `Now, max ${num(nextPass.maxEl, 0)}°` : `${fmtTime(nextPass.start)}, max ${num(nextPass.maxEl, 0)}°`) : 'None in 24 h'}
        />
      )}

      <footer>
        <label>
          <input type="checkbox" checked={follow} onChange={(e) => onFollow(e.target.checked)} /> Lock view
        </label>
        <small className={`status ${tele?.state || ''}`}>
          {tele?.state === 'loading' && 'Refreshing telemetry…'}
          {tele?.state === 'ok' && `Telemetry refreshed (${tele.source})`}
          {tele?.state === 'error' && `Using loaded elements: ${tele.message}`}
        </small>
      </footer>
    </div>
  );
}
