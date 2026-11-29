from interface.IResource import IResource

class Celestrak(IResource):
    def __init__(self):
        super().__init__()

    def info(self):
        # print("Called here!");
        return {"Name" : "Celestrak Resource", "Status" : "WIP", "Functions" : "4 Method (GET)"}

    def fetch(**kwargs):
        return super().fetch()