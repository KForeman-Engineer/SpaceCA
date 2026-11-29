# SpaceCA

> [!abstract] Quick Nav
> [[#Folder Structure]] · [[#Security]] · [[#Data Coverage]] · [[#Glossary]] · [[#External Sources]] · [[#Related Docs]]

---

## Folder Structure

SpaceCA's folder structure is designed to be simple to navigate and to make adding features easy without digging through complex subdirectories. Below is the structure for V0.1 `Mercury`.

```text
SpaceCA/
├── .github/
│   └── workflows/
│       └── ci.yml
├── docs/
│   ├── API-Contract.md
│   └── Database-Schema.md
├── data/                  # git-ignored runtime database file
├── tests/                 # test client and automated tests
│   ├── unit/
│   └── integration/
├── src/                   # all API code
│   ├── main.py            # entry point creates app, registers resources & routes
│   ├── config.py          # loads .env settings in one place
│   ├── db/                # database session, models and routes
│   │   ├── session.py
│   │   ├── models.py
│   │   ├── queries.py
│   │   └── routes.py
│   ├── responses/         # shared HTTP responses (200, 401, 403, 404, 500) 
│   ├── interface/         # resource interface; used in main for /health
│   ├── resources/         # external sources, each with its own client and routes
│   │   ├── celestrak/
│   │   │   ├── client.py
│   │   │   └── routes.py
│   │   ├── satnogs/
│   │   │   ├── client.py
│   │   │   └── routes.py
│   │   └── spacetrack/
│   │       ├── client.py
│   │       └── routes.py
│   └── auth/              # tokens and user email verification
│       ├── tokens.py
│       └── verification.py
├── .env.example
├── .gitignore
├── README.md
└── requirements.txt
```

As shown above, the API is designed to be simple and easy to follow. All API code lives under `src/`, and the layout is kept shallow to stay easy to navigate.

---

## Security

> [!warning] Protect your keys
> Keep your API keys private; consider using a `.env` file. Sharing API keys can open doors for attackers to get information. SpaceCA is not responsible for these actions. Take proper precautions and protect your keys :)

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

---

## External Sources

| Source | Link | Notes |
| --- | --- | --- |
| Celestrak | https://celestrak.org/ | |
| SatNOGS | https://db.satnogs.org/api/ | Login required for telemetry |
| Space-Track | https://www.space-track.org | Login required |

---

## Related Docs

- [[SpaceCA API-Contract]]
- [[SpaceCA Database Schema]]
- [[SpaceCA Progress Tracker]]
