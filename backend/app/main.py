import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.db import init_db
from app.routers import charter_rates, companies, equilibrium, fleet, fleet_deployment, freight, map as map_router, market, news, overview, ports, projects, route_calculator, storage, terminals, trade, vessel_values
from app.scheduler import get_job_statuses, start_scheduler, stop_scheduler
from app.sources.ais import ingestor as ais_ingestor

# Without this, the root logger has no handler and Python's logging module
# falls back to logging.lastResort - a handler hardcoded to WARNING, which
# silently drops every logger.info() call in this codebase (ingest counts,
# scheduler job results, the UPI tracker, etc.) everywhere they're used.
# force=True wins over any handler a host's process manager (or uvicorn)
# might already have attached to root by this point.
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    force=True,
)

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
    allow_methods=["GET", "POST"],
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
app.include_router(ports.router, prefix="/api/ports", tags=["ports"])
app.include_router(route_calculator.router, prefix="/api/route-calculator", tags=["route-calculator"])
app.include_router(fleet_deployment.router, prefix="/api/fleet-deployment", tags=["fleet-deployment"])


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/debug/scheduler")
def scheduler_status():
    """Temporary diagnostic while chasing why some ingest jobs produce no
    data on the deployed host - see app/scheduler.py's get_job_statuses."""
    return {"jobs": get_job_statuses()}
