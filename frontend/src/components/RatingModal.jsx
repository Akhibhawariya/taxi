import React, { useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../services/api.js';

const LABELS = ['', 'Terrible', 'Bad', 'Okay', 'Good', 'Excellent!'];

export default function RatingModal({ ride, onClose, onDone }) {
  const [rating, setRating]   = useState(0);
  const [hover, setHover]     = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy]       = useState(false);
  const [err, setErr]         = useState(null);

  const display = hover || rating;

  async function submit() {
    if (!rating) return;
    setBusy(true); setErr(null);
    try {
      await api.rateRide(ride.id, ride.rider_id, rating, comment || undefined);
      onDone?.();
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:4 }}>
          <div className="modal-title">Rate your trip</div>
          <button className="btn btn-ghost btn-sm" onClick={onClose} style={{ padding:'4px' }}>
            <X size={14} />
          </button>
        </div>
        <div className="modal-sub">
          You&apos;re rating your driver for this ride (not your own profile).<br />
          {ride.pickup_address} → {ride.destination_address}
        </div>

        <div className="stars">
          {[1,2,3,4,5].map((s) => (
            <span
              key={s}
              className={`star ${s <= display ? 'active' : ''}`}
              onMouseEnter={() => setHover(s)}
              onMouseLeave={() => setHover(0)}
              onClick={() => setRating(s)}
            >⭐</span>
          ))}
        </div>

        {display > 0 && (
          <div style={{ textAlign:'center', fontSize:14, fontWeight:600, color:'var(--amber)', marginBottom:12 }}>
            {LABELS[display]}
          </div>
        )}

        <div className="field" style={{ marginBottom: 16 }}>
          <label>Comment (optional)</label>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="How was your ride?"
            rows={2}
            style={{
              background:'var(--s1)', border:'1px solid var(--border)', color:'var(--text)',
              padding:'8px 10px', borderRadius:'8px', fontSize:13, resize:'vertical',
            }}
          />
        </div>

        {err && <div className="err-msg" style={{ marginBottom:8 }}>⚠ {err}</div>}

        <div style={{ display:'flex', gap:8 }}>
          <button className="btn btn-ghost btn-full" onClick={onClose}>Skip</button>
          <button
            className="btn btn-primary btn-full"
            onClick={submit}
            disabled={!rating || busy}
          >
            {busy ? 'Submitting…' : 'Submit Rating'}
          </button>
        </div>
      </div>
    </div>
  );
}
