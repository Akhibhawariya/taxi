import React, { useState } from 'react';
import { api } from '../services/api.js';

export default function RideStatus({ ride, trip, onUpdated }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function endTrip() {
    if (!trip) return;
    setBusy(true); setError(null);
    try {
      await api.endTrip(trip.id, ride.destination_lat, ride.destination_lng);
      onUpdated?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function payNow() {
    if (!ride) return;
    setBusy(true); setError(null);
    try {
      await api.triggerPayment(ride.id, crypto.randomUUID());
      onUpdated?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!ride) return;
    setBusy(true); setError(null);
    try {
      await api.cancelRide(ride.id);
      onUpdated?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (!ride) {
    return (
      <div className="card">
        <h2>Ride Status</h2>
        <div className="muted">No active ride. Create one on the left.</div>
      </div>
    );
  }

  return (
    <div className="card">
      <h2>Ride Status</h2>
      <table>
        <tbody>
          <tr><th>Ride ID</th><td className="muted">{ride.id}</td></tr>
          <tr><th>Status</th><td><span className={`badge ${ride.status}`}>{ride.status}</span></td></tr>
          <tr><th>Driver</th><td>{ride.driver_id || <span className="muted">unassigned</span>}</td></tr>
          <tr><th>Pickup</th><td>{ride.pickup_address}</td></tr>
          <tr><th>Destination</th><td>{ride.destination_address}</td></tr>
          <tr><th>Tier</th><td>{ride.tier}</td></tr>
          <tr><th>Payment Method</th><td>{ride.payment_method}</td></tr>
          {trip && (
            <>
              <tr><th>Trip ID</th><td className="muted">{trip.id}</td></tr>
              {trip.fare_amount && (
                <tr><th>Fare</th><td>{trip.fare_amount} {trip.currency}</td></tr>
              )}
            </>
          )}
        </tbody>
      </table>

      <div className="section-actions" style={{ marginTop: 12 }}>
        {ride.status === 'STARTED' && trip && (
          <button className="ghost" onClick={endTrip} disabled={busy}>End Trip</button>
        )}
        {ride.status === 'COMPLETED' && (
          <button className="ghost" onClick={payNow} disabled={busy}>Trigger Payment</button>
        )}
        {['REQUESTED', 'MATCHED', 'ACCEPTED'].includes(ride.status) && (
          <button className="ghost" onClick={cancel} disabled={busy}>Cancel</button>
        )}
      </div>
      {error && <div className="error">{error}</div>}
    </div>
  );
}
