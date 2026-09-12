from fastapi import APIRouter

router = APIRouter()


@router.get("/status")
def status():
    return {"implemented": False, "note": "Upcoming liquefaction project pipeline lands in phase 4."}
