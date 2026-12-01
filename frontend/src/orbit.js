// Orbit maths: API orbital elements -> positions, look angles, visibility and passes.
import * as satellite from 'satellite.js';

export const EARTH_RADIUS_KM = 6371; // -- also the globe radius scale (altitude / EARTH_RADIUS_KM)
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

// ---------------------------------------------------------------- elements -> TLE
function checksum(line) {
  let sum = 0;
  for (const ch of line) {
    if (ch >= '0' && ch <= '9') sum += Number(ch);
    else if (ch === '-') sum += 1;
  }
  return sum % 10;
}

/** TLE "implied decimal point + exponent" field, e.g. 8.1088e-5 -> " 81088-4" (8 chars). */
function implied(v) {
  if (!v) return ' 00000-0';
  let exp = Math.floor(Math.log10(Math.abs(v))) + 1;
  let digits = Math.round((Math.abs(v) / 10 ** exp) * 1e5);
  if (digits >= 100000) {
    digits = 10000;
    exp += 1;
  }
  return `${v < 0 ? '-' : ' '}${String(digits).padStart(5, '0')}${exp < 0 ? '-' : '+'}${Math.abs(exp)}`;
}

/** Builds the two TLE lines from an API satellite record (OMM-style field names). */
export function ommToTle(o) {
  const epoch = Date.parse(/[zZ]|[+-]\d\d:\d\d$/.test(o.EPOCH) ? o.EPOCH : `${o.EPOCH}Z`);
  const year = new Date(epoch).getUTCFullYear();
  const dayOfYear = (epoch - Date.UTC(year, 0, 1)) / 86400000 + 1;
  const catnr = String(o.NORAD_CAT_ID).padStart(5, '0');
  const [launchYear = '', piece = ''] = String(o.OBJECT_ID || '').split('-');
  const intl = `${launchYear.slice(2)}${piece}`.padEnd(8, ' ').slice(0, 8);
  const ndot = Math.abs(o.MEAN_MOTION_DOT || 0).toFixed(8).replace(/^0/, '');

  const l1 =
    `1 ${catnr}${o.CLASSIFICATION_TYPE || 'U'} ${intl} ${String(year % 100).padStart(2, '0')}` +
    `${dayOfYear.toFixed(8).padStart(12, '0')} ${(o.MEAN_MOTION_DOT < 0 ? '-' : ' ') + ndot}` +
    ` ${implied(o.MEAN_MOTION_DDOT)} ${implied(o.BSTAR)} ${o.EPHEMERIS_TYPE || 0}` +
    ` ${String(o.ELEMENT_SET_NO || 0).padStart(4, ' ').slice(-4)}`;
  const l2 =
    `2 ${catnr} ${o.INCLINATION.toFixed(4).padStart(8)} ${o.RA_OF_ASC_NODE.toFixed(4).padStart(8)}` +
    ` ${String(Math.round(o.ECCENTRICITY * 1e7)).padStart(7, '0')} ${o.ARG_OF_PERICENTER.toFixed(4).padStart(8)}` +
    ` ${o.MEAN_ANOMALY.toFixed(4).padStart(8)} ${o.MEAN_MOTION.toFixed(8).padStart(11)}` +
    `${String((o.REV_AT_EPOCH || 0) % 100000).padStart(5, '0')}`;
  if (l1.length !== 68 || l2.length !== 68) throw new Error('bad TLE length');
  return [l1 + checksum(l1), l2 + checksum(l2)];
}

