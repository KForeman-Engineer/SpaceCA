import time
from urllib.parse import quote
import requests
import config
from interface.IResource import IResource
from providers.common import elapsed
from responses.Error import Error
from responses.OK import OK

RESOURCE = "Space-Track Resource"
LIMIT = 100


class SpaceTrack(IResource):
    LOGIN_URL = "https://www.space-track.org/ajaxauth/login"
    QUERY_URL = "https://www.space-track.org/basicspacedata/query/class/gp"

    def info(self):
        configured = bool(config.SPACETRACK_USER and config.SPACETRACK_PASSWORD)
        return {"Name": RESOURCE, "Status": "OK" if configured else "Not configured (set SPACETRACK_USER/PASSWORD)",
                "Functions": "catnr, name (GET)"}

    def fetch(self, catnr=None, name=None, **kwargs):
        """Fetch GP data from Space-Track for a NORAD catalog number or a satellite name (credentials required)."""
        if bool(catnr) == bool(name):
            return Error(Message="Provide exactly one of catnr or name", Location=RESOURCE, status=400)
        if not (config.SPACETRACK_USER and config.SPACETRACK_PASSWORD):
            return Error(Message="Space-Track credentials are not configured", Location=RESOURCE, status=503)
        criteria = f"NORAD_CAT_ID/{int(catnr)}" if catnr else f"OBJECT_NAME/~~{quote(name, safe='')}"
        start = time.perf_counter()
        try:
            with requests.Session() as session:
                login = session.post(self.LOGIN_URL, timeout=15, data={
                    "identity": config.SPACETRACK_USER, "password": config.SPACETRACK_PASSWORD})
                if login.status_code != 200 or "Failed" in login.text:
                    return Error(Message="Space-Track login failed", Location=RESOURCE,
                                 Duration=elapsed(start), status=502)
                res = session.get(f"{self.QUERY_URL}/{criteria}/orderby/NORAD_CAT_ID/limit/{LIMIT}/format/json",
                                  timeout=30)
            data = res.json() if res.status_code == 200 else None
        except (requests.RequestException, ValueError) as e:
            return Error(Message=f"Space-Track request failed: {type(e).__name__}", Location=RESOURCE,
                         Duration=elapsed(start), status=502)
        if data is None:
            return Error(Message=f"Space-Track returned {res.status_code}", Location=RESOURCE,
                         Duration=elapsed(start), status=502)
        if not isinstance(data, list) or not data:
            return Error(Message="Space-Track found no satellites for this request", Location=RESOURCE,
                         Duration=elapsed(start), status=404)
        return OK(Message="Space-Track returned GP data", Data=data, Duration=elapsed(start), Resource=RESOURCE)
