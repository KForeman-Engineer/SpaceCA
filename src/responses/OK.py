import time


class OK():
    def __init__(self, Time=None, Message="", Data=None, Duration="", Resource=""):
        self.Time = Time or time.strftime("%Y-%m-%d %H:%M:%S", time.localtime())
        self.Message = Message
        self.Data = [] if Data is None else Data
        self.Duration = Duration
        self.Resource = Resource

    def to_dict(self) -> dict:
        return {"Time": self.Time, "Message": self.Message, "Data": self.Data,
                "Duration": self.Duration, "Resource": self.Resource}