/** API satellite record -> { id, name, omm, satrec }, or null when the elements are unusable. */
export function buildSat(omm) {
  try {
    const [l1, l2] = ommToTle(omm);
    const satrec = satellite.twoline2satrec(l1, l2);
    if (satrec.error) return null;
    return { id: omm.NORAD_CAT_ID, name: omm.OBJECT_NAME, omm, satrec };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- state at a time
/** Geodetic position + speed at `date`, or null if SGP4 fails (decayed / bad elements). */
export function stateAt(satrec, date) {
  const pv = satellite.propagate(satrec, date);
  if (!pv || !pv.position || !pv.velocity) return null;
  const gmst = satellite.gstime(date);
  const gd = satellite.eciToGeodetic(pv.position, gmst);
  const v = pv.velocity;
  return {
    eci: pv.position,
    gmst,
    lat: satellite.degreesLat(gd.latitude),
    lng: satellite.degreesLong(gd.longitude),
    altKm: gd.height,
    speed: Math.hypot(v.x, v.y, v.z),
  };
}

const observerGd = (obs) => ({
  longitude: rad(obs.lng),
  latitude: rad(obs.lat),
  height: (obs.alt || 0) / 1000,
});

/** Azimuth/elevation (degrees) and range (km) of a satellite state seen from the observer. */
export function lookAt(state, obs) {
  const ecf = satellite.eciToEcf(state.eci, state.gmst);
  const la = satellite.ecfToLookAngles(observerGd(obs), ecf);
  return { az: deg(la.azimuth), el: deg(la.elevation), range: la.rangeSat };
}

// ---------------------------------------------------------------- sun / visibility
/** Low precision sun position in ECI (km), good to ~0.01 degrees. */
export function sunEci(date) {
  const n = date.getTime() / 86400000 + 2440587.5 - 2451545.0;
  const g = rad((357.528 + 0.9856003 * n) % 360);
  const lambda = rad(((280.46 + 0.9856474 * n) % 360) + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g));
  const eps = rad(23.439 - 0.0000004 * n);
  const r = (1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g)) * 149597870.7;
  return { x: r * Math.cos(lambda), y: r * Math.cos(eps) * Math.sin(lambda), z: r * Math.sin(eps) * Math.sin(lambda) };
}

/** Elevation of the sun (degrees) for the observer. Below -6 is civil twilight or darker. */
export function sunElevation(date, obs, sun = sunEci(date)) {
  const ecf = satellite.eciToEcf(sun, satellite.gstime(date));
  return deg(satellite.ecfToLookAngles(observerGd(obs), ecf).elevation);
}

/** Cylindrical Earth shadow test: is the satellite (ECI km) lit by the sun? */
export function isSunlit(eci, sun) {
  const mag = Math.hypot(sun.x, sun.y, sun.z);
  const s = { x: sun.x / mag, y: sun.y / mag, z: sun.z / mag };
  const d = eci.x * s.x + eci.y * s.y + eci.z * s.z;
  if (d >= 0) return true;
  return Math.hypot(eci.x - d * s.x, eci.y - d * s.y, eci.z - d * s.z) > 6378;
}

/** Naked eye visible = above min elevation, observer in twilight/dark, satellite in sunlight. */
export const isNakedEye = (sunEl, sunlit) => sunEl < -6 && sunlit;

// ---------------------------------------------------------------- passes
/** Passes above `minEl` degrees in the next `hours` hours: [{ start, end, maxEl, maxT, visual }] (ms). */
export function passesFor(satrec, obs, start, hours, minEl = 10, stepSec = 30) {
  const passes = [];
  let cur = null;
  const from = start.getTime();
  for (let t = from; t <= from + hours * 3600e3; t += stepSec * 1000) {
    const st = stateAt(satrec, new Date(t));
    if (!st) continue;
    const { el } = lookAt(st, obs);
    if (el >= minEl) {
      if (!cur) cur = { start: t, end: t, maxEl: el, maxT: t, ongoing: t === from };
      cur.end = t;
      if (el > cur.maxEl) {
        cur.maxEl = el;
        cur.maxT = t;
      }
    } else if (cur) {
      passes.push(cur);
      cur = null;
    }
  }
  if (cur) passes.push(cur);
  for (const p of passes) {
    const date = new Date(p.maxT);
    const sun = sunEci(date);
    const st = stateAt(satrec, date);
    p.visual = !!st && isNakedEye(sunElevation(date, obs, sun), isSunlit(st.eci, sun));
  }
  return passes;
}

/** One orbit ahead as [lat, lng, altitude in globe radii] points, for the orbit line. */
export function orbitPath(sat, date, samples = 120) {
  const periodMin = 1440 / sat.omm.MEAN_MOTION;
  const pts = [];
  for (let i = 0; i <= samples; i++) {
    const st = stateAt(sat.satrec, new Date(date.getTime() + (i / samples) * periodMin * 60000));
    if (st) pts.push([st.lat, st.lng, st.altKm / EARTH_RADIUS_KM]);
  }
  return pts;
}
