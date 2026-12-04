"""
User Schemas - Pydantic models for user endpoints
"""

import re
from pydantic import BaseModel, EmailStr, Field, validator
from typing import Dict, List, Optional, Any
from datetime import datetime

class UserProfileUpdate(BaseModel):
    first_name: Optional[str] = Field(None, max_length=255)
    last_name: Optional[str] = Field(None, max_length=255)
    phone: Optional[str] = Field(None, max_length=20)
    description: Optional[str] = None
    designation: Optional[str] = Field(None, max_length=255)
    address: Optional[str] = None
    city: Optional[str] = Field(None, max_length=100)
    state: Optional[str] = Field(None, max_length=100)
    country: Optional[str] = Field(None, max_length=100)
    postal_code: Optional[str] = Field(None, max_length=20)
    profile_photo: Optional[str] = Field(None, max_length=255)
    cover_photo: Optional[str] = Field(None, max_length=255)
    facebook: Optional[str] = Field(None, max_length=255)
    twitter: Optional[str] = Field(None, max_length=255)
    linkedin: Optional[str] = Field(None, max_length=255)
    website: Optional[str] = Field(None, max_length=255)

    @validator('phone')
    def validate_phone(cls, v):
        if v is None:
            return v
        v = v.strip()
        if v and len(v) < 10:
            raise ValueError('Phone number must be at least 10 digits')
        return v

    @validator('facebook', 'twitter', 'linkedin', 'website')
    def validate_link_scheme(cls, v):
        # These render as <a href> on public profiles: refuse javascript:,
        # data: etc. Browsers ignore tabs/newlines/control chars in a scheme,
        # so strip them before checking. Bare domains (no scheme) are fine.
        if v:
            probe = re.sub(r'[\x00-\x20]', '', v).lower()
            m = re.match(r'^([a-z][a-z0-9+.\-]*):', probe)
            if m and m.group(1) not in ('http', 'https'):
                raise ValueError('Links must start with http:// or https://')
        return v

class UserProfileResponse(BaseModel):
    id: int
    username: str
    email: str
    display_name: str
    role: str
    status: str
    first_name: str
    last_name: str
    phone: str
    description: str
    designation: str
    address: str
    city: str
    state: str
    country: str
    postal_code: str
    profile_photo: str
    cover_photo: str
    facebook: str
    twitter: str
    linkedin: str
    website: str
    joined_date: datetime

class InstructorApplicationRequest(BaseModel):
    bio: str
    expertise: List[str]
    experience: str
    education: List[Dict[str, str]]
    certifications: List[Dict[str, str]]
    social_links: Optional[Dict[str, str]] = None

    @validator('bio')
    def validate_bio(cls, v):
        if len(v) < 100:
            raise ValueError('Bio must be at least 100 characters')
        return v

    @validator('expertise')
    def validate_expertise(cls, v):
        if len(v) < 1:
            raise ValueError('At least one area of expertise is required')
        return v

class InstructorProfileResponse(BaseModel):
    id: int
    user_id: int
    bio: str
    expertise: List[str]
    experience: str
    education: List[Dict[str, str]]
    certifications: List[Dict[str, str]]
    social_links: Dict[str, str]
    status: str
    rating: Optional[float]
    total_students: int
    total_courses: int
    created_at: datetime

class UserStatsResponse(BaseModel):
    role: str
    # Student stats
    enrolled_courses: Optional[int] = None
    completed_courses: Optional[int] = None
    in_progress_courses: Optional[int] = None
    certificates_earned: Optional[int] = None
    total_learning_time: Optional[int] = None
    # Instructor stats
    total_courses: Optional[int] = None
    published_courses: Optional[int] = None
    draft_courses: Optional[int] = None
    total_students: Optional[int] = None
    total_revenue: Optional[float] = None
    # Admin stats
    total_users: Optional[int] = None
    total_enrollments: Optional[int] = None
    active_users: Optional[int] = None