
## Overview

SpaceCA is an API designed to access external satellite tracking sources and unite them into one easy-to-use RESTful API.

| | |
| --- | --- |
| **Purpose** | To allow access to external sources via a simple RESTful API |
| **Base URL** | `http://localhost:8080/api/v1` |
| **Version** | `0.1 (Mercury)` |

---

## Authentication

SpaceCA uses a token system. How you get a token depends on where the API is running.

| Environment | How tokens are created | Expiry |
| --- | --- | --- |
| **Local** | Run `python main.py --token` from `src/` on your local machine | Do not expire by default |
| **Deployed** | Created for a registered user after login | Renewed based on user preference (default: one week) |

### Sending the Token

Include the token in the `Authorization` header using the `Bearer` scheme with each request:

```
Authorization: Bearer <token>
```

This simplifies the process: instead of sending it as an argument each time, you can build it right into the request.

---

## Endpoints

#### API Endpoints
All API Data endpoints use `GET`. Users endpoints contain a POST method for adding a user

| Method | Path                              | Purpose                             | Auth  |
| :----: | --------------------------------- | ----------------------------------- | :---: |
|  GET   | `/api/v1/external/search?<query>` | Search external resources if needed | token |
|  GET   | `/api/v1/internal/search?<query>` | Search internal DB for satellites   | token |
|  GET   | `/api/v1/satellite/tele?<name>`   | Gets telemetry from support sources | token |
|  GET   | `/api/v1/satellite?<group>`       | Gets all satellites in the group    | token |
|  GET   | `/api/v1/health`                  | Gets health status for the API      |  N/A  |
#### User Endpoints (WIP)
User Endpoints use a POST and a GET method for user authentication and login

| Method | Path           | Purpose                                | Auth        |
| ------ | -------------- | -------------------------------------- | ----------- |
| POST   | `/api/v1/user` | Register a new user (account creation) | code        |
| GET    | `/api/v1/user` | Gets a User based on login information | code, token |


>[!info]
>User endpoints are the only endpoints with a POST action. login auth sends a code to the users email account that was used as extra security. This code is only used for auth on login and account creation
### Resources

- **`external` / `internal`**: search resources. Users can search external sources or the internal database as needed.
- **`satellite`**: endpoints for groups and telemetry.
- **`health`**: API health status.

### Default Endpoint

The API defaults to `/api/v1/satellite?active`, where `active` is a `<group>` value. It returns all active satellites.

### Supported Types

SpaceCA supports almost all the groups and query options that our external sources provide.

| Parameter | Supported values |
| --- | --- |
| `<query>` | Name, NORAD ID, CATNR |
| `<group>` | active, stations, visual, weather, science, other, last-30-days |

> [!info] More groups
> Celestrak supports far more groups, and SpaceCA can support them too since Celestrak is our external provider (https://celestrak.org/).

---

## Responses

SpaceCA uses a consistent response format for OK (`200`) and error (`400`, `401`, `403`, `404`, `500`) messages. This makes developing for SpaceCA easier and more predictable.

### OK Response

Returned with status `200`.

```json
{
  "Time": "11/27/26:12:00AM",
  "Message": "Operation Successful",
  "Data": [],
  "Duration": "2.3s",
  "Resource": "Database"
}
```

| Field | Usage |
| --- | --- |
| `Time` | Used for logging to tell the time of an operation |
| `Message` | Friendly, readable message useful for system state |
| `Data` | A JSON list of satellites, each with the same fields. Holds each satellite's name and TLE (for propagation) as provided by the source providers. See [[#Data Sample]] |
| `Duration` | How long the operation took to complete |
| `Resource` | Which resource was utilized; good for debugging |

> [!info] Health response
> The health response is the same as the OK response with one difference: `Resource` is updated to include messages from all services/resources, showing their health. Data is also excluded from health as it is not needed

### Data Sample

`Data` is a JSON list of satellites, each with the same fields. Below is a simulated OK response (list shortened to one satellite, STARLINK-1350, for brevity). Each satellite holds its name and TLE elements as provided by the source.

```json
{
  "Time": "11/27/26:12:00AM",
  "Message": "Operation Successful",
  "Data": [
    {
      "OBJECT_NAME": "STARLINK-1350",
      "OBJECT_ID": "2020-025E",
      "EPOCH": "2026-11-27T23:21:13.887360",
      "MEAN_MOTION": 15.47151758,
      "ECCENTRICITY": 0.00028292,
      "INCLINATION": 53.0661,
      "RA_OF_ASC_NODE": 228.0722,
      "ARG_OF_PERICENTER": 115.8325,
      "MEAN_ANOMALY": 244.2974,
      "EPHEMERIS_TYPE": 0,
      "CLASSIFICATION_TYPE": "U",
      "NORAD_CAT_ID": 45535,
      "ELEMENT_SET_NO": 999,
      "REV_AT_EPOCH": 36674,
      "BSTAR": 0.00014900322,
      "MEAN_MOTION_DOT": 7.256e-5,
      "MEAN_MOTION_DDOT": 0
    }
  ],
  "Duration": "2.3s",
  "Resource": "Database"
}
```

| Field | Type | Description |
| --- | --- | --- |
| `OBJECT_NAME` | string | Satellite name |
| `OBJECT_ID` | string | International designator |
| `EPOCH` | string | Time the element set applies to (ISO 8601) |
| `MEAN_MOTION` | number | Orbits per day |
| `ECCENTRICITY` | number | Orbit shape |
| `INCLINATION` | number | Orbital inclination (degrees) |
| `RA_OF_ASC_NODE` | number | Right ascension of the ascending node (degrees) |
| `ARG_OF_PERICENTER` | number | Argument of pericenter (degrees) |
| `MEAN_ANOMALY` | number | Mean anomaly (degrees) |
| `EPHEMERIS_TYPE` | number | Ephemeris type |
| `CLASSIFICATION_TYPE` | string | Classification (`U` = unclassified) |
| `NORAD_CAT_ID` | number | NORAD catalog ID |
| `ELEMENT_SET_NO` | number | Element set number |
| `REV_AT_EPOCH` | number | Revolution number at epoch |
| `BSTAR` | number | Drag term |
| `MEAN_MOTION_DOT` | number | First derivative of mean motion |
| `MEAN_MOTION_DDOT` | number | Second derivative of mean motion |

> [!info] No results
> If nothing is found in any resource, SpaceCA returns an [[#Error Response]] instead of an empty `Data` list.

### Error Response

Returned with status `400`, `401`, `403`, `404` or `500`.

```json
{
  "Time": "11/27/26:12:00AM",
  "Message": "System Degraded (No External resources)",
  "Location": "Resourceloader",
  "Duration": "1.2s"
}
```

| Field      | Usage                                              |
| ---------- | -------------------------------------------------- |
| `Time`     | Used for logging to tell the time of an operation  |
| `Message`  | Friendly, readable message useful for system state |
| `Location` | Physical file the error was generated from         |
| `Duration` | How long the operation took to complete            |

> [!info] OK vs. error responses
> Error responses differ from OK responses because they include the location of the error. Error responses typically do not include data.

---

## Limits

### Rates

SpaceCA has a dynamic rate limit based on the specific data being accessed. Overall, around 1 request every 2 hrs is the default for most scenarios.

These limits are provided by Celestrak. Failure to abide by them can cause an IP ban, so SpaceCA follows them strictly.

| Update period | Rate limit |
| --- | --- |
| 2 hr (GP: General Perturbations, SupGP: Supplemental GP) | 1 request per 2 hr period |
| 24 hr (EOP: Earth Orientation Parameters, SATCAT: Satellite Catalog) | 1 request per 24 hr period |
| 3 hr (Weather) | 1 request per 3 hr period |

> [!info] Other resources
> Not every resource has these exact limits. When adding a resource to the API, read about its rates and configure it to follow them if they are strictly enforced.

---

## Changelog

Changes to this file are documented here.

|     Version     |     Date     | Change                             |
| :-------------: | :----------: | ---------------------------------- |
| `0.1 (Mercury)` | `11/28/2026` | Built out API-Contract for SpaceCA |
