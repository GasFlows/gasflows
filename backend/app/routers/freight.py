from fastapi import APIRouter

router = APIRouter()


@router.get("/status")
def status():
    return {"implemented": False, "note": "Freight fundamentals index lands in phase 5."}
