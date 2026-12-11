import React, { useEffect, useState } from "react";

const API_BASE = "http://127.0.0.1:8000";

const BG_IMAGE_URL =
  "https://images.unsplash.com/photo-1540039155733-5bb30b53aa14?auto=format&fit=crop&w=1920&q=80";

const CATEGORY_STYLES = {
  concert: "from-fuchsia-500/25 to-pink-500/25 text-pink-200 border-pink-500/40",
  conference: "from-indigo-500/25 to-cyan-500/25 text-cyan-200 border-cyan-500/40",
  sports: "from-emerald-500/25 to-teal-500/25 text-emerald-200 border-emerald-500/40",
  theatre: "from-amber-500/25 to-orange-500/25 text-amber-200 border-amber-500/40",
};

export default function App() {
  const [token, setToken] = useState(localStorage.getItem("token") || "");
  const [role, setRole] = useState(localStorage.getItem("role") || "user");
  const [userName, setUserName] = useState(localStorage.getItem("name") || "");

  const [authMode, setAuthMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [regRole, setRegRole] = useState("user");

  const [activeTab, setActiveTab] = useState("events"); // "events" | "bookings" | "notifications" | "admin"
  const [events, setEvents] = useState([]);
  const [myBookings, setMyBookings] = useState([]);
  const [ticketCounts, setTicketCounts] = useState({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Booking confirmation popup modal state
  const [bookingPopup, setBookingPopup] = useState(null);

  // Persistent activity & notification feed
  const [activities, setActivities] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("tickethub_activities") || "[]");
    } catch {
      return [];
    }
  });

  const [filters, setFilters] = useState({
    name: "",
    venue: "",
    category: "",
    start_date: "",
    end_date: "",
    min_price: "",
    max_price: "",
  });

  const [editingId, setEditingId] = useState(null);
  const [eventForm, setEventForm] = useState({
    event_code: "",
    name: "",
    venue: "",
    category: "conference",
    date_time: "",
    ticket_price: 500,
    seats_available: 50,
  });
  const [extraSeats, setExtraSeats] = useState({});

  const authHeaders = token
    ? { "Content-Type": "application/json", Authorization: `Bearer ${token}` }
    : { "Content-Type": "application/json" };

  const pushActivity = (entry) => {
    setActivities((prev) => {
      const next = [
        {
          id: Date.now() + Math.random(),
          time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          date: new Date().toLocaleDateString(),
          unread: true,
          ...entry,
        },
        ...prev,
      ].slice(0, 30);
      localStorage.setItem("tickethub_activities", JSON.stringify(next));
      return next;
    });
  };

  const markAllRead = () => {
    setActivities((prev) => {
      const next = prev.map((item) => ({ ...item, unread: false }));
      localStorage.setItem("tickethub_activities", JSON.stringify(next));
      return next;
    });
  };

  const unreadCount = activities.filter((a) => a.unread).length;

  const notify = (msg, isError = false) => {
    if (isError) {
      setError(msg);
      setMessage("");
    } else {
      setMessage(msg);
      setError("");
    }
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");
    try {
      if (authMode === "register") {
        const res = await fetch(`${API_BASE}/api/auth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, email, password, role: regRole }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Registration failed");
        notify("Registration successful! Please sign in.");
        setAuthMode("login");
        return;
      }

      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Login failed");

      localStorage.setItem("token", data.access_token);
      localStorage.setItem("role", data.role);
      localStorage.setItem("name", data.name);
      setToken(data.access_token);
      setRole(data.role);
      setUserName(data.name);
      notify(`Welcome back, ${data.name}!`);
    } catch (err) {
      notify(err.message, true);
    }
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("role");
    localStorage.removeItem("name");
    setToken("");
    setRole("user");
    setUserName("");
    setEvents([]);
    setMyBookings([]);
    setBookingPopup(null);
  };

  const fetchEvents = async (useSearch = false) => {
    if (!token) return;
    try {
      let url = `${API_BASE}/api/events`;
      if (useSearch) {
        const params = new URLSearchParams();
        Object.entries(filters).forEach(([k, v]) => {
          if (v !== "") params.append(k, v);
        });
        url = `${API_BASE}/api/events/search?${params.toString()}`;
      }
      const res = await fetch(url, { headers: authHeaders });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Failed to load events");
      setEvents(data);
    } catch (err) {
      notify(err.message, true);
    }
  };

  const fetchMyBookings = async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_BASE}/api/bookings/me`, { headers: authHeaders });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Failed to load bookings");
      setMyBookings(data);
    } catch (err) {
      notify(err.message, true);
    }
  };

  useEffect(() => {
    if (token) {
      fetchEvents(false);
      fetchMyBookings();
    }
  }, [token]);

  const handleBook = async (eventId) => {
    const qty = Number(ticketCounts[eventId] || 1);
    const targetEvent = events.find((item) => item.id === eventId);
    try {
      const res = await fetch(`${API_BASE}/api/events/${eventId}/book`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ tickets: qty }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Booking failed");

      const eventTitle = targetEvent ? targetEvent.name : `Event #${eventId}`;
      const venueName = targetEvent ? targetEvent.venue : "Main Venue";

      // Trigger animated confirmation modal popup
      setBookingPopup({
        bookingId: data.id,
        eventName: eventTitle,
        venue: venueName,
        tickets: qty,
        totalPrice: data.total_price,
      });

      // Record in Notifications & Admin Activity feed
      pushActivity({
        type: "booking",
        actor: userName || "User",
        title: "Ticket Booking Confirmed",
        detail: `${userName || "User"} booked ${qty} ticket(s) for "${eventTitle}" (₹${data.total_price})`,
        eventId,
      });

      notify(`Booking confirmed! Total paid: ₹${data.total_price}`);
      fetchEvents(false);
      fetchMyBookings();
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleCancel = async (bookingId) => {
    const targetBooking = myBookings.find((b) => b.id === bookingId);
    try {
      const res = await fetch(`${API_BASE}/api/bookings/${bookingId}/cancel`, {
        method: "POST",
        headers: authHeaders,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Cancellation failed");

      pushActivity({
        type: "cancel",
        actor: userName || "User",
        title: "Booking Cancelled",
        detail: `${userName || "User"} cancelled Booking #${bookingId}${
          targetBooking ? ` (${targetBooking.tickets} seat(s) restored)` : ""
        }`,
        eventId: targetBooking?.event_id,
      });

      notify("Booking cancelled and seats restored.");
      fetchEvents(false);
      fetchMyBookings();
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleSaveEvent = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...eventForm,
        date_time: new Date(eventForm.date_time).toISOString(),
        ticket_price: Number(eventForm.ticket_price),
        seats_available: Number(eventForm.seats_available),
      };
      const url = editingId ? `${API_BASE}/api/events/${editingId}` : `${API_BASE}/api/events`;
      const method = editingId ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: authHeaders,
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Event save failed");

      pushActivity({
        type: "event",
        actor: userName || "Admin",
        title: editingId ? "Event Updated" : "New Event Published",
        detail: `${userName || "Admin"} ${editingId ? "updated" : "created"} "${
          eventForm.name
        }" (${eventForm.event_code}) — ₹${eventForm.ticket_price}`,
        eventId: data.id || editingId,
      });

      notify(editingId ? "Event updated successfully!" : "New event created!");
      setEditingId(null);
      setEventForm({
        event_code: "",
        name: "",
        venue: "",
        category: "conference",
        date_time: "",
        ticket_price: 500,
        seats_available: 50,
      });
      fetchEvents(false);
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleDeleteEvent = async (eventId) => {
    const targetEvent = events.find((ev) => ev.id === eventId);
    try {
      const res = await fetch(`${API_BASE}/api/events/${eventId}`, {
        method: "DELETE",
        headers: authHeaders,
      });
      if (!res.ok && res.status !== 204) {
        const data = await res.json();
        throw new Error(data.detail || "Delete failed");
      }

      pushActivity({
        type: "delete",
        actor: userName || "Admin",
        title: "Event Removed",
        detail: `${userName || "Admin"} deleted "${targetEvent ? targetEvent.name : `Event #${eventId}`}"`,
      });

      notify("Event deleted.");
      fetchEvents(false);
    } catch (err) {
      notify(err.message, true);
    }
  };

  const handleAddSeats = async (eventId) => {
    const seats = Number(extraSeats[eventId] || 10);
    const targetEvent = events.find((ev) => ev.id === eventId);
    try {
      const res = await fetch(`${API_BASE}/api/events/${eventId}/add-seats`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ seats }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Failed to add seats");

      pushActivity({
        type: "seats",
        actor: userName || "Admin",
        title: "Extra Seats Released",
        detail: `${seats} new seats added to "${targetEvent ? targetEvent.name : `Event #${eventId}`}"`,
        eventId,
      });

      notify(`Added ${seats} extra seats!`);
      fetchEvents(false);
    } catch (err) {
      notify(err.message, true);
    }
  };

  const inputClass =
    "w-full px-3.5 py-2.5 rounded-xl bg-slate-950/75 border border-white/15 text-slate-100 placeholder-slate-400 text-sm focus:outline-none focus:border-fuchsia-400/70 focus:ring-2 focus:ring-indigo-500/30 transition duration-200";

  const btnPrimaryClass =
    "rounded-xl bg-gradient-to-r from-indigo-500 via-purple-500 to-fuchsia-500 hover:from-indigo-400 hover:to-fuchsia-400 text-white font-semibold shadow-lg shadow-fuchsia-600/25 hover:-translate-y-0.5 active:scale-95 transition-all duration-200 cursor-pointer";

  if (!token) {
    return (
      <div
        className="relative min-h-screen overflow-hidden bg-cover bg-center bg-fixed text-slate-100 flex items-center justify-center p-4"
        style={{ backgroundImage: `url('${BG_IMAGE_URL}')` }}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-slate-950/90 via-indigo-950/85 to-purple-950/90" />

        <div
          key={authMode}
          className="animate-tab-enter relative z-10 w-full max-w-md rounded-3xl bg-slate-950/65 backdrop-blur-2xl border border-white/15 p-8 shadow-2xl shadow-black/70"
        >
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gradient-to-r from-indigo-500/25 to-fuchsia-500/25 border border-white/15 text-xs font-medium text-indigo-200 mb-4">
            ✨ Live Events & Instant Passes
          </div>
          <h1 className="text-3xl font-extrabold bg-gradient-to-r from-cyan-300 via-indigo-300 to-fuchsia-300 bg-clip-text text-transparent">
            TicketHub
          </h1>
          <p className="text-sm text-slate-300/90 mt-1 mb-6">
            {authMode === "login"
              ? "Sign in to explore events and manage your bookings"
              : "Create a new user or admin account"}
          </p>

          {error && (
            <div className="animate-tab-enter mb-4 p-3 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 text-sm">
              {error}
            </div>
          )}
          {message && (
            <div className="animate-tab-enter mb-4 p-3 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 text-sm">
              {message}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {authMode === "register" && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="Sawan Kashyap"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={inputClass}
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Email Address</label>
              <input
                type="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClass}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Password</label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClass}
              />
            </div>

            {authMode === "register" && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Account Role</label>
                <select
                  value={regRole}
                  onChange={(e) => setRegRole(e.target.value)}
                  className={inputClass}
                >
                  <option value="user">User (Browse & Book)</option>
                  <option value="admin">Admin (Manage Events)</option>
                </select>
              </div>
            )}

            <button type="submit" className={`w-full py-3 ${btnPrimaryClass}`}>
              {authMode === "login" ? "Sign In" : "Create Account"}
            </button>
          </form>

          <button
            onClick={() => setAuthMode(authMode === "login" ? "register" : "login")}
            className="mt-5 w-full text-center text-sm text-indigo-300 hover:text-fuchsia-300 active:scale-95 transition-all duration-200 cursor-pointer"
          >
            {authMode === "login"
              ? "Don't have an account? Register now"
              : "Already have an account? Sign in"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative min-h-screen bg-cover bg-center bg-fixed text-slate-100"
      style={{ backgroundImage: `url('${BG_IMAGE_URL}')` }}
    >
      <div className="fixed inset-0 bg-gradient-to-br from-slate-950/92 via-indigo-950/88 to-slate-950/94 pointer-events-none" />

      {/* Animated Booking Confirmation Modal Popup */}
      {bookingPopup && (
        <div
          onClick={() => setBookingPopup(null)}
          className="animate-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop relative w-full max-w-md rounded-3xl bg-gradient-to-b from-slate-900 to-indigo-950 border border-fuchsia-400/40 p-7 shadow-2xl shadow-fuchsia-950/60 text-center"
          >
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-tr from-emerald-400 to-cyan-400 text-3xl text-slate-950 font-bold shadow-lg shadow-emerald-500/30">
              ✓
            </div>
            <span className="inline-block px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-xs font-semibold text-emerald-300 mb-2">
              Booking #{bookingPopup.bookingId} Confirmed
            </span>
            <h3 className="text-2xl font-extrabold text-white">{bookingPopup.eventName}</h3>
            <p className="text-sm text-slate-300 mt-1">{bookingPopup.venue}</p>

            <div className="my-5 rounded-2xl bg-white/5 border border-white/10 p-4 flex items-center justify-around">
              <div>
                <span className="block text-xs text-slate-400">Tickets</span>
                <span className="text-lg font-bold text-white">{bookingPopup.tickets}</span>
              </div>
              <div className="h-8 w-px bg-white/10" />
              <div>
                <span className="block text-xs text-slate-400">Total Paid</span>
                <span className="text-lg font-extrabold bg-gradient-to-r from-emerald-300 to-cyan-300 bg-clip-text text-transparent">
                  ₹{bookingPopup.totalPrice}
                </span>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => {
                  setBookingPopup(null);
                  setActiveTab("bookings");
                  fetchMyBookings();
                }}
                className={`flex-1 py-2.5 text-sm ${btnPrimaryClass}`}
              >
                View My Tickets
              </button>
              <button
                onClick={() => setBookingPopup(null)}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 active:scale-95 border border-white/15 text-sm transition-all duration-200 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      <nav className="sticky top-0 z-20 bg-slate-950/75 backdrop-blur-xl border-b border-white/10 px-6 py-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 sm:gap-6">
            <span className="text-2xl font-extrabold bg-gradient-to-r from-cyan-300 via-indigo-300 to-fuchsia-400 bg-clip-text text-transparent">
              TicketHub
            </span>
            <div className="flex flex-wrap items-center gap-1.5 bg-white/5 p-1 rounded-xl border border-white/10">
              <button
                onClick={() => {
                  setActiveTab("events");
                  fetchEvents(false);
                }}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-medium active:scale-95 transition-all duration-200 cursor-pointer ${
                  activeTab === "events"
                    ? "bg-gradient-to-r from-indigo-500 to-fuchsia-500 text-white shadow-md shadow-indigo-500/30"
                    : "text-slate-300 hover:text-white hover:bg-white/5"
                }`}
              >
                Upcoming Events
              </button>
              <button
                onClick={() => {
                  setActiveTab("bookings");
                  fetchMyBookings();
                }}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-medium active:scale-95 transition-all duration-200 cursor-pointer ${
                  activeTab === "bookings"
                    ? "bg-gradient-to-r from-indigo-500 to-fuchsia-500 text-white shadow-md shadow-indigo-500/30"
                    : "text-slate-300 hover:text-white hover:bg-white/5"
                }`}
              >
                My Bookings
              </button>
              <button
                onClick={() => setActiveTab("notifications")}
                className={`relative px-3.5 py-1.5 rounded-lg text-sm font-medium active:scale-95 transition-all duration-200 cursor-pointer flex items-center gap-2 ${
                  activeTab === "notifications"
                    ? "bg-gradient-to-r from-indigo-500 to-fuchsia-500 text-white shadow-md shadow-indigo-500/30"
                    : "text-slate-300 hover:text-white hover:bg-white/5"
                }`}
              >
                <span>{role === "admin" ? "Activity & Alerts" : "Notifications"}</span>
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-rose-500 text-white animate-pulse">
                    {unreadCount}
                  </span>
                )}
              </button>
              {role === "admin" && (
                <button
                  onClick={() => setActiveTab("admin")}
                  className={`px-3.5 py-1.5 rounded-lg text-sm font-medium active:scale-95 transition-all duration-200 cursor-pointer ${
                    activeTab === "admin"
                      ? "bg-gradient-to-r from-indigo-500 to-fuchsia-500 text-white shadow-md shadow-indigo-500/30"
                      : "text-slate-300 hover:text-white hover:bg-white/5"
                  }`}
                >
                  Admin Panel
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs text-slate-200">
              {userName} •{" "}
              <span className="uppercase font-semibold text-fuchsia-300">{role}</span>
            </span>
            <button
              onClick={logout}
              className="px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-rose-500/20 hover:text-rose-200 active:scale-95 border border-white/10 text-sm transition-all duration-200 cursor-pointer"
            >
              Logout
            </button>
          </div>
        </div>
      </nav>

      <main className="relative z-10 max-w-6xl mx-auto p-6 space-y-6">
        {error && (
          <div className="animate-tab-enter p-3.5 rounded-2xl bg-rose-500/20 border border-rose-500/40 text-rose-200 text-sm backdrop-blur-md">
            {error}
          </div>
        )}
        {message && (
          <div className="animate-tab-enter p-3.5 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 text-sm backdrop-blur-md">
            {message}
          </div>
        )}

        {activeTab === "events" && (
          <div key="tab-events" className="animate-tab-enter space-y-6">
            <section className="rounded-3xl bg-slate-950/60 backdrop-blur-xl border border-white/15 p-5 shadow-xl">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-indigo-300">
                  Discover & Filter Events
                </h2>
                <span className="text-xs text-slate-300">{events.length} events available</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  placeholder="Search event name..."
                  value={filters.name}
                  onChange={(e) => setFilters({ ...filters, name: e.target.value })}
                  className={inputClass}
                />
                <input
                  placeholder="Venue or city..."
                  value={filters.venue}
                  onChange={(e) => setFilters({ ...filters, venue: e.target.value })}
                  className={inputClass}
                />
                <select
                  value={filters.category}
                  onChange={(e) => setFilters({ ...filters, category: e.target.value })}
                  className={inputClass}
                >
                  <option value="">All Categories</option>
                  <option value="concert">Concert</option>
                  <option value="conference">Conference</option>
                  <option value="sports">Sports</option>
                  <option value="theatre">Theatre</option>
                </select>
                <div className="flex gap-2">
                  <input
                    type="number"
                    placeholder="Min ₹"
                    value={filters.min_price}
                    onChange={(e) => setFilters({ ...filters, min_price: e.target.value })}
                    className={inputClass}
                  />
                  <input
                    type="number"
                    placeholder="Max ₹"
                    value={filters.max_price}
                    onChange={(e) => setFilters({ ...filters, max_price: e.target.value })}
                    className={inputClass}
                  />
                </div>
                <input
                  type="datetime-local"
                  value={filters.start_date}
                  onChange={(e) => setFilters({ ...filters, start_date: e.target.value })}
                  className={inputClass}
                />
                <input
                  type="datetime-local"
                  value={filters.end_date}
                  onChange={(e) => setFilters({ ...filters, end_date: e.target.value })}
                  className={inputClass}
                />
                <div className="flex gap-2 lg:col-span-2">
                  <button
                    onClick={() => fetchEvents(true)}
                    className={`flex-1 px-4 py-2.5 text-sm ${btnPrimaryClass}`}
                  >
                    Search & Filter
                  </button>
                  <button
                    onClick={() => {
                      setFilters({
                        name: "",
                        venue: "",
                        category: "",
                        start_date: "",
                        end_date: "",
                        min_price: "",
                        max_price: "",
                      });
                      fetchEvents(false);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 active:scale-95 border border-white/15 text-sm transition-all duration-200 cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              </div>
            </section>

            {events.length === 0 ? (
              <div className="rounded-3xl bg-slate-950/60 backdrop-blur-xl border border-white/15 p-10 text-center text-slate-300">
                No matching events found. Try resetting filters or adding an event from the Admin Panel.
              </div>
            ) : (
              <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {events.map((ev) => {
                  const hasStarted = new Date(ev.date_time) <= new Date();
                  const isSoldOut = ev.seats_available <= 0;
                  const disabled = hasStarted || isSoldOut;
                  const badgeStyle =
                    CATEGORY_STYLES[ev.category?.toLowerCase()] ||
                    "from-indigo-500/25 to-purple-500/25 text-indigo-200 border-indigo-500/40";

                  return (
                    <div
                      key={ev.id}
                      className="group relative rounded-3xl bg-slate-950/65 backdrop-blur-xl border border-white/15 hover:border-fuchsia-400/50 p-6 flex flex-col justify-between shadow-xl hover:-translate-y-1.5 transition-all duration-300"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wide bg-gradient-to-r border ${badgeStyle}`}
                          >
                            {ev.category}
                          </span>
                          <span className="text-xs font-mono text-slate-300 bg-white/10 px-2.5 py-1 rounded-lg">
                            {ev.event_code}
                          </span>
                        </div>

                        <h2 className="text-xl font-bold text-white group-hover:text-indigo-200 transition">
                          {ev.name}
                        </h2>
                        <p className="text-sm text-slate-200/90 mt-1.5">{ev.venue}</p>
                        <p className="text-xs text-slate-400 mt-1">
                          {new Date(ev.date_time).toLocaleString()}
                        </p>

                        <div className="mt-5 pt-4 border-t border-white/10 flex items-center justify-between">
                          <div>
                            <span className="block text-[11px] uppercase tracking-wider text-slate-400">
                              Price
                            </span>
                            <span className="text-lg font-extrabold bg-gradient-to-r from-emerald-300 to-cyan-300 bg-clip-text text-transparent">
                              ₹{ev.ticket_price}
                            </span>
                          </div>
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-medium ${
                              isSoldOut
                                ? "bg-rose-500/20 text-rose-200 border border-rose-500/35"
                                : "bg-emerald-500/20 text-emerald-200 border border-emerald-500/35"
                            }`}
                          >
                            {isSoldOut ? "Sold Out" : `${ev.seats_available} seats left`}
                          </span>
                        </div>
                      </div>

                      <div className="mt-5 flex items-center gap-2.5">
                        <input
                          type="number"
                          min="1"
                          max={Math.max(1, ev.seats_available)}
                          disabled={disabled}
                          value={ticketCounts[ev.id] || 1}
                          onChange={(e) =>
                            setTicketCounts({ ...ticketCounts, [ev.id]: e.target.value })
                          }
                          className="w-20 px-3 py-2.5 rounded-xl bg-slate-950/85 border border-white/15 text-sm text-center disabled:opacity-40"
                        />
                        <button
                          disabled={disabled}
                          onClick={() => handleBook(ev.id)}
                          className={`flex-1 py-2.5 text-sm disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 disabled:shadow-none disabled:translate-y-0 ${btnPrimaryClass}`}
                        >
                          {hasStarted ? "Started" : isSoldOut ? "Sold Out" : "Book Tickets"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </section>
            )}
          </div>
        )}

        {activeTab === "bookings" && (
          <section key="tab-bookings" className="animate-tab-enter space-y-4">
            <h2 className="text-2xl font-bold bg-gradient-to-r from-cyan-300 to-fuchsia-300 bg-clip-text text-transparent">
              My Bookings
            </h2>
            {myBookings.length === 0 ? (
              <div className="rounded-3xl bg-slate-950/60 backdrop-blur-xl border border-white/15 p-8 text-slate-300 text-sm">
                You have no bookings yet. Explore Upcoming Events to reserve your spot!
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {myBookings.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-3xl bg-slate-950/65 backdrop-blur-xl border border-white/15 hover:border-indigo-400/40 p-5 flex items-center justify-between gap-4 shadow-lg transition duration-200"
                  >
                    <div>
                      <p className="font-bold text-white">
                        Booking #{b.id}{" "}
                        <span className="text-xs font-normal text-slate-400">
                          • Event #{b.event_id}
                        </span>
                      </p>
                      <p className="text-sm text-slate-300 mt-1">
                        Tickets: <span className="font-semibold">{b.tickets}</span> • Total:{" "}
                        <span className="font-semibold text-cyan-300">₹{b.total_price}</span>
                      </p>
                      <span
                        className={`inline-block mt-2 text-xs font-semibold px-2.5 py-0.5 rounded-full border ${
                          b.status === "confirmed"
                            ? "bg-emerald-500/20 text-emerald-200 border-emerald-500/35"
                            : "bg-rose-500/20 text-rose-200 border-rose-500/35"
                        }`}
                      >
                        {b.status}
                      </span>
                    </div>
                    {b.status === "confirmed" && (
                      <button
                        onClick={() => handleCancel(b.id)}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-400 hover:to-pink-500 active:scale-95 text-sm font-semibold shadow-md shadow-rose-600/20 transition-all duration-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === "notifications" && (
          <section key="tab-notifications" className="animate-tab-enter space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-bold bg-gradient-to-r from-cyan-300 to-fuchsia-300 bg-clip-text text-transparent">
                  {role === "admin" ? "Recent Booking Details & Activity" : "Notifications & Quick Book"}
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  {role === "admin"
                    ? "Live audit trail of ticket bookings, cancellations, and event updates"
                    : "Your booking alerts and instant 1-click booking for featured upcoming events"}
                </p>
              </div>
              {activities.length > 0 && (
                <button
                  onClick={markAllRead}
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 active:scale-95 border border-white/15 text-xs font-semibold transition-all duration-200 cursor-pointer"
                >
                  Mark All Read
                </button>
              )}
            </div>

            {/* Quick-Book Strip inside Notification Tab for Users */}
            {events.length > 0 && (
              <div className="rounded-3xl bg-slate-950/60 backdrop-blur-xl border border-white/15 p-5 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                  Instant Ticket Booking Spotlight
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {events.slice(0, 4).map((ev) => {
                    const disabled = new Date(ev.date_time) <= new Date() || ev.seats_available <= 0;
                    return (
                      <div
                        key={`notif-ev-${ev.id}`}
                        className="rounded-2xl bg-white/5 border border-white/10 p-3.5 flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="font-semibold text-white text-sm">{ev.name}</p>
                          <p className="text-xs text-slate-400">
                            {ev.venue} • ₹{ev.ticket_price} • {ev.seats_available} left
                          </p>
                        </div>
                        <button
                          disabled={disabled}
                          onClick={() => handleBook(ev.id)}
                          className={`px-3.5 py-1.5 text-xs disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 ${btnPrimaryClass}`}
                        >
                          {disabled ? "Closed" : "Quick Book (1)"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Recent Booking & Activity Feed */}
            {activities.length === 0 ? (
              <div className="rounded-3xl bg-slate-950/60 backdrop-blur-xl border border-white/15 p-8 text-slate-300 text-sm">
                No recent notifications or booking activity yet. Book a ticket or create an event to see live updates here!
              </div>
            ) : (
              <div className="space-y-3">
                {activities.map((act) => (
                  <div
                    key={act.id}
                    className={`rounded-2xl backdrop-blur-xl border p-4 flex flex-wrap items-center justify-between gap-3 transition duration-200 ${
                      act.unread
                        ? "bg-indigo-950/55 border-fuchsia-400/40 shadow-md"
                        : "bg-slate-950/60 border-white/10"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${
                          act.type === "booking"
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                            : act.type === "cancel"
                            ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                            : "bg-indigo-500/20 text-indigo-300 border border-indigo-500/30"
                        }`}
                      >
                        {act.type === "booking" ? "🎟️" : act.type === "cancel" ? "↩️" : "⚡"}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-bold text-white text-sm">{act.title}</p>
                          {act.unread && (
                            <span className="px-2 py-0.5 rounded-full bg-fuchsia-500/25 text-fuchsia-200 text-[10px] font-semibold">
                              NEW
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-300 mt-0.5">{act.detail}</p>
                      </div>
                    </div>
                    <span className="text-xs font-mono text-slate-400">
                      {act.date} • {act.time}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {activeTab === "admin" && role === "admin" && (
          <section key="tab-admin" className="animate-tab-enter space-y-6">
            <form
              onSubmit={handleSaveEvent}
              className="rounded-3xl bg-slate-950/65 backdrop-blur-xl border border-white/15 p-6 grid grid-cols-1 md:grid-cols-3 gap-4 shadow-xl"
            >
              <h2 className="md:col-span-3 text-xl font-bold bg-gradient-to-r from-cyan-300 to-fuchsia-300 bg-clip-text text-transparent">
                {editingId ? `Update Event #${editingId}` : "Create New Event"}
              </h2>
              <input
                placeholder="Event Code (e.g. EVT-101)"
                required
                value={eventForm.event_code}
                onChange={(e) => setEventForm({ ...eventForm, event_code: e.target.value })}
                className={inputClass}
              />
              <input
                placeholder="Event Name"
                required
                value={eventForm.name}
                onChange={(e) => setEventForm({ ...eventForm, name: e.target.value })}
                className={inputClass}
              />
              <input
                placeholder="Venue"
                required
                value={eventForm.venue}
                onChange={(e) => setEventForm({ ...eventForm, venue: e.target.value })}
                className={inputClass}
              />
              <select
                value={eventForm.category}
                onChange={(e) => setEventForm({ ...eventForm, category: e.target.value })}
                className={inputClass}
              >
                <option value="concert">Concert</option>
                <option value="conference">Conference</option>
                <option value="sports">Sports</option>
                <option value="theatre">Theatre</option>
              </select>
              <input
                type="datetime-local"
                required
                value={eventForm.date_time}
                onChange={(e) => setEventForm({ ...eventForm, date_time: e.target.value })}
                className={inputClass}
              />
              <input
                type="number"
                placeholder="Ticket Price (₹)"
                required
                value={eventForm.ticket_price}
                onChange={(e) => setEventForm({ ...eventForm, ticket_price: e.target.value })}
                className={inputClass}
              />
              <input
                type="number"
                placeholder="Seats Available"
                required
                value={eventForm.seats_available}
                onChange={(e) => setEventForm({ ...eventForm, seats_available: e.target.value })}
                className={inputClass}
              />
              <div className="md:col-span-2 flex gap-2">
                <button type="submit" className={`px-5 py-2.5 text-sm ${btnPrimaryClass}`}>
                  {editingId ? "Update Event" : "Create Event"}
                </button>
                {editingId && (
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 active:scale-95 text-sm transition-all duration-200 cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
            </form>

            <div className="space-y-3">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-2xl bg-slate-950/65 backdrop-blur-lg border border-white/15 p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <span className="font-bold text-white">{ev.name}</span>{" "}
                    <span className="text-xs font-mono text-indigo-300">({ev.event_code})</span> —{" "}
                    <span className="text-sm text-emerald-300">{ev.seats_available} seats left</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="1"
                      value={extraSeats[ev.id] || 10}
                      onChange={(e) =>
                        setExtraSeats({ ...extraSeats, [ev.id]: e.target.value })
                      }
                      className="w-20 px-2.5 py-1.5 rounded-xl bg-slate-950/85 border border-white/15 text-sm text-center"
                    />
                    <button
                      onClick={() => handleAddSeats(ev.id)}
                      className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 active:scale-95 text-sm font-medium transition-all duration-200 cursor-pointer"
                    >
                      + Seats
                    </button>
                    <button
                      onClick={() => {
                        setEditingId(ev.id);
                        setEventForm({
                          event_code: ev.event_code,
                          name: ev.name,
                          venue: ev.venue,
                          category: ev.category,
                          date_time: ev.date_time.slice(0, 16),
                          ticket_price: ev.ticket_price,
                          seats_available: ev.seats_available,
                        });
                      }}
                      className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 active:scale-95 text-sm font-medium transition-all duration-200 cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteEvent(ev.id)}
                      className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-pink-600 hover:from-rose-400 hover:to-pink-500 active:scale-95 text-sm font-medium transition-all duration-200 cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
