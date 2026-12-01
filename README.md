# SpaceCA

**Space Connection API**: one clean REST API in front of Celestrak, SatNOGS and Space-Track, plus a 3D globe to explore the data.

SpaceCA gathers satellite orbital data and telemetry from several external sources, stores it in a local database, and returns it in one consistent response format. The included React frontend turns that into a live, interactive globe.

## Features

**API**
- One token-protected REST API over three providers, with the same satellite fields whichever source answered
- Local SQLite database for satellites and users, so repeated requests are served without hitting the providers
- Provider rate limits are enforced for you (for example Celestrak's once per 2 hours), with stale-data fallback if a provider is down
- Consistent `OK` and `Error` response shapes, and a `/health` endpoint that reports each resource
- Hashed Bearer tokens, created with `python main.py --token`

**Globe frontend**
- Every satellite drawn as a mini satellite model over a low-poly 3D Earth, moving in real time
- Click a satellite for a live telemetry card that follows it (position, altitude, speed, orbit, azimuth/elevation from you, next pass), with its orbit line and an optional camera lock
- Collapsible search panel: search by name or NORAD ID, switch satellite groups (`active` by default)
- "Visible from here": what is above your horizon right now, and upcoming passes with a naked-eye flag (dark sky and a sunlit satellite)

See [docs/API-Contract.md](docs/API-Contract.md) for the endpoints and response formats.

---

## Quick Start

You need Python 3.11+ and Node.js 20+.

```powershell
# 1. Backend
python -m venv venv
venv\Scripts\pip install -r requirements.txt
copy .env.example .env            # optional, defaults work

cd src
..\venv\Scripts\python main.py --token    # prints your API token (shown once, store it)
..\venv\Scripts\python main.py            # starts the API (PORT from .env, default 8080)

# 2. Frontend (new terminal)
cd frontend
npm install
npm run dev                               # http://localhost:5173
```

Open http://localhost:5173 and paste the token. The frontend proxies `/api` to the backend port in `.env`, so no CORS setup is needed.

Interactive API docs are served by the backend at `/docs`. Run the tests with `pytest tests` from the repo root.

### Configuration (`.env`)

| Variable | Purpose | Default |
| --- | --- | --- |
| `PORT` | API port | `8080` |
| `DATABASE_FILE` | SQLite file (use a relative path like `data/spaceca.db`) | `data/spaceca.db` |
| `SPACETRACK_USER`, `SPACETRACK_PASSWORD` | Optional, enables the Space-Track provider | none |

---

## Folder Structure

All API code lives under `src/`, kept shallow so it is easy to navigate and extend. Below is the structure for V0.1 `Mercury`.

```text
SpaceCA/
├── docs/
│   ├── API-Contract.md
│   └── Database-Schema.md
├── data/                  # git-ignored runtime database
├── tests/                 # automated tests (pytest)
├── frontend/              # React + Vite globe
│   └── src/
│       ├── App.jsx        # state: group, selection, telemetry refresh
│       ├── orbit.js       # elements -> TLE, SGP4 positions, look angles, passes, sun
│       ├── three/         # low-poly Earth and instanced satellite models
│       └── components/    # GlobeView, Sidebar, TelemetryPanel, TokenGate
├── src/                   # all API code
│   ├── main.py            # app entry; `python main.py --token` creates a token
│   ├── routes.py          # contract endpoints (/external, /internal, /satellite)
│   ├── config.py          # loads .env settings in one place
│   ├── db/                # SQLite connection, schema and queries
│   ├── auth/              # token generation/verification and user endpoints
│   ├── responses/         # shared OK / Error / Health responses
│   ├── interface/         # IResource, implemented by each provider (used by /health)
│   └── providers/         # external sources, each with client, service and routes
│       ├── common.py      # shared normalising, TLE parsing, rate-limited caching
│       ├── celestrak/
│       ├── satnogs/
│       └── spacetrack/
├── .env.example
├── requirements.txt
└── README.md
```

---

## Security

> [!warning] Protect your keys
> Keep your API keys and tokens private; use a `.env` file and never commit it. Only a hash of each API token is stored, so a lost token cannot be recovered; create a new one. Sharing keys can open doors for attackers to get information. SpaceCA is not responsible for these actions. Take proper precautions and protect your keys :)

User registration (`POST /api/v1/user`) is work in progress: the email verification code described in the contract is not implemented yet.

---

## Data Coverage

SpaceCA does not include rarely accessed data such as Education, Navigation, or older or miscellaneous satellite names. These are available on request via the External Search endpoint.

---

## Glossary

| Term | Meaning |
| --- | --- |
| **GP** | General Perturbations |
| **SupGP** | Supplemental General Perturbations |
| **EOP** | Earth Orientation Parameters |
| **SATCAT** | Satellite Catalog |
| **TLE** | Two-Line Element set, the orbit format the frontend propagates |
| **NORAD ID** | Catalog number that identifies a satellite |

---

## External Sources

| Source | Link | Notes |
| --- | --- | --- |
| Celestrak | https://celestrak.org/ | Groups and search; limited to one download per group every 2 hours |
| SatNOGS | https://db.satnogs.org/api/ | TLE lookup by NORAD ID or name; also used for fresh telemetry on click |
| Space-Track | https://www.space-track.org | Login required (set in `.env`) |
