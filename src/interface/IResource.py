from abc import abstractmethod
from responses.OK import OK
from responses.Error import Error
class IResource():
    # -- Shared Instance list of all instances
    instances = []
    resourcedict = []

    def __init_subclass__(cls):
        super().__init_subclass__() # --Calls main constructor then subclasses inherited
        cls.instances.append(cls) # -- Appends any classes using IResource
        
    @abstractmethod
    def info(self) -> dict:
        """This Method is used in the Health endpoint to gather information regarding a resource"""
        pass

    @abstractmethod
    def fetch(self, **kwargs) -> OK | Error:
        """This Method gathers fetch Data based on the API-Contract because many Resources can have diffrenet argument types\n
        INPUT: Argument supported by the resource being accessed\n
        OUTPUT: Data returned from the resource"""
        pass

    @classmethod
    def getresource(cls) -> dict:
        return [sub().info() for sub in cls.instances]

