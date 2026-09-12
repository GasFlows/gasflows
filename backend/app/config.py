import os
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")

GIE_API_KEY = os.getenv("GIE_API_KEY", "")
EIA_API_KEY = os.getenv("EIA_API_KEY", "")
COMTRADE_API_KEY = os.getenv("COMTRADE_API_KEY", "")
AIS_API_KEY = os.getenv("AIS_API_KEY", "")

DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{BACKEND_DIR / 'gasflows.db'}")
