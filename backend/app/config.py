from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import Optional

class Settings(BaseSettings):
    GEMINI_API_KEY: Optional[str] =("GEMINI_API_KEY")
    DATABASE_URL: str = "sqlite:///./code_reviewer.db"
    PORT: int = 8000
    HOST: str = "0.0.0.0"
    
    # Enable reading from .env file
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

settings = Settings()
