import React, { useEffect, useState, useCallback } from 'react';
import RideForm from './components/RideForm.jsx';
import DriverList from './components/DriverList.jsx';
import RideStatus from './components/RideStatus.jsx';
import EventLog from './components/EventLog.jsx';
import { api } from './services/api.js';
import { socket, SOCKET_EVENTS } from './services/socket.js';

export default function App() {
  const [drivers, setDrivers] = useState([]);
  const [activeRide, setActiveRide] = useState(null);
  const [activeTrip, setActiveTrip] = useState(null);
  const [events, setEvents] = useState([]);
  const [connected, setConnected] = useState(false);

  const refreshDrivers = useCallback(async () => {
    try {
      const data = await api.listDrivers();
      setDrivers(data);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const refreshRide = useCallback(async () => {
    if (!activeRide?.id) return;
    try {
      const fresh = await api.getRide(activeRide.id);
      setActiveRide(fresh);
    } catch (err) {
      console.error(err);
    }
  }, [activeRide?.id]);

  useEffect(() => {
    refreshDrivers();
  }, [refreshDrivers]);

  useEffect(() => {
    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    const handlers = SOCKET_EVENTS.map((name) => {
      const fn = (payload) => {
        setEvents((prev) =>
          [{ ts: new Date().toLocaleTimeString(), name, payload }, ...prev].slice(0, 200),
        );

        if (name === 'driver_location_updated' || name === 'driver_status_updated') {
          refreshDrivers();
        }
        if (
          name === 'driver_matched' ||
          name === 'ride_accepted' ||
          name === 'trip_completed' ||
          name === 'payment_updated'
        ) {
          refreshRide();
          refreshDrivers();
        }
        if (name === 'trip_started') {
          setActiveTrip({ id: payload.tripId });
          refreshRide();
        }
      };
      socket.on(name, fn);
      return [name, fn];
    });

    return () => {
      handlers.forEach(([n, fn]) => socket.off(n, fn));
    };
  }, [refreshDrivers, refreshRide]);

  return (
    <div className="app">
      <div className="header">
        <h1>Ride Hailing — Live Dashboard</h1>
        <div className={`conn ${connected ? 'connected' : ''}`}>
          <span className="dot" /> {connected ? 'connected' : 'disconnected'}
        </div>
      </div>

      <div className="grid">
        <RideForm onCreated={(ride) => { setActiveRide(ride); setActiveTrip(null); }} />
        <RideStatus ride={activeRide} trip={activeTrip} onUpdated={refreshRide} />
        <DriverList drivers={drivers} onRefresh={refreshDrivers} activeRide={activeRide} />
        <EventLog events={events} onClear={() => setEvents([])} />
      </div>
    </div>
  );
}
