import React, { useEffect, useState, useCallback, useRef } from 'react';
import './styles.css';

import TopBar     from './components/TopBar.jsx';
import RideForm   from './components/RideForm.jsx';
import ActiveRide from './components/ActiveRide.jsx';
import DriverList from './components/DriverList.jsx';
import EventLog   from './components/EventLog.jsx';

import { api } from './services/api.js';
import { socket, SOCKET_EVENTS } from './services/socket.js';

import { Navigation, Car } from 'lucide-react';

/** REQUESTED + no driver: searching vs no capacity nearby. */
function deriveSearchStatus(ride) {
  if (!ride || ride.status !== 'REQUESTED' || ride.driver_id) return null;
  return ride.no_driver_available_now ? 'no_drivers' : 'searching';
}

export default function App() {
  const [drivers,   setDrivers]   = useState([]);
  const [activeRide, setActiveRide] = useState(null);
  const [activeTrip, setActiveTrip] = useState(null);
  const [events,    setEvents]    = useState([]);
  const [connected, setConnected] = useState(false);
  const [surge,     setSurge]     = useState(null);
  // 'searching' (initial) | 'no_drivers' (everyone declined / on cooldown) | null (matched)
  const [searchStatus, setSearchStatus] = useState(null);
  /** UI-only: rider booking vs driver fleet console */
  const [uiMode, setUiMode] = useState('rider');

  // Demo riders. In production this would come from the auth/session.
  const RIDERS = [
    { id: '11111111-1111-1111-1111-111111111111', name: 'Rider One' },
    { id: '22222222-2222-2222-2222-222222222222', name: 'Rider Two' },
  ];
  const [riderId, setRiderId] = useState(RIDERS[0].id);

  // Switching rider:
  //   1. Immediately clear the previous rider's data (don't leak across users).
  //   2. Ask the backend whether the new rider has an in-flight ride and restore it.
  //      This handles the case where Rider Two had an ongoing trip while we were
  //      operating as Rider One — switching back should bring it right back.
  async function handleRiderChange(newRiderId) {
    setRiderId(newRiderId);
    activeRideRef.current = null;
    setActiveRide(null);
    setActiveTrip(null);
    setSearchStatus(null);

    try {
      const result = await api.getActiveForRider(newRiderId);
      if (!result) return;

      // Backend bundles `trip` on the response when ride is ACCEPTED/STARTED.
      const { trip, ...ride } = result;
      activeRideRef.current = ride;
      setActiveRide(ride);
      if (trip) setActiveTrip(trip);
      setSearchStatus(deriveSearchStatus(ride));
    } catch { /* ignore */ }
  }

  /* ── flash tracking ── */
  const [flashDrivers, setFlashDrivers] = useState({});   // { driverId: 'location' | 'status' }
  const [flashRide,    setFlashRide]    = useState(false);
  const rideFlashTimer = useRef(null);

  const triggerDriverFlash = useCallback((id, type) => {
    setFlashDrivers((prev) => ({ ...prev, [id]: type }));
    setTimeout(() => setFlashDrivers((prev) => { const n = { ...prev }; delete n[id]; return n; }), 1400);
  }, []);

  const triggerRideFlash = useCallback(() => {
    setFlashRide(true);
    clearTimeout(rideFlashTimer.current);
    rideFlashTimer.current = setTimeout(() => setFlashRide(false), 1100);
  }, []);

  /* ── data fetchers (stable — use refs so socket handlers never go stale) ── */

  // Ref always holds the current active ride so refreshRide() can be a stable
  // callback with [] deps — no stale-closure overwrites when a new ride starts.
  const activeRideRef = useRef(null);
  activeRideRef.current = activeRide;

  const refreshDrivers = useCallback(async () => {
    try { setDrivers(await api.listDrivers()); } catch { /* ignore */ }
  }, []); // stable — no deps

  const refreshRide = useCallback(async () => {
    const rideId = activeRideRef.current?.id;
    if (!rideId) return;
    try {
      const freshRide = await api.getRide(rideId);
      // Guard: only update if user hasn't switched to a different ride while
      // this fetch was in-flight (socket events can trigger stale refreshes
      // before onCreated updates the ref for a newly created ride).
      setActiveRide((prev) => (prev?.id === rideId ? freshRide : prev));
      if (activeRideRef.current?.id === rideId) {
        setSearchStatus(deriveSearchStatus(freshRide));
      }
    } catch { /* ignore */ }
  }, []); // stable — reads live ride id via ref, never goes stale

  const refreshSurge = useCallback(async () => {
    try { setSurge(await api.getSurge('blr')); } catch { /* ignore */ }
  }, []); // stable — no deps

  /* ── boot ── */
  useEffect(() => {
    refreshDrivers();
    refreshSurge();
    // Restore current rider's in-flight ride on first load (e.g. after a refresh).
    api.getActiveForRider(riderId)
      .then((result) => {
        if (!result) return;
        const { trip, ...ride } = result;
        activeRideRef.current = ride;
        setActiveRide(ride);
        if (trip) setActiveTrip(trip);
        setSearchStatus(deriveSearchStatus(ride));
      })
      .catch(() => {});
    const t = setInterval(refreshSurge, 30_000);
    return () => clearInterval(t);
    // riderId intentionally omitted — handleRiderChange already restores on switch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshDrivers, refreshSurge]);

  /* ── auto-simulate live location pings (1 driver every 2 s) ── */
  const driversRef = useRef([]);
  driversRef.current = drivers;
  const roundRobinIdx = useRef(0);
  useEffect(() => {
    const ticker = setInterval(async () => {
      const liveable = driversRef.current.filter(
        (d) => d.status === 'AVAILABLE' || d.status === 'ASSIGNED' || d.status === 'ON_TRIP',
      );
      if (!liveable.length) return;
      const d = liveable[roundRobinIdx.current % liveable.length];
      roundRobinIdx.current += 1;
      const lat = 12.97 + Math.random() * 0.04;
      const lng = 77.59 + Math.random() * 0.06;
      try { await api.updateDriverLocation(d.id, lat, lng); } catch { /* ignore */ }
    }, 2000);
    return () => clearInterval(ticker);
  }, []); // intentionally empty — uses ref

  /* ── socket ── */
  useEffect(() => {
    socket.on('connect',    () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    const handlers = SOCKET_EVENTS.map((name) => {
      const fn = (payload) => {
        setEvents((prev) =>
          [{ ts: new Date().toLocaleTimeString(), name, payload }, ...prev].slice(0, 300),
        );

        // For ride-specific socket events, guard by rideId so we don't act on
        // events for a different (old) ride. This matters especially on ride
        // creation: the socket event for driver_matched can arrive before the
        // createRide HTTP response updates activeRideRef. We skip the refresh for
        // that case — onCreated() will set the correct state from the HTTP response.
        const eventRideId = payload?.rideId;
        const isForActiveRide = !eventRideId || activeRideRef.current?.id === eventRideId;

        // ── Driver location / status (not ride-specific) ──────────────────
        if (name === 'driver_location_updated') {
          refreshDrivers();
          if (payload?.driverId) triggerDriverFlash(payload.driverId, 'location');
        }
        if (name === 'driver_status_updated') {
          refreshDrivers();
          if (payload?.driverId) triggerDriverFlash(payload.driverId, 'status');
        }

        // ── Matching ──────────────────────────────────────────────────────
        if (name === 'driver_matched') {
          refreshDrivers();
          refreshSurge();
          if (isForActiveRide) {
            setSearchStatus(null); // a driver was found — clear any "no drivers" banner
            refreshRide();
            triggerRideFlash();
          }
        }

        // ── Ride lifecycle ────────────────────────────────────────────────
        if (name === 'ride_accepted') {
          refreshDrivers();
          if (isForActiveRide) { refreshRide(); triggerRideFlash(); }
        }

        if (name === 'trip_started') {
          if (isForActiveRide) {
            setActiveTrip({ id: payload.tripId });
            refreshRide();
            triggerRideFlash();
          }
        }

        if (name === 'trip_paused' || name === 'trip_resumed') {
          if (isForActiveRide) { refreshRide(); triggerRideFlash(); }
        }

        if (name === 'trip_completed') {
          refreshDrivers();
          refreshSurge();
          if (isForActiveRide) { refreshRide(); triggerRideFlash(); }
        }

        if (name === 'payment_updated') {
          if (isForActiveRide) { refreshRide(); triggerRideFlash(); }
        }

        if (name === 'ride_assignment_expired') {
          refreshDrivers();
          refreshSurge();
          if (isForActiveRide) {
            setSearchStatus('no_drivers');
            refreshRide();
            triggerRideFlash();
          }
        }

        if (name === 'ride_cancelled') {
          refreshDrivers();
          // If the cancellation is for the ride we're currently viewing, refresh
          // it (status will flip to CANCELLED). Auto-cancellations for other
          // rides are still useful for the event log + driver list update.
          if (isForActiveRide) {
            refreshRide();
            setSearchStatus(null);
            triggerRideFlash();
          }
        }
      };
      socket.on(name, fn);
      return [name, fn];
    });

    return () => handlers.forEach(([n, fn]) => socket.off(n, fn));
  }, [refreshDrivers, refreshRide, refreshSurge, triggerDriverFlash, triggerRideFlash]);

  return (
    <div className="app">
      <TopBar
        connected={connected}
        drivers={drivers}
        surge={surge}
        uiMode={uiMode}
        onUiModeChange={setUiMode}
      />

      <div className={`main-grid${uiMode === 'rider' ? ' main-grid--rider' : ' main-grid--driver'}`}>
        {uiMode === 'rider' ? (
          <div className="panel">
            <div className="panel-header">
              <div className="panel-title">
                <Navigation size={14} /> New Ride
              </div>
            </div>
            <div className="panel-body">
              <RideForm
                riderId={riderId}
                riders={RIDERS}
                onRiderChange={handleRiderChange}
                blockNewBooking={Boolean(
                  activeRide && ['REQUESTED', 'MATCHED', 'ACCEPTED', 'STARTED'].includes(activeRide.status),
                )}
                onCreated={(ride) => {
                  activeRideRef.current = ride;
                  setActiveRide(ride);
                  setActiveTrip(null);
                  setSearchStatus(deriveSearchStatus(ride));
                }}
              />
            </div>
          </div>
        ) : (
          <div className="panel">
            <div className="panel-header">
              <div className="panel-title">
                <Car size={14} /> Fleet &amp; offers
              </div>
              <span className="badge" style={{ fontSize: 10 }}>
                {drivers.filter((d) => d.status === 'AVAILABLE').length} available
              </span>
            </div>
            <div className="panel-body">
              <DriverList
                drivers={drivers}
                onRefresh={refreshDrivers}
                onRideUpdated={() => { refreshRide(); refreshDrivers(); }}
                activeRide={activeRide}
                flashDrivers={flashDrivers}
              />
            </div>
          </div>
        )}

        <div className={`panel${flashRide ? ' flash-ride' : ''}`}>
          <div className="panel-header">
            <div className="panel-title">
              <Car size={14} /> {uiMode === 'rider' ? 'Your trip' : 'Trip & controls'}
            </div>
            {activeRide && (
              <span className={`badge ${activeRide.status}`} style={{ fontSize: 11 }}>
                {activeRide.status}
              </span>
            )}
          </div>
          <div className="panel-body">
            <ActiveRide
              key={activeRide?.id || 'empty'}
              ride={activeRide}
              trip={activeTrip}
              searchStatus={searchStatus}
              viewerRole={uiMode}
              onUpdated={() => { refreshRide(); refreshDrivers(); }}
            />
          </div>
        </div>

        {uiMode === 'driver' && (
          <div className="panel">
            <div className="panel-header">
              <div className="panel-title">📡 Live feed</div>
              {events.length > 0 && (
                <span className="badge" style={{ fontSize: 10 }}>{events.length} events</span>
              )}
            </div>
            <div className="panel-body">
              <EventLog events={events} onClear={() => setEvents([])} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
