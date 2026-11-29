from fastapi import FastAPI
from responses.Health import Health
import time

app = FastAPI()
time = time.strftime("%Y-%m-%d %H:%M:%S", time.localtime())


@app.get("/health")
async def HealthEnd():
    return Health(message="System Operation (200 OK)",time=time,  duration="1.2s").getresourcehealth()