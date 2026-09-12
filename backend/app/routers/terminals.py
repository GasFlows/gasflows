from fastapi import APIRouter

router = APIRouter()


@router.get("/status")
def status():
    return {"implemented": False, "note": "Liquefaction/regasification terminal data lands in phase 4."}
