import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import Globe from 'react-globe.gl';
import { EARTH_RADIUS_KM, orbitPath, stateAt, sunEci } from '../orbit.js';
import { buildEarth, GLOBE_R, loadImageData } from '../three/earth.js';
import { createFleet } from '../three/satellites.js';
import * as satellite from 'satellite.js';

const PICK_RADIUS_PX = 16;
const ICON_SCALE = 0.017; // -- icon width as a fraction of camera distance, so icons stay easy to see
const IMG = 'https://unpkg.com/three-globe/example/img';

/** True when the Earth sits between the camera and a world-space point. */
function occluded(cam, p) {
  const d = { x: p.x - cam.x, y: p.y - cam.y, z: p.z - cam.z };
  const a = d.x * d.x + d.y * d.y + d.z * d.z;
  const b = 2 * (cam.x * d.x + cam.y * d.y + cam.z * d.z);
  const c = cam.x * cam.x + cam.y * cam.y + cam.z * cam.z - (GLOBE_R - 0.5) ** 2;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return false;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t > 0 && t < 1;
}

const iconScale = (camera) => Math.max(1, camera.position.length() * ICON_SCALE);

/**
 * The globe: a low-poly Earth, a mini satellite model for every satellite, and the selected satellite's
 * orbit line. `children` (the telemetry panel) is anchored beside the selected satellite and follows it.
 */
