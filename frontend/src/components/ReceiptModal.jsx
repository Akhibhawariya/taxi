import React from 'react';
import { X } from 'lucide-react';

function fmt(d) {
  if (!d) return '—';
  return new Date(d).toLocaleString('en-IN', { dateStyle:'medium', timeStyle:'short' });
}

export default function ReceiptModal({ receipt: r, onClose }) {
  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" style={{ maxWidth: 420 }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:16 }}>
          <div>
            <div className="modal-title">🧾 Trip Receipt</div>
            <div style={{ fontSize:11, color:'var(--text-muted)', marginTop:2 }}>
              {fmt(r.started_at)} — {fmt(r.ended_at)}
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose} style={{ padding:'4px' }}>
            <X size={14} />
          </button>
        </div>

        {/* Route */}
        <div style={{
          background:'var(--s1)', border:'1px solid var(--border)',
          borderRadius:8, padding:12, marginBottom:12, fontSize:13,
        }}>
          <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:6 }}>
            <span style={{ width:8, height:8, borderRadius:'50%', background:'var(--green)', flexShrink:0 }} />
            {r.pickup_address}
          </div>
          <div style={{ borderLeft:'2px dashed var(--border)', height:12, marginLeft:3, marginBottom:6 }} />
          <div style={{ display:'flex', alignItems:'center', gap:8 }}>
            <span style={{ width:8, height:8, borderRadius:'50%', background:'var(--red)', flexShrink:0 }} />
            {r.destination_address}
          </div>
        </div>

        {/* People */}
        <div className="receipt-row">
          <span className="label">Rider</span>
          <span className="value">{r.rider_name} · {r.rider_phone}</span>
        </div>
        <div className="receipt-row">
          <span className="label">Driver</span>
          <span className="value">{r.driver_name}</span>
        </div>
        <div className="receipt-row">
          <span className="label">Vehicle</span>
          <span className="value">{r.vehicle_number}</span>
        </div>

        {/* Trip details */}
        <div className="receipt-row">
          <span className="label">Distance</span>
          <span className="value">{r.distance_km ? `${Number(r.distance_km).toFixed(2)} km` : '—'}</span>
        </div>
        <div className="receipt-row">
          <span className="label">Duration</span>
          <span className="value">{r.duration_sec ? `${Math.round(r.duration_sec / 60)} min` : '—'}</span>
        </div>
        <div className="receipt-row">
          <span className="label">Tier</span>
          <span className="value">{r.tier}</span>
        </div>
        <div className="receipt-row">
          <span className="label">Payment Method</span>
          <span className="value">{r.payment_method}</span>
        </div>
        {r.payment_id && (
          <div className="receipt-row">
            <span className="label">Payment</span>
            <span className="value">
              <span className={`badge ${r.payment_status}`}>{r.payment_status}</span>
              {r.provider_ref && (
                <span style={{ fontSize:10, color:'var(--text-muted)', marginLeft:6 }}>{r.provider_ref}</span>
              )}
            </span>
          </div>
        )}

        {/* Total */}
        <div className="receipt-total">
          <span>Total Fare</span>
          <span className="fare-val">₹{r.fare_amount ? Number(r.fare_amount).toFixed(2) : '—'}</span>
        </div>

        <button className="btn btn-ghost btn-full" onClick={onClose} style={{ marginTop: 16 }}>
          Close
        </button>
      </div>
    </div>
  );
}
