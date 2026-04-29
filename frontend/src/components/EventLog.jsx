import React from 'react';
import { Trash2 } from 'lucide-react';

const EVENT_META = {
  ride_created:            { label: 'Ride Created',       theme: 'ev-default', icon: '🚕' },
  driver_matched:          { label: 'Driver Matched',     theme: 'ev-match',   icon: '🎯' },
  ride_accepted:           { label: 'Ride Accepted',      theme: 'ev-trip',    icon: '✅' },
  trip_started:            { label: 'Trip Started',       theme: 'ev-trip',    icon: '▶️' },
  trip_paused:             { label: 'Trip Paused',        theme: 'ev-default', icon: '⏸️' },
  trip_resumed:            { label: 'Trip Resumed',       theme: 'ev-trip',    icon: '▶️' },
  trip_completed:          { label: 'Trip Completed',     theme: 'ev-payment', icon: '🏁' },
  payment_updated:         { label: 'Payment',            theme: 'ev-payment', icon: '💳' },
  driver_location_updated: { label: 'Location Update',   theme: 'ev-driver',  icon: '📍' },
  driver_status_updated:   { label: 'Driver Status',     theme: 'ev-driver',  icon: '🚗' },
  ride_assignment_expired: { label: 'Assignment Expired', theme: 'ev-error',   icon: '⏰' },
};

function formatPayload(name, payload) {
  if (!payload) return '';
  if (name === 'driver_location_updated') {
    return `${payload.driverId?.slice(0,8)}… → ${payload.lat?.toFixed(4)}, ${payload.lng?.toFixed(4)}`;
  }
  if (name === 'driver_matched') {
    return `${payload.driverName || payload.driverId?.slice(0,8)} assigned to ride ${payload.rideId?.slice(0,8)}…`;
  }
  if (name === 'trip_completed') {
    return `Fare ₹${Number(payload.fareAmount || 0).toFixed(2)} · surge ${payload.surgeMultiplier || 1}×`;
  }
  if (name === 'payment_updated') {
    return `${payload.status} — ₹${Number(payload.amount || 0).toFixed(2)}`;
  }
  // Generic: pick the most relevant fields
  const keys = ['rideId','tripId','driverId','status','reason'];
  const parts = keys
    .filter((k) => payload[k])
    .map((k) => `${k}: ${String(payload[k]).slice(0,12)}`);
  return parts.join(' · ') || JSON.stringify(payload).slice(0, 80);
}

export default function EventLog({ events, onClear }) {
  return (
    <div style={{ display:'flex', flexDirection:'column', flex:1, overflow:'hidden' }}>
      <div style={{ flexShrink:0, display:'flex', alignItems:'center', justifyContent:'space-between', padding:'6px 0 8px' }}>
        <span style={{ fontSize:11, color:'var(--text-muted)', fontWeight:600, textTransform:'uppercase', letterSpacing:.5 }}>
          {events.length} events
        </span>
        {events.length > 0 && (
          <button className="btn btn-ghost btn-sm" onClick={onClear}>
            <Trash2 size={11} /> Clear
          </button>
        )}
      </div>

      <div className="event-feed">
        {events.length === 0 && (
          <div className="empty-state">
            <span style={{ fontSize: 28 }}>📡</span>
            <div>Waiting for live events…</div>
          </div>
        )}
        {events.map((e, i) => {
          const meta = EVENT_META[e.name] || { label: e.name, theme: 'ev-default', icon: '•' };
          return (
            <div key={i} className={`event-item ${meta.theme}`}>
              <div className="event-icon">{meta.icon}</div>
              <div className="event-body">
                <div className="event-name">{meta.label}</div>
                <div className="event-meta">{formatPayload(e.name, e.payload)}</div>
              </div>
              <div className="event-time">{e.ts}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
