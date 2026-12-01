import time
import requests
from interface.IResource import IResource
from providers.common import elapsed, parse_tle
from responses.Error import Error
from responses.OK import OK

RESOURCE = "SatNOGS Resource"
MAX_NAME_MATCHES = 5  # -- one TLE request per match, keep the fan-out small


class satnogs(IResource):
    URL = "https://db.satnogs.org/api"

    def info(self):
        return {"Name": RESOURCE, "Status": "OK", "Functions": "tle by catnr or name (GET)"}

    def _get(self, path, params):
        res = requests.get(f"{self.URL}/{path}/", params={**params, "format": "json"}, timeout=15)
        res.raise_for_status()
        return res.json()

    def fetch(self, catnr=None, name=None, **kwargs):
        """Fetch the latest TLE(s) from SatNOGS DB for a NORAD catalog number or a satellite name.
        Data is returned as raw records (satellite fields already parsed from the TLE)."""
        if bool(catnr) == bool(name):
            return Error(Message="Provide exactly one of catnr or name", Location=RESOURCE, status=400)
        start = time.perf_counter()
        try:
            if name:
                found = self._get("satellites", {"search": name})
                ids = [s["norad_cat_id"] for s in found if s.get("norad_cat_id")][:MAX_NAME_MATCHES]
            else:
                ids = [int(catnr)]
            tles = [t for i in ids for t in self._get("tle", {"norad_cat_id": i})]
        except (requests.RequestException, ValueError, KeyError, TypeError) as e:
            return Error(Message=f"SatNOGS request failed: {type(e).__name__}", Location=RESOURCE,
                         Duration=elapsed(start), status=502)
        sats = [s for s in (parse_tle(t.get("tle0", ""), t.get("tle1", ""), t.get("tle2", "")) for t in tles) if s]
        if not sats:
            return Error(Message="SatNOGS found no TLE for this request", Location=RESOURCE,
                         Duration=elapsed(start), status=404)
        return OK(Message="SatNOGS returned TLE data", Data=sats, Duration=elapsed(start), Resource=RESOURCE)
