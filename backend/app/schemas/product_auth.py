from typing import Optional

from pydantic import BaseModel, Field

from app.schemas.auth import LoginRequest


class CampusLoginRequest(LoginRequest):
    institution_slug: Optional[str] = Field(default=None, max_length=100)


class CampusSignupRequest(BaseModel):
    token: str = Field(min_length=20, max_length=2000)
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=128)


class SessionRequest(BaseModel):
    refresh_token: Optional[str] = None
