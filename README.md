# TicketHub - Event Ticket Booking System

A full-stack Event Ticket Booking System built with **FastAPI** and **SQLite** on the backend, and **React + Vite + Tailwind CSS** on the frontend.

## Features
- **Authentication & RBAC:** User registration, JWT login, and role-based access (`user` and `admin`).
- **Event Browsing & Filtering:** View upcoming events and filter by event name, venue, category (`concert`, `conference`, `sports`, `theatre`), date range, and price range.
- **Ticket Booking & Cancellation:** Book tickets with seat validation and automatic total price calculation, view a booking confirmation modal popup, and cancel bookings before event start with automatic seat restoration.
- **Notifications & Activity Feed:** Track booking confirmations, cancellations, and admin event updates in real time.
- **Admin Control Panel:** Create, update, and delete events, and release additional seats.

## Project Structure
- `backend/`: FastAPI application, SQLAlchemy models/database, auth/events/bookings routers, and `pytest` test suite.
- `frontend/`: React + Vite + Tailwind CSS single-page application.
- `prompts/`: Unedited/unabridged AI chat history for this assignment.

## Setup and Run Instructions

### 1. Backend (FastAPI)
From `backend`:
- Install dependencies: `.\.venv\Scripts\python.exe -m pip install -r requirements.txt`
- Start server: `.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload`
- Runs at `http://127.0.0.1:8000` (Swagger docs at `http://127.0.0.1:8000/docs`).

### 2. Frontend (React + Vite + Tailwind CSS)
From `frontend`:
- Install dependencies: `npm.cmd install`
- Start dev server: `npm.cmd run dev`
- Runs at `http://localhost:5173`.

## Test Report (`pytest`)
Run backend tests from `backend`:
`.\.venv\Scripts\python.exe -m pytest -v`

- `test_duplicate_event_code_rejected` - **PASSED**
- `test_booking_decreases_seats_and_calculates_total_price` - **PASSED**
- `test_reject_invalid_ticket_counts_and_past_events` - **PASSED**
- `test_cancel_booking_owner_only_and_no_double_cancel` - **PASSED**

**Summary:** `4 passed`

## My AI Usage
- **AI Tool Used:** Gemini (conversational coding assistant).
- **How AI Was Used:** Used to scaffold the FastAPI + SQLAlchemy backend, write `pytest` test cases, build and style the React + Tailwind CSS frontend (`src/App.jsx` and `src/index.css`), resolve PowerShell and Git setup steps, and structure this `README.md`.
- **Impact on Workflow & Verification:** Accelerated boilerplate setup and debugging, while all changes were reviewed, executed locally, and verified with `pytest` and browser testing across `127.0.0.1:8000` and `localhost:5173`.
