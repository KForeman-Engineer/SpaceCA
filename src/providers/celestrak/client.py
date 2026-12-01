import time
import requests
from interface.IResource import IResource
from providers.common import elapsed
from responses.Error import Error
from responses.OK import OK

RESOURCE = "Celestrak Resource"


class Celestrak(IResource):
    URL = "https://celestrak.org/NORAD/elements/gp.php"

    def info(self):
        return {"Name": RESOURCE, "Status": "OK", "Functions": "group, catnr, name (GET)"}

    def fetch(self, group=None, catnr=None, name=None, **kwargs):
        """Fetch GP data for a Celestrak group, a NORAD catalog number or a satellite name."""
        params = {k: v for k, v in (("GROUP", group), ("CATNR", catnr), ("NAME", name)) if v}
        if len(params) != 1:
            return Error(Message="Provide exactly one of group, catnr or name", Location=RESOURCE, status=400)
        params["FORMAT"] = "json"

        start = time.perf_counter()
        try:
            # -- big groups such as `active` (~10k satellites) take a while to generate; a cut-off download still
            # -- counts against Celestrak's once-per-2-hours limit, so be generous with the read timeout
            res = requests.get(self.URL, params=params, timeout=(10, 120))
        except requests.RequestException as e:
            return Error(Message=f"Celestrak unreachable: {type(e).__name__}", Location=RESOURCE,
                         Duration=elapsed(start), status=502)
        if res.status_code != 200:
            detail = " ".join(res.text.split())[:200] if res.status_code == 403 else ""  # -- rate limit explanation
            return Error(Message=f"Celestrak returned {res.status_code} on provided URL" + (f": {detail}" if detail else ""),
                         Location=RESOURCE,
                         Duration=elapsed(start), status=404 if res.status_code == 404 else 502)
        try:
            data = res.json()  # -- "No GP data found" comes back as plain text with status 200
        except ValueError:
            data = []
        if not isinstance(data, list) or not data:
            return Error(Message="Celestrak found no satellites for this request", Location=RESOURCE,
                         Duration=elapsed(start), status=404)
        return OK(Message="URL returned with status code 200", Data=data, Duration=elapsed(start), Resource=RESOURCE)
