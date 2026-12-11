# backend/app/routers/bookings.py
from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from ..auth import get_current_user
from ..database import get_db
from ..models import Booking, Event, User
from ..schemas import BookingOut, BookTicketsRequest

router = APIRouter(prefix="/api", tags=["Bookings"])


def _to_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


@router.post("/events/{event_id}/book", response_model=BookingOut, status_code=status.HTTP_201_CREATED)
def book_tickets(
    event_id: int,
    payload: BookTicketsRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    event = db.query(Event).filter(Event.id == event_id).first()
    if not event:
        raise HTTPException(status_code=404, detail="Event not found")

    if _to_utc(event.date_time) <= datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Cannot book tickets for a past event")

    if payload.tickets > event.seats_available:
        raise HTTPException(status_code=400, detail="Requested tickets exceed available seats")

    event.seats_available -= payload.tickets
    booking = Booking(
        user_id=current_user.id,
        event_id=event.id,
        tickets=payload.tickets,
        total_price=round(event.ticket_price * payload.tickets, 2),
        status="confirmed",
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking


@router.get("/bookings/me", response_model=List[BookingOut])
def my_bookings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(Booking)
        .filter(Booking.user_id == current_user.id)
        .order_by(Booking.booked_at.desc())
        .all()
    )


@router.post("/bookings/{booking_id}/cancel", response_model=BookingOut)
def cancel_booking(
    booking_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")

    if booking.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to cancel this booking")

    if booking.status == "cancelled":
        raise HTTPException(status_code=400, detail="Booking is already cancelled")

    event = db.query(Event).filter(Event.id == booking.event_id).first()
    if event and _to_utc(event.date_time) <= datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Cannot cancel booking after event has started")

    booking.status = "cancelled"
    if event:
        event.seats_available += booking.tickets

    db.commit()
    db.refresh(booking)
    return booking