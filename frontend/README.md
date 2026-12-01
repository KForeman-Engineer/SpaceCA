# SpaceCA Globe

React + Vite frontend for the SpaceCA API: a 3D globe of satellites with live telemetry.

## Run

1. Start the API (from `src/`): `..\venv\Scripts\python main.py` (port 8080)
2. Create a token: `..\venv\Scripts\python main.py --token`
3. In this folder: `npm install`, then `npm run dev`, and open http://localhost:5173
4. Paste the token when asked. It is kept in your browser's local storage.

Vite proxies `/api` to `http://localhost:8080`, so no CORS setup is needed in development.

## How it works

- Satellites come from `GET /api/v1/satellite?group=...`. The elements are converted to a TLE in the browser
  (`src/orbit.js`) and propagated with `satellite.js`, so positions move in real time without polling the API.
- Click a satellite to open the telemetry card beside it. It follows the satellite and asks
  `/api/v1/satellite/tele` for fresh elements.
- The left panel collapses. **Search** uses `/internal/search` as you type; online providers are only queried when you
  press the button, to respect their rate limits.
- **Visible from here** lists what is above your horizon now, and finds passes for the next 12 hours.
  "Naked eye" means: above the horizon, your sky is darker than civil twilight, and the satellite is in sunlight.
