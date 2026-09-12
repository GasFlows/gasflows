from fastapi import APIRouter

router = APIRouter()


@router.get("/status")
def status():
    return {"implemented": False, "note": "Analyst overview rollup lands after phases 2-5 are in place."}
