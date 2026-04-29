import React, { useState } from 'react';
import { RefreshCw, Car } from 'lucide-react';
import { api } from '../services/api.js';

const STATUS_EMOJI = {
  AVAILABLE: '🟢',
  ASSIGNED:  '🟡',
  ON_TRIP:   '🔵',
  OFFLINE:   '⚫',
};

export default function DriverList({ drivers, onRefresh, onRideUpdated, activeRide, flashDrivers = {} }) {
  const [busy, setBusy] = useState({});

  async function ping(driverId) {
    setBusy((b) => ({ ...b, [driverId]: 'ping' }));
    const lat = 12.97 + Math.random() * 0.02;
    const lng = 77.60 + Math.random() * 0.05;
    try { await api.updateDriverLocation(driverId, lat, lng); }
    finally { setBusy((b) => ({ ...b, [driverId]: null })); }
  }

  async function accept(driverId) {
    if (!activeRide) return;
    setBusy((b) => ({ ...b, [driverId]: 'accept' }));
    try {
      await api.acceptRide(driverId, activeRide.id);
      onRideUpdated?.();
    } finally { setBusy((b) => ({ ...b, [driverId]: null })); }
  }

  async function decline(driverId) {
    if (!activeRide) return;
    setBusy((b) => ({ ...b, [driverId]: 'decline' }));
    try {
      // The HTTP response returns the *updated* ride (matched to a new driver
      // OR back to REQUESTED if no rematch). Refresh local state immediately
      // so we never sit on the old MATCHED-with-declined-driver state, even
      // if a socket event is delayed or never fires.
      await api.declineRide(activeRide.id);
      onRideUpdated?.();
    } finally { setBusy((b) => ({ ...b, [driverId]: null })); }
  }

  if (drivers.length === 0) {
    return (
      <div className="empty-state">
        <Car size={32} />
        <div>No drivers yet.<br/>Ping a driver to bring them online.</div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {drivers.map((d) => {
        const isMatchedToActive = activeRide?.driver_id === d.id && activeRide?.status === 'MATCHED';
        const isOnTrip = d.status === 'ON_TRIP';
        const flashType = flashDrivers[d.id]; // 'location' | 'status' | undefined
        return (
          <div
            key={d.id}
            className={[
              'driver-card',
              isMatchedToActive ? 'matched'    : '',
              isOnTrip          ? 'on-trip'    : '',
              flashType === 'location' ? 'flash-location' : '',
              flashType === 'status'   ? 'flash-status'   : '',
            ].filter(Boolean).join(' ')}
          >
            <div className={`driver-avatar ${d.status}`}>
              {STATUS_EMOJI[d.status] || '👤'}
              <div className="driver-status-ring" style={{
                color: d.status === 'AVAILABLE' ? 'var(--green)'
                     : d.status === 'ON_TRIP'   ? 'var(--cyan)'
                     : d.status === 'ASSIGNED'  ? 'var(--amber)'
                     : 'var(--text-muted)',
              }} />
            </div>

            <div className="driver-info">
              <div className="driver-name" style={{ display:'flex', alignItems:'center', gap:5 }}>
                {d.name}
                {flashType === 'location' && <span className="live-dot" title="Location updated" />}
              </div>
              <div className="driver-meta">{d.vehicle_number}</div>
              {d.rating_avg && (
                <div className="driver-rating">
                  {'★'.repeat(Math.round(d.rating_avg))}
                  {'☆'.repeat(5 - Math.round(d.rating_avg))}
                  {' '}{Number(d.rating_avg).toFixed(1)} ({d.rating_count})
                </div>
              )}
            </div>

            <div style={{ display:'flex', flexDirection:'column', alignItems:'flex-end', gap:6, flexShrink:0 }}>
              <span className={`badge ${d.status}`}>{d.status}</span>
              <div className="driver-actions">
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => ping(d.id)}
                  disabled={!!busy[d.id]}
                  title="Send location ping"
                >
                  {busy[d.id] === 'ping' ? '…' : <RefreshCw size={11} />}
                </button>
                {isMatchedToActive && (
                  <>
                    <button
                      className="btn btn-cyan btn-sm"
                      onClick={() => accept(d.id)}
                      disabled={!!busy[d.id]}
                      title="Accept this ride"
                    >
                      {busy[d.id] === 'accept' ? '…' : 'Accept'}
                    </button>
                    <button
                      className="btn btn-red btn-sm"
                      onClick={() => decline(d.id)}
                      disabled={!!busy[d.id]}
                      title="Decline — ride will rematch to another driver"
                    >
                      {busy[d.id] === 'decline' ? '…' : 'Decline'}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
