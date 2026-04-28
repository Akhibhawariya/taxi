import React from 'react';

export default function EventLog({ events, onClear }) {
  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Event Log</h2>
        <button className="ghost" onClick={onClear}>Clear</button>
      </div>
      <div className="event-log">
        {events.length === 0 && <div className="muted">Waiting for real-time events...</div>}
        {events.map((e, i) => (
          <div className="ev" key={i}>
            <span className="ts">{e.ts}</span>
            <span className="name">{e.name}</span>
            <span className="meta">{JSON.stringify(e.payload)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
