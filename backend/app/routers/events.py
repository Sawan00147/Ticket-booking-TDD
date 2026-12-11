# backend/app/routers/events.py
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from ..auth import get_current_user, require_admin
from ..database import get_db
from ..models import Event, User
from ..schemas import AddSeatsRequest, EventCreate, EventOut, EventUpdate

router = APIRouter(prefix="/api/events", tags=["Events"])


def _to_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


@router.post("", response_model=EventOut, status_code=status.HTTP_201_CREATED)
def create_event(
    payload: EventCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    if db.query(Event).filter(Event.event_code == payload.event_code).first():
        raise HTTPException(status_code=400, detail="Duplicate event_code is not allowed")
    event = Event(**payload.model_dump())
    db.add(event)
    db.commit()
    db.refresh(event)
    return event


@router.get("", response_model=List[EventOut])
def list_upcoming_events(
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    now = datetime.now(timezone.utc)
    events = db.query(Event).order_by(Event.date_time.asc()).all()
    return [e for e in events if _to_utc(e.date_time) > now]


@router.get("/search", response_model=List[EventOut])
def search_events(
    name: Optional[str] = None,
    venue: Optional[str] = None,
    category: Optional[str] = None,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    min_price: Optional[float] = None,
    max_price: Optional[float] = None,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    query = db.query(Event)
    if name:
        query = query.filter(Event.name.ilike(f"%{name}%"))
    if venue:
        query = query.filter(Event.venue.ilike(f"%{venue}%"))
    if category:
        query = query.filter(Event.category.ilike(f"%{category}%"))
    if min_price is not None:
        query = query.filter(Event.ticket_price >= min_price)
    if max_price is not None:
        query = query.filter(Event.ticket_price <= max_price)

    results = query.order_by(Event.date_time.asc()).all()
    if start_date:
        results = [e for e in results if _to_utc(e.date_time) >= _to_utc(start_date)]
    if end_date:
        results = [e for e in results if _to_utc(e.date_time) <= _to_utc(end_date)]
    return results


@router.put("/{event_id}", response_model=EventOut)
def update_event(
    event_id: int,
    payload: EventUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    event = db.query(Event).filter(Event.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")

    updates = payload.model_dump(exclude_unset=True)
    if "event_code" in updates and updates["event_code"] != event.event_code:
        dup = db.query(Event).filter(Event.event_code == updates["event_code"]).first()
        if dup:
            raise HTTPException(status_code=400, detail="Duplicate event_code is not allowed")

    for k, v in updates.items():
        setattr(event, k, v)
    db.commit()
    db.refresh(event)
    return event


@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event(
    event_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    event = db.query(Event).filter(Event.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    db.delete(event)
    db.commit()


@router.post("/{event_id}/add-seats", response_model=EventOut)
def add_seats(
    event_id: int,
    payload: AddSeatsRequest,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    event = db.query(Event).filter(Event.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")
    event.seats_available += payload.seats
    db.commit()
    db.refresh(event)
    return event