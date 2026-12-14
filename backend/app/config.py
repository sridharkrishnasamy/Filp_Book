"""
Purpose: Load backend settings, environment variables, directory paths, and upload limits.
Current Status: Complete and verified.
Updated: 2026-12-11
"""

from dataclasses import dataclass, field
import os
from pathlib import Path
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent

load_dotenv(BACKEND_DIR / ".env")


def _parse_origins(raw: str) -> list[str]:
    return [o.strip() for o in raw.split(",") if o.strip()]


@dataclass
class Settings:
    mongo_uri: str = field(default_factory=lambda: os.getenv("MONGO_URI", ""))
    db_name: str = field(default_factory=lambda: os.getenv("DB_NAME", "flipbook"))
    cors_origins: list[str] = field(
        default_factory=lambda: _parse_origins(
            os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
        )
    )
    uploads_dir: Path = field(
        default_factory=lambda: Path(os.getenv("UPLOADS_DIR", str(BACKEND_DIR / "uploads")))
    )
    templates_dir: Path = field(
        default_factory=lambda: Path(
            os.getenv("TEMPLATES_DIR", str(ROOT_DIR / "frontend" / "public" / "templates"))
        )
    )
    assets_dir: Path = field(
        default_factory=lambda: Path(
            os.getenv("ASSETS_DIR", str(ROOT_DIR / "frontend" / "public" / "assets"))
        )
    )
    fontsource_dir: Path = field(
        default_factory=lambda: Path(
            os.getenv("FONTSOURCE_DIR", str(ROOT_DIR / "frontend" / "node_modules" / "@fontsource"))
        )
    )
    frontend_dist_dir: Path = field(
        default_factory=lambda: Path(
            os.getenv("FRONTEND_DIST_DIR", str(ROOT_DIR / "frontend" / "dist"))
        )
    )
    max_upload_file_bytes: int = 20 * 1024 * 1024  # 20 MB per file
    max_image_dim: int = 1600
    max_pdf_pages: int = 60
    auth_secret: str = field(
        default_factory=lambda: os.getenv("AUTH_SECRET", "dev-flipbook-change-secret")
    )
    auth_token_ttl_days: int = field(
        default_factory=lambda: int(os.getenv("AUTH_TOKEN_TTL_DAYS", "30"))
    )
    auth_sriii_username: str = field(
        default_factory=lambda: os.getenv("AUTH_SRIII_USERNAME", "")
    )
    auth_sriii_password: str = field(
        default_factory=lambda: os.getenv("AUTH_SRIII_PASSWORD", "")
    )
    auth_private_username: str = field(
        default_factory=lambda: os.getenv("AUTH_PRIVATE_USERNAME", "")
    )
    auth_private_password: str = field(
        default_factory=lambda: os.getenv("AUTH_PRIVATE_PASSWORD", "")
    )


settings = Settings()
settings.uploads_dir.mkdir(parents=True, exist_ok=True)
