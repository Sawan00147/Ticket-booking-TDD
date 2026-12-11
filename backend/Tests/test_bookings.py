from datetime import datetime, timedelta, timezone


def register_and_login(client, email, password, role="user"):
    client.post(
        "/api/auth/register",
        json={"name": "Test User", "email": email, "password": password, "role": role},
    )
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    return res.json()["access_token"]


def create_sample_event(client, admin_token, code="EVT-101", seats=10, hours_from_now=24):
    event_time = (datetime.now(timezone.utc) + timedelta(hours=hours_from_now)).isoformat()
    return client.post(
        "/api/events",
        headers={"Authorization": f"Bearer {admin_token}"},
        json={
            "event_code": code,
            "name": "Tech Summit 2026",
            "venue": "Auditorium A",
            "category": "conference",
            "date_time": event_time,
            "ticket_price": 500.0,
            "seats_available": seats,
        },
    )


def test_duplicate_event_code_rejected(client):
    admin_token = register_and_login(client, "admin@test.com", "Pass@123", role="admin")
    res1 = create_sample_event(client, admin_token, code="UNIQ-01")
    assert res1.status_code == 201

    res2 = create_sample_event(client, admin_token, code="UNIQ-01")
    assert res2.status_code == 400
    assert "event_code" in res2.json()["detail"].lower()


def test_booking_decreases_seats_and_calculates_total_price(client):
    admin_token = register_and_login(client, "admin@test.com", "Pass@123", role="admin")
    user_token = register_and_login(client, "user@test.com", "Pass@123", role="user")

    event = create_sample_event(client, admin_token, code="CON-01", seats=10).json()

    book_res = client.post(
        f"/api/events/{event['id']}/book",
        headers={"Authorization": f"Bearer {user_token}"},
        json={"tickets": 3},
    )
    assert book_res.status_code == 201
    booking = book_res.json()
    assert booking["tickets"] == 3
    assert booking["total_price"] == 1500.0
    assert booking["status"] == "confirmed"

    events_res = client.get(
        "/api/events", headers={"Authorization": f"Bearer {user_token}"}
    )
    updated_event = [e for e in events_res.json() if e["id"] == event["id"]][0]
    assert updated_event["seats_available"] == 7


def test_reject_invalid_ticket_counts_and_past_events(client):
    admin_token = register_and_login(client, "admin@test.com", "Pass@123", role="admin")
    user_token = register_and_login(client, "user@test.com", "Pass@123", role="user")

    future_evt = create_sample_event(client, admin_token, code="FUT-01", seats=5).json()
    past_evt = create_sample_event(
        client, admin_token, code="PAST-01", seats=5, hours_from_now=-2
    ).json()

    # 0 या उपलब्ध सीटों से अधिक टिकट रिजेक्ट हों
    for bad_qty in [0, -1, 6, 1.5]:
        res = client.post(
            f"/api/events/{future_evt['id']}/book",
            headers={"Authorization": f"Bearer {user_token}"},
            json={"tickets": bad_qty},
        )
        assert res.status_code in (400, 422)

    # बीते हुए इवेंट की बुकिंग रिजेक्ट हो
    past_res = client.post(
        f"/api/events/{past_evt['id']}/book",
        headers={"Authorization": f"Bearer {user_token}"},
        json={"tickets": 1},
    )
    assert past_res.status_code == 400


def test_cancel_booking_owner_only_and_no_double_cancel(client):
    admin_token = register_and_login(client, "admin@test.com", "Pass@123", role="admin")
    user1_token = register_and_login(client, "u1@test.com", "Pass@123", role="user")
    user2_token = register_and_login(client, "u2@test.com", "Pass@123", role="user")

    event = create_sample_event(client, admin_token, code="CAN-01", seats=10).json()
    booking = client.post(
        f"/api/events/{event['id']}/book",
        headers={"Authorization": f"Bearer {user1_token}"},
        json={"tickets": 4},
    ).json()

    # दूसरा यूज़र कैंसिल नहीं कर सकता
    unauth_cancel = client.post(
        f"/api/bookings/{booking['id']}/cancel",
        headers={"Authorization": f"Bearer {user2_token}"},
    )
    assert unauth_cancel.status_code == 403

    # सही यूज़र कैंसिल करे तो सीटें वापस जुड़ें
    ok_cancel = client.post(
        f"/api/bookings/{booking['id']}/cancel",
        headers={"Authorization": f"Bearer {user1_token}"},
    )
    assert ok_cancel.status_code == 200
    assert ok_cancel.json()["status"] == "cancelled"

    # दोबारा कैंसिल करने पर एरर आए
    second_cancel = client.post(
        f"/api/bookings/{booking['id']}/cancel",
        headers={"Authorization": f"Bearer {user1_token}"},
    )
    assert second_cancel.status_code == 400