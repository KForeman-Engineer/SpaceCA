import { useCallback, useEffect, useState } from 'react';

const KEY = 'spaceca_observer';

/** The user's location ({ lat, lng, alt in metres }): from the browser, or typed in, remembered locally. */
export function useObserver() {
  const [value, setValue] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(KEY));
    } catch {
      return null;
    }
  });
  const [state, setState] = useState('idle'); // idle | locating | denied | unsupported

  const set = useCallback((v) => {
    setValue(v);
    try {
      localStorage.setItem(KEY, JSON.stringify(v));
    } catch {
      /* not persisted */
    }
  }, []);

  const locate = useCallback(() => {
    if (!navigator.geolocation) return setState('unsupported');
    setState('locating');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        set({ lat: p.coords.latitude, lng: p.coords.longitude, alt: p.coords.altitude || 0 });
        setState('idle');
      },
      () => setState('denied'),
      { timeout: 10000 }
    );
  }, [set]);

  useEffect(() => {
    if (!value) locate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { value, state, locate, set };
}
