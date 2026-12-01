import time
import pkgutil
import importlib
import providers
from interface.IResource import IResource


class Health():

    def __init__(self, message):
        self.Time = ""
        self.Message = message
        self.Duration = ""
        self.Resources = []

    def getresourcehealth(self):
        """Returns Resource health from each resource inside the providers/ directory which implements IResource"""
        start = time.perf_counter()
        for m in pkgutil.walk_packages(providers.__path__, "providers."):
            if m.name.endswith(".client"):
                importlib.import_module(m.name)
        self.Resources = IResource.getresource()
        self.Time = time.strftime("%Y-%m-%d %H:%M:%S", time.localtime())
        self.Duration = f"{time.perf_counter() - start:.2f}s"
        return self.__dict__
