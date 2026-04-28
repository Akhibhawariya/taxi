import React, { useState } from 'react';
import { api } from '../services/api.js';

const DEFAULTS = {
  riderId: '11111111-1111-1111-1111-111111111111',
  pickupAddress: 'MG Road',
  pickupLat: 12.9756,
  pickupLng: 77.6050,
  destinationAddress: 'Indiranagar',
  destinationLat: 12.9784,
  destinationLng: 77.6408,
  tier: 'STANDARD',
  paymentMethod: 'CASH',
};

export default function RideForm({ onCreated }) {
  const [form, setForm] = useState(DEFAULTS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const update = (k, v) => setForm((prev) => ({ ...prev, [k]: v }));

  async function submit(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const ride = await api.createRide(
        {
          ...form,
          pickupLat: Number(form.pickupLat),
          pickupLng: Number(form.pickupLng),
          destinationLat: Number(form.destinationLat),
          destinationLng: Number(form.destinationLng),
        },
        crypto.randomUUID(),
      );
      onCreated?.(ride);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <h2>Create Ride</h2>

      <div className="field">
        <label>Rider ID</label>
        <input value={form.riderId} onChange={(e) => update('riderId', e.target.value)} />
      </div>

      <div className="field">
        <label>Pickup Address</label>
        <input value={form.pickupAddress} onChange={(e) => update('pickupAddress', e.target.value)} />
      </div>
      <div className="row">
        <div className="field">
          <label>Pickup Lat</label>
          <input value={form.pickupLat} onChange={(e) => update('pickupLat', e.target.value)} />
        </div>
        <div className="field">
          <label>Pickup Lng</label>
          <input value={form.pickupLng} onChange={(e) => update('pickupLng', e.target.value)} />
        </div>
      </div>

      <div className="field">
        <label>Destination Address</label>
        <input value={form.destinationAddress} onChange={(e) => update('destinationAddress', e.target.value)} />
      </div>
      <div className="row">
        <div className="field">
          <label>Destination Lat</label>
          <input value={form.destinationLat} onChange={(e) => update('destinationLat', e.target.value)} />
        </div>
        <div className="field">
          <label>Destination Lng</label>
          <input value={form.destinationLng} onChange={(e) => update('destinationLng', e.target.value)} />
        </div>
      </div>

      <div className="row">
        <div className="field">
          <label>Tier</label>
          <select value={form.tier} onChange={(e) => update('tier', e.target.value)}>
            <option>STANDARD</option>
            <option>PREMIUM</option>
            <option>XL</option>
          </select>
        </div>
        <div className="field">
          <label>Payment Method</label>
          <select value={form.paymentMethod} onChange={(e) => update('paymentMethod', e.target.value)}>
            <option>CASH</option>
            <option>CARD</option>
            <option>WALLET</option>
            <option>UPI</option>
          </select>
        </div>
      </div>

      <button className="primary" type="submit" disabled={loading}>
        {loading ? 'Creating...' : 'Create Ride'}
      </button>

      {error && <div className="error">{error}</div>}
    </form>
  );
}
