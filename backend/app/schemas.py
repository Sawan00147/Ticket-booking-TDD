from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field, StrictInt


class UserRegister(BaseModel):
    name: str = Field(..., min_length=1)
    email: EmailStr
    password: str = Field(..., min_length=6)
    role: Literal["user", "admin"] = "user"


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str
    name: str


class EventCreate(BaseModel):
    event_code: str = Field(..., min_length=1)
    name: str = Field(..., min_length=1)
    venue: str = Field(..., min_length=1)
    category: str = Field(..., min_length=1)
    date_time: datetime
    ticket_price: float = Field(..., ge=0)
    seats_available: StrictInt = Field(..., ge=0)


class EventUpdate(BaseModel):
    event_code: Optional[str] = None
    name: Optional[str] = None
    venue: Optional[str] = None
    category: Optional[str] = None
    date_time: Optional[datetime] = None
    ticket_price: Optional[float] = Field(default=None, ge=0)
    seats_available: Optional[StrictInt] = Field(default=None, ge=0)


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    event_code: str
    name: str
    venue: str
    category: str
    date_time: datetime
    ticket_price: float
    seats_available: int
    
class BookTicketsRequest(BaseModel):
    tickets: StrictInt = Field(..., ge=1)


class AddSeatsRequest(BaseModel):
    seats: StrictInt = Field(..., ge=1)


class BookingOut(BaseModel):
    id: int
    user_id: int
    event_id: int
    tickets: int
    total_price: float
    booked_at: datetime
    status: str

    class Config:
        from_attributes = True