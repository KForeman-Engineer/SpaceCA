import time
import json
from interface.IResource import IResource
import pkgutil
import importlib
import resources
class Health():

    def __init__(self, message, duration, time, resources ={}):
        self.Time = time
        self.Message = message
        self.Duration = duration
        self.Resources = resources

    def getresourcehealth(self):
        """Returns Resource health from each resource inside the resource/ direcetory which implements IResource"""
        for m in pkgutil.walk_packages(resources.__path__, "resources."):
            if m.name.endswith(".client"):
                importlib.import_module(m.name)
        self.Resources = IResource.getresource()
        return self.__dict__