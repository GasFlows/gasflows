import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.db import init_db
from app.routers import charter_rates, companies, equilibrium, fleet, freight, map as map_router, market, news, overview, projects, storage, terminals, trade, vessel_values
from app.scheduler import start_scheduler, stop_scheduler
from app.sources.ais import ingestor as ais_ingestor

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    start_scheduler()
    ais_task = asyncio.create_task(ais_ingestor.run())
    yield
    ais_ingestor.stop()
    ais_task.cancel()
    stop_scheduler()


app = FastAPI(title="GasFlows LNG Dashboard API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # dashboard is read-only/public; tighten to your embed domain in production
    allow_methods=["GET"],
    allow_headers=["*"],
)

app.include_router(overview.router, prefix="/api/overview", tags=["overview"])
app.include_router(storage.router, prefix="/api/storage", tags=["storage"])
app.include_router(trade.router, prefix="/api/trade", tags=["trade"])
app.include_router(terminals.router, prefix="/api/terminals", tags=["terminals"])
app.include_router(projects.router, prefix="/api/projects", tags=["projects"])
app.include_router(freight.router, prefix="/api/freight", tags=["freight"])
app.include_router(companies.router, prefix="/api/companies", tags=["companies"])
app.include_router(charter_rates.router, prefix="/api/charter-rates", tags=["charter-rates"])
app.include_router(vessel_values.router, prefix="/api/vessel-values", tags=["vessel-values"])
app.include_router(map_router.router, prefix="/api/map", tags=["map"])
app.include_router(market.router, prefix="/api/market", tags=["market"])
app.include_router(news.router, prefix="/api/news", tags=["news"])
app.include_router(fleet.router, prefix="/api/fleet", tags=["fleet"])
app.include_router(equilibrium.router, prefix="/api/equilibrium", tags=["equilibrium"])


@app.get("/api/health")
def health():
    return {"status": "ok"}
