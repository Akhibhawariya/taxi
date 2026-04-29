import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { api } from '../services/api.js';

const PRESETS = [
  {
    label: 'MG Rd → Whitefield',
    pickup: { address: 'MG Road, Bangalore', lat: 12.9757, lng: 77.6011 },
    dest:   { address: 'Whitefield, Bangalore', lat: 12.9698, lng: 77.7499 },
  },
  {
    label: 'Koramangala → Airport',
    pickup: { address: 'Koramangala, Bangalore', lat: 12.9352, lng: 77.6245 },
    dest:   { address: 'Kempegowda Int. Airport', lat: 13.1979, lng: 77.7063 },
  },
  {
    label: 'Indiranagar → Electronic City',
    pickup: { address: 'Indiranagar, Bangalore', lat: 12.9784, lng: 77.6408 },
    dest:   { address: 'Electronic City, Bangalore', lat: 12.8399, lng: 77.6770 },
  },
];

const DEFAULT_FORM = {
  pickupAddress: PRESETS[0].pickup.address,
  pickupLat: PRESETS[0].pickup.lat,
  pickupLng: PRESETS[0].pickup.lng,
  destinationAddress: PRESETS[0].dest.address,
  destinationLat: PRESETS[0].dest.lat,
  destinationLng: PRESETS[0].dest.lng,
  tier: 'STANDARD',
  paymentMethod: 'CARD',
};

export default function RideForm({ onCreated, riderId, riders = [], onRiderChange, blockNewBooking }) {
  const [form, setForm]       = useState(DEFAULT_FORM);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState(null);
  const [activePreset, setActivePreset] = useState(0);

  function applyPreset(idx) {
    const p = PRESETS[idx];
    setActivePreset(idx);
    setForm((f) => ({
      ...f,
      pickupAddress:      p.pickup.address,
      pickupLat:          p.pickup.lat,
      pickupLng:          p.pickup.lng,
      destinationAddress: p.dest.address,
      destinationLat:     p.dest.lat,
      destinationLng:     p.dest.lng,
    }));
  }

  const upd = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const ride = await api.createRide(
        {
          ...form,
          riderId,
          pickupLat:      Number(form.pickupLat),
          pickupLng:      Number(form.pickupLng),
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
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Quick presets */}
      <div>
        <div className="section-head">Quick Route</div>
        <div className="presets" style={{ marginTop: 8 }}>
          {PRESETS.map((p, i) => (
            <button
              key={i}
              type="button"
              className={`preset-chip ${activePreset === i ? 'active' : ''}`}
              onClick={() => applyPreset(i)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Rider */}
      <div className="field">
        <label>Rider (demo)</label>
        <select value={riderId} onChange={(e) => onRiderChange?.(e.target.value)}>
          {riders.map((r) => (
            <option key={r.id} value={r.id}>{r.name}</option>
          ))}
        </select>
      </div>

      {/* Pickup */}
      <div className="field">
        <label>Pickup</label>
        <input
          value={form.pickupAddress}
          onChange={(e) => { upd('pickupAddress', e.target.value); setActivePreset(-1); }}
          placeholder="Enter pickup address"
        />
      </div>

      {/* Destination */}
      <div className="field">
        <label>Destination</label>
        <input
          value={form.destinationAddress}
          onChange={(e) => { upd('destinationAddress', e.target.value); setActivePreset(-1); }}
          placeholder="Enter destination address"
        />
      </div>

      {/* Options */}
      <div>
        <div className="section-head">Options</div>
        <div className="row-2" style={{ marginTop: 8 }}>
          <div className="field">
            <label>Tier</label>
            <select value={form.tier} onChange={(e) => upd('tier', e.target.value)}>
              <option value="STANDARD">🚗 Standard</option>
              <option value="PREMIUM">⭐ Premium</option>
              <option value="XL">🚐 XL</option>
            </select>
          </div>
          <div className="field">
            <label>Payment</label>
            <select value={form.paymentMethod} onChange={(e) => upd('paymentMethod', e.target.value)}>
              <option value="CARD">💳 Card</option>
              <option value="CASH">💵 Cash</option>
              <option value="UPI">📱 UPI</option>
              <option value="WALLET">👛 Wallet</option>
            </select>
          </div>
        </div>
      </div>

      <button className="btn btn-primary btn-full" type="submit" disabled={loading || blockNewBooking}>
        <Plus size={14} />
        {blockNewBooking ? 'Finish or cancel your current ride first' : loading ? 'Matching driver…' : 'Request Ride'}
      </button>

      {blockNewBooking && (
        <p className="muted" style={{ fontSize: 12, margin: 0 }}>
          You already have a ride in progress. Complete or cancel it to book again.
        </p>
      )}

      {error && <div className="err-msg">⚠ {error}</div>}
    </form>
  );
}
