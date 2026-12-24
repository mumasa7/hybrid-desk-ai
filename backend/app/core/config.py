from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "HybridDesk AI — Ekosistem AI Hibrida"
    database_url: str = "sqlite:///./data/hybriddesk.db"

    # Zona Lokal (default ringan / CPU-only)
    enable_file_watcher: bool = True
    enable_presidio_ner: bool = False
    enable_local_slm: bool = False
    ollama_base_url: str = "http://ollama:11434"
    ollama_model: str = "qwen2.5:1.5b"
    hash_salt: str = "change-me-in-production"

    # Zona Cloud (hanya menerima agregat anonim)
    cloud_llm_provider: str = "mock"  # mock | openai | gemini
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"

    # Direktori data
    data_incoming_dir: str = "./data/incoming"
    data_uploaded_dir: str = "./data/uploaded"
    data_processed_dir: str = "./data/processed"
    data_outputs_dir: str = "./data/outputs"


settings = Settings()
