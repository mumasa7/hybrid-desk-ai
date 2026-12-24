import logging
import threading
import time
from pathlib import Path
from typing import Set

from watchdog.events import FileSystemEvent, FileSystemEventHandler
from watchdog.observers import Observer

from app.agents.orchestrator import run_hybrid_pipeline
from app.core.config import settings
from app.core.database import SessionLocal

logger = logging.getLogger("hybriddesk.watcher")

SUPPORTED_EXTENSIONS = {".csv", ".xlsx", ".xls", ".pdf"}


def _infer_scenario(filename: str) -> str:
    lower = filename.lower()
    if "triwulan" in lower or "skenario_b" in lower:
        return "B_TRIWULAN"
    if "tahunan" in lower or "skenario_c" in lower:
        return "C_TAHUNAN"
    return "A_BULANAN"


class IncomingFileHandler(FileSystemEventHandler):
    def __init__(self) -> None:
        super().__init__()
        self._seen: Set[str] = set()
        self._lock = threading.Lock()

    def on_created(self, event: FileSystemEvent) -> None:
        if event.is_directory:
            return
        file_path = Path(str(event.src_path))
        if file_path.suffix.lower() not in SUPPORTED_EXTENSIONS:
            return
        if file_path.name.startswith("."):
            return

        with self._lock:
            key = f"{file_path.name}:{time.time() // 5}"
            if key in self._seen:
                return
            self._seen.add(key)

        threading.Thread(target=self._process_file, args=(file_path,), daemon=True).start()

    def _process_file(self, file_path: Path) -> None:
        # Tunggu sebentar agar penulisan file selesai
        time.sleep(0.8)
        if not file_path.exists():
            return

        scenario = _infer_scenario(file_path.name)
        db = SessionLocal()
        try:
            logger.info("Agentic Sensing mendeteksi berkas baru: %s (%s)", file_path.name, scenario)
            run_hybrid_pipeline(db=db, source_file=file_path.name, scenario_type=scenario)
        except Exception as exc:
            logger.exception("Gagal memproses berkas otomatis %s: %s", file_path.name, exc)
        finally:
            db.close()


class SensingWatcherService:
    def __init__(self) -> None:
        self._observer: Observer | None = None
        self.running: bool = False

    def start(self) -> None:
        if self.running:
            return
        watch_dir = Path(settings.data_incoming_dir)
        watch_dir.mkdir(parents=True, exist_ok=True)
        observer = Observer()
        observer.schedule(IncomingFileHandler(), str(watch_dir), recursive=False)
        observer.start()
        self._observer = observer
        self.running = True
        logger.info("File watcher aktif memantau %s", watch_dir.resolve())

    def stop(self) -> None:
        if not self._observer:
            return
        self._observer.stop()
        self._observer.join(timeout=3)
        self._observer = None
        self.running = False
        logger.info("File watcher dihentikan.")


watcher_service = SensingWatcherService()