export default function GlobeView({ sats, selected, onSelect, observer, follow, flyNonce, children }) {
  const globeRef = useRef();
  const wrapRef = useRef();
  const anchorRef = useRef();
  const fleetRef = useRef(null);
  const recsRef = useRef([]); // -- [{ id, lat, lng, alt }] for click picking
  const selectedRef = useRef(null);
  const downRef = useRef(null);
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [earthReady, setEarthReady] = useState(false);

  selectedRef.current = selected;

  // -- keep the canvas sized to its container
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, []);

  // -- scene setup: low-poly Earth, sun light, satellite fleet
  useEffect(() => {
    const g = globeRef.current;
    const scene = g.scene();
    const fleet = createFleet();
    scene.add(fleet.group);
    fleetRef.current = fleet;

    // -- the sun lights one side of the Earth for real; the faint ambient light keeps the night side readable
    const sun = new THREE.DirectionalLight(0xfff2dd, 2.1 * Math.PI);
    const ambient = new THREE.AmbientLight(0x6f86b8, 0.55 * Math.PI);
    scene.add(sun, ambient);
    const aimSun = () => {
      const now = new Date();
      const gd = satellite.eciToGeodetic(sunEci(now), satellite.gstime(now));
      const c = g.getCoords(satellite.degreesLat(gd.latitude), satellite.degreesLong(gd.longitude), 0);
      sun.position.set(c.x, c.y, c.z).setLength(1000);
    };
    aimSun();
    const sunTimer = setInterval(aimSun, 60000);

    let earth = null;
    let cancelled = false;
    loadImageData(`${IMG}/earth-blue-marble.jpg`)
      .then((pixels) => {
        if (cancelled) return;
        earth = buildEarth(pixels);
        scene.add(earth);
        setEarthReady(true); // -- hides the stock smooth globe
      })
      .catch(() => {}); // -- texture unreachable: keep the stock globe

    return () => {
      cancelled = true;
      clearInterval(sunTimer);
      scene.remove(fleet.group, sun, ambient);
      fleet.dispose();
      fleetRef.current = null;
      if (earth) {
        scene.remove(earth);
        earth.userData.dispose();
      }
    };
  }, []);

  // -- all satellites, re-propagated once per second
  useEffect(() => {
    const g = globeRef.current;
    const tick = () => {
      const now = new Date();
      const recs = [];
      const list = [];
      for (const s of sats) {
        const st = stateAt(s.satrec, now);
        if (!st) continue;
        const alt = st.altKm / EARTH_RADIUS_KM;
        const c = g.getCoords(st.lat, st.lng, alt);
        recs.push({ id: s.id, lat: st.lat, lng: st.lng, alt });
        list.push({ id: s.id, x: c.x, y: c.y, z: c.z });
      }
      recsRef.current = recs;
      fleetRef.current?.setPositions(list, iconScale(g.camera()));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [sats]);

  const path = useMemo(() => (selected ? orbitPath(selected, new Date()) : []), [selected?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const you = useMemo(() => (observer ? [{ lat: observer.lat, lng: observer.lng }] : []), [observer]);

  // -- every frame: icon size, selected satellite, the panel beside it, and the optional camera lock
  useEffect(() => {
    let raf;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const g = globeRef.current;
      const fleet = fleetRef.current;
      if (!g || !fleet) return;
      const scale = iconScale(g.camera());
      fleet.setScale(scale);

      const sel = selectedRef.current;
      const st = sel && stateAt(sel.satrec, new Date());
      const el = anchorRef.current;
      if (!st) {
        fleet.setSelected(sel ? sel.id : null, null, scale);
        if (el) el.style.visibility = 'hidden';
        return;
      }
      const alt = st.altKm / EARTH_RADIUS_KM;
      const world = g.getCoords(st.lat, st.lng, alt);
      fleet.setSelected(sel.id, world, scale);
      if (!el) return;
      const c = g.getScreenCoords(st.lat, st.lng, alt);
      el.style.visibility = !c || occluded(g.camera().position, world) ? 'hidden' : 'visible';
      if (c) {
        const w = wrapRef.current.clientWidth;
        const h = wrapRef.current.clientHeight;
        const x = c.x + 26 + el.clientWidth > w - 8 ? c.x - 26 - el.clientWidth : c.x + 26; // -- flip near the edge
        const y = Math.min(Math.max(c.y - 24, 8), h - el.clientHeight - 8);
        el.style.transform = `translate(${x}px, ${y}px)`;
      }
      if (follow) g.pointOfView({ lat: st.lat, lng: st.lng, altitude: 1 + alt + 1.2 }, 0);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [follow]);

  useEffect(() => {
    const controls = globeRef.current?.controls();
    if (controls) controls.enableRotate = !follow; // -- the lock owns the camera
  }, [follow]);

  // -- fly to the user's location the first time we know it, and to a satellite chosen from the sidebar
  const flewToObserver = useRef(false);
  useEffect(() => {
    if (observer && !flewToObserver.current && globeRef.current) {
      flewToObserver.current = true;
      globeRef.current.pointOfView({ lat: observer.lat, lng: observer.lng, altitude: 2.6 }, 1200);
    }
  }, [observer]);

  useEffect(() => {
    const st = flyNonce && selectedRef.current && stateAt(selectedRef.current.satrec, new Date());
    if (st) globeRef.current.pointOfView({ lat: st.lat, lng: st.lng, altitude: 1.8 }, 1000);
  }, [flyNonce]);

  // -- click to select the nearest satellite on screen (ignoring drags and the far side of the Earth)
  const pick = (e) => {
    const g = globeRef.current;
    const rect = wrapRef.current.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const cam = g.camera().position;
    let best = null;
    let bestD = PICK_RADIUS_PX ** 2;
    for (const r of recsRef.current) {
      const c = g.getScreenCoords(r.lat, r.lng, r.alt);
      if (!c) continue;
      const d = (c.x - mx) ** 2 + (c.y - my) ** 2;
      if (d < bestD && !occluded(cam, g.getCoords(r.lat, r.lng, r.alt))) {
        bestD = d;
        best = r;
      }
    }
    onSelect(best ? best.id : null);
  };

  return (
    <div
      className="globe-wrap"
      ref={wrapRef}
      onPointerDown={(e) => {
        if (!e.target.closest('.follow-anchor')) downRef.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={(e) => {
        const d = downRef.current;
        downRef.current = null;
        if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) pick(e);
      }}
    >
      <Globe
        ref={globeRef}
        width={size.w}
        height={size.h}
        showGlobe={!earthReady}
        globeImageUrl={`${IMG}/earth-blue-marble.jpg`}
        backgroundImageUrl={`${IMG}/night-sky.png`}
        atmosphereColor="#5aa9ff"
        atmosphereAltitude={0.18}
        pointsData={you}
        pointLat="lat"
        pointLng="lng"
        pointAltitude={0.02}
        pointRadius={0.7}
        pointColor={() => '#4ade80'}
        pointResolution={8}
        pathsData={path.length ? [path] : []}
        pathPointLat={(p) => p[0]}
        pathPointLng={(p) => p[1]}
        pathPointAlt={(p) => p[2]}
        pathColor={() => 'rgba(255, 210, 74, 0.85)'}
        pathStroke={0.4}
        pathTransitionDuration={0}
      />
      <div className="follow-anchor" ref={anchorRef} style={{ visibility: 'hidden' }}>
        {children}
      </div>
    </div>
  );
}
