import React from 'react';
import { api } from '../services/api.js';

export default function DriverList({ drivers, onRefresh, activeRide }) {
  async function ping(driverId) {
    const lat = 12.97 + Math.random() * 0.02;
    const lng = 77.60 + Math.random() * 0.05;
    await api.updateDriverLocation(driverId, lat, lng);
  }

  async function accept(driverId) {
    if (!activeRide) return;
    await api.acceptRide(driverId, activeRide.id);
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>Drivers (Live)</h2>
        <button className="ghost" onClick={onRefresh}>Refresh</button>
      </div>

      <table>
        <thead>
          <tr>
            <th>Driver</th>
            <th>Status</th>
            <th>Location</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {drivers.map((d) => (
            <tr key={d.id}>
              <td>
                <div>{d.name}</div>
                <div className="muted">{d.vehicle_number}</div>
              </td>
              <td><span className={`badge ${d.status}`}>{d.status}</span></td>
              <td className="muted">
                {d.current_lat ? `${Number(d.current_lat).toFixed(4)}, ${Number(d.current_lng).toFixed(4)}` : '—'}
              </td>
              <td>
                <div className="section-actions">
                  <button className="ghost" onClick={() => ping(d.id)}>Ping</button>
                  {activeRide && activeRide.driver_id === d.id && activeRide.status === 'MATCHED' && (
                    <button className="ghost" onClick={() => accept(d.id)}>Accept</button>
                  )}
                </div>
              </td>
            </tr>
          ))}
          {drivers.length === 0 && (
            <tr><td colSpan="4" className="muted">No drivers yet.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
