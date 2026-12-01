import time


class Error():
    def __init__(self, Time=None, Message="", Location="", Duration="", status=500):
        self.Time = Time or time.strftime("%Y-%m-%d %H:%M:%S", time.localtime())
        self.Message = Message
        self.Location = Location
        self.Duration = Duration
        self.status = status  # -- HTTP status, not part of the response body

    def to_dict(self) -> dict:
        return {"Time": self.Time, "Message": self.Message,
                "Location": self.Location, "Duration": self.Duration}
