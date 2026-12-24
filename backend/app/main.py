from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.agents.file_watcher import watcher_service
from app.api.routes_hitl import router as hitl_router
from app.api.routes_jobs import router as jobs_router
from app.core.config import settings
from app.core.database import init_db


@asynccontextmanager
async def lifespan(app: FastAPI):
    Path(settings.data_incoming_dir).mkdir(parents=True, exist_ok=True)
    Path(settings.data_uploaded_dir).mkdir(parents=True, exist_ok=True)
    Path(settings.data_processed_dir).mkdir(parents=True, exist_ok=True)
    Path(settings.data_outputs_dir).mkdir(parents=True, exist_ok=True)
    init_db()
    if settings.enable_file_watcher:
        watcher_service.start()
    yield
    watcher_service.stop()


app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(jobs_router)
app.include_router(hitl_router)


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "mode": "lightweight-local",
        "watcher_running": watcher_service.running,
        "enable_presidio_ner": settings.enable_presidio_ner,
        "enable_local_slm": settings.enable_local_slm,
        "cloud_llm_provider": settings.cloud_llm_provider,
    }
