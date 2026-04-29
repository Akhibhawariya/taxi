import React, { useState, useEffect } from 'react';
import { Pause, Play, CheckCircle, CreditCard, XCircle, Receipt, Star } from 'lucide-react';
import { api } from '../services/api.js';
import RatingModal from './RatingModal.jsx';
import ReceiptModal from './ReceiptModal.jsx';

const STEPS = ['REQUESTED', 'MATCHED', 'ACCEPTED', 'STARTED', 'COMPLETED'];

function getStepIndex(status) {
  const s = status === 'PAUSED' ? 'STARTED' : status;
  return STEPS.indexOf(s);
}

export default function ActiveRide({ ride, trip, searchStatus, onUpdated, onRideCreated, viewerRole = 'driver' }) {
  const [busy, setBusy]               = useState(false);
  const [err, setErr]                 = useState(null);
  const [showRating, setShowRating]   = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);
  const [receipt, setReceipt]         = useState(null);
  const [tripStatus, setTripStatus]   = useState(null);
  // 'PENDING' | 'SUCCESS' | 'FAILED' | null
  const [paymentStatus, setPaymentStatus] = useState(null);

  const isRiderView = viewerRole === 'rider';

  const effectiveStatus = tripStatus || (trip?.status) || ride?.status;

  /* Completed rides: load fare (receipt) + payment state for rider and driver UIs */
  useEffect(() => {
    if (ride?.status !== 'COMPLETED') return;
    if (trip?.id && !receipt) {
      api.getReceipt(trip.id).then(setReceipt).catch(() => {});
    }
    api.getPaymentsForRide(ride.id)
      .then((payments) => {
        if (!payments?.length) {
          setPaymentStatus(null);
          return;
        }
        const latest = payments[0];
        setPaymentStatus(latest.status);
      })
      .catch(() => {});
  }, [ride?.status, trip?.id, ride?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function act(fn) {
    setBusy(true); setErr(null);
    try { await fn(); onUpdated?.(); }
    catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  }

  async function handleEndTrip() {
    await act(async () => {
      await api.endTrip(trip.id, ride.destination_lat, ride.destination_lng);
    });
  }

  async function handlePause() {
    await act(async () => {
      await api.pauseTrip(trip.id);
      setTripStatus('PAUSED');
    });
  }

  async function handleResume() {
    await act(async () => {
      await api.resumeTrip(trip.id);
      setTripStatus('STARTED');
    });
  }

  async function handlePay() {
    setBusy(true); setErr(null);
    setPaymentStatus('PENDING');
    try {
      const payment = await api.triggerPayment(ride.id, crypto.randomUUID());
      setPaymentStatus(payment.status); // 'SUCCESS' or 'FAILED'
      onUpdated?.();
    } catch (e) {
      setErr(e.message);
      setPaymentStatus(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    await act(() => api.cancelRide(ride.id));
  }

  async function openReceipt() {
    try {
      const data = await api.getReceipt(trip.id);
      setReceipt(data);
      setShowReceipt(true);
    } catch (e) { setErr(e.message); }
  }

  if (!ride) {
    return (
      <div className="center-placeholder">
        <div className="big-icon">🗺️</div>
        <h3>No Active Ride</h3>
        <p>
          {isRiderView
            ? 'Request a ride from the panel on the left to track your trip here.'
            : 'Create a ride from the Rider view, or wait for an assignment on the fleet list.'}
        </p>
      </div>
    );
  }

  const stepIdx = getStepIndex(ride.status);
  const isPaused = effectiveStatus === 'PAUSED' || trip?.status === 'PAUSED';

  function riderDriverSubtitle() {
    if (ride.status === 'MATCHED') return 'Accepting your request…';
    if (ride.status === 'COMPLETED') return 'Trip completed — thanks for riding with us';
    if (ride.status === 'CANCELLED') return 'Ride cancelled';
    if (isPaused) return 'Trip paused';
    if (['ACCEPTED', 'STARTED'].includes(ride.status)) return 'On the way / in trip';
    return '—';
  }

  // Show a prominent banner when ride is REQUESTED with no driver assigned.
  const showSearchBanner = ride.status === 'REQUESTED' && !ride.driver_id;
  const noDriversAvailable = searchStatus === 'no_drivers';

  const fareAmount = receipt?.fare_amount ?? trip?.fare_amount;
  const fareNum = fareAmount != null && fareAmount !== '' ? Number(fareAmount) : null;
  const driverFarePending =
    !isRiderView
    && ride.status === 'COMPLETED'
    && fareNum != null
    && !Number.isNaN(fareNum)
    && paymentStatus !== 'SUCCESS';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {driverFarePending && (
        <div
          style={{
            background: 'var(--amber-dim)',
            border: '1px solid rgba(251,191,36,.35)',
            borderRadius: 'var(--radius-sm)',
            padding: '12px 14px',
            color: 'var(--amber)',
          }}
        >
          <div style={{ fontWeight: 700, fontSize: 18, letterSpacing: '-0.02em' }}>
            Collect ₹{fareNum.toFixed(2)}
          </div>
          <div style={{ fontSize: 12, marginTop: 6, opacity: 0.92, lineHeight: 1.4, color: 'var(--text-sec)' }}>
            {ride.payment_method === 'CASH'
              ? 'Rider has not marked payment complete — take this cash fare.'
              : `Rider still needs to pay in the app (${ride.payment_method}). This is the final fare.`}
          </div>
        </div>
      )}

      {ride.status === 'COMPLETED' && isRiderView && ride.rider_rating && (
        <div
          style={{
            fontSize: 13,
            color: 'var(--text-sec)',
            padding: '10px 12px',
            background: 'var(--green-dim)',
            border: '1px solid rgba(52,211,153,.25)',
            borderRadius: 'var(--radius-sm)',
          }}
        >
          <span style={{ fontWeight: 600, color: 'var(--green)' }}>Thanks!</span>
          {' '}
          You rated this trip{' '}
          <span style={{ color: 'var(--amber)' }}>
            {'★'.repeat(Math.min(5, Math.max(0, Number(ride.rider_rating.rating) || 0)))}
          </span>
          {' '}
          ({Number(ride.rider_rating.rating)}/5)
        </div>
      )}

      {showSearchBanner && (
        <div
          className="err-msg"
          style={{
            background: noDriversAvailable
              ? 'rgba(248, 113, 113, .12)'
              : 'rgba(34, 211, 238, .12)',
            borderColor: noDriversAvailable
              ? 'rgba(248, 113, 113, .35)'
              : 'rgba(34, 211, 238, .35)',
            color: noDriversAvailable ? 'var(--red)' : 'var(--cyan)',
            padding: '10px 12px',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          {noDriversAvailable ? (
            <>
              <span style={{ fontSize: 16 }}>🚫</span>
              <div>
                <div style={{ fontWeight: 600 }}>No driver available right now</div>
                <div style={{ fontSize: 11, opacity: 0.85, marginTop: 2 }}>
                  All nearby drivers are on other trips or unavailable. We&apos;ll keep checking — or you can cancel.
                </div>
              </div>
            </>
          ) : (
            <>
              <span className="live-dot" style={{ background: 'var(--cyan)' }} />
              <div style={{ fontWeight: 600 }}>Searching for a driver…</div>
            </>
          )}
        </div>
      )}

      {/* Route visual */}
      <div className="route-visual">
        <div className="route-visual-content">
          <div className="route-point">
            <div className="route-dot pickup" />
            <div className="route-label">{ride.pickup_address}</div>
          </div>
          <div className="route-line" />
          <div className="route-point">
            <div className="route-dot dest" />
            <div className="route-label">{ride.destination_address}</div>
          </div>
        </div>
      </div>

      {/* Timeline */}
      {ride.status !== 'CANCELLED' && (
        <div className="timeline">
          {STEPS.map((s, i) => {
            const done   = i < stepIdx;
            const active = i === stepIdx;
            return (
              <div key={s} className={`tl-step ${done ? 'done' : ''} ${active ? 'active' : ''}`}>
                <div className="tl-dot">{done && '✓'}</div>
                <div className="tl-label">{s[0] + s.slice(1).toLowerCase()}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* Status + key details */}
      <div className="detail-grid">
        <div className="detail-item">
          <div className="detail-item-label">Status</div>
          <div className="detail-item-value">
            <span className={`badge ${isPaused ? 'PAUSED' : ride.status}`}>
              {isPaused ? '⏸ PAUSED' : ride.status}
            </span>
          </div>
        </div>
        <div className="detail-item">
          <div className="detail-item-label">Tier · Payment</div>
          <div className="detail-item-value">{ride.tier} · {ride.payment_method}</div>
        </div>
        {ride.driver_id ? (
          <div className="detail-item">
            <div className="detail-item-label">{isRiderView ? 'Your driver' : 'Driver ID'}</div>
            <div className="detail-item-value muted">
              {isRiderView
                ? riderDriverSubtitle()
                : `${ride.driver_id.slice(0, 8)}…`}
            </div>
          </div>
        ) : (
          <div className="detail-item">
            <div className="detail-item-label">Driver</div>
            <div className="detail-item-value muted">
              {searchStatus === 'no_drivers' ? 'No driver available' : 'Searching…'}
            </div>
          </div>
        )}
        {!isRiderView && (
          <div className="detail-item">
            <div className="detail-item-label">Ride ID</div>
            <div className="detail-item-value muted">{ride.id.slice(0, 8)}…</div>
          </div>
        )}

        {/* Trip fare when completed — receipt is auto-fetched on completion */}
        {(receipt?.fare_amount || trip?.fare_amount) && (
          <>
            <div className="detail-item">
              <div className="detail-item-label">Fare</div>
              <div className="detail-item-value fare">
                ₹{Number(receipt?.fare_amount ?? trip?.fare_amount).toFixed(2)}
              </div>
            </div>
            <div className="detail-item">
              <div className="detail-item-label">Distance · Duration</div>
              <div className="detail-item-value">
                {(receipt?.distance_km || trip?.distance_km)
                  ? `${Number(receipt?.distance_km ?? trip?.distance_km).toFixed(1)} km`
                  : '—'}
                {(receipt?.duration_sec || trip?.duration_sec)
                  ? ` · ${Math.round((receipt?.duration_sec ?? trip?.duration_sec) / 60)}m`
                  : ''}
              </div>
            </div>
            {(paymentStatus || (!isRiderView && ride.status === 'COMPLETED')) && (
              <div className="detail-item">
                <div className="detail-item-label">Payment</div>
                <div className="detail-item-value">
                  {paymentStatus === 'SUCCESS' && (
                    <span className="badge COMPLETED">✓ Paid via {ride.payment_method}</span>
                  )}
                  {!paymentStatus && !isRiderView && ride.status === 'COMPLETED' && (
                    <span className="badge MATCHED">Outstanding — rider hasn&apos;t paid yet</span>
                  )}
                  {paymentStatus === 'FAILED' && (
                    <span className="badge CANCELLED">✗ Payment failed</span>
                  )}
                  {paymentStatus === 'PENDING' && (
                    <span className="badge MATCHED">⌛ Processing…</span>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Actions */}
      <div className="action-row">
        {/* During trip — pause / end are driver-side only (Uber/Ola-style) */}
        {!isRiderView && ride.status === 'STARTED' && trip && !isPaused && (
          <>
            <button className="btn btn-amber" onClick={handlePause} disabled={busy}>
              <Pause size={13} /> Pause
            </button>
            <button className="btn btn-cyan" onClick={handleEndTrip} disabled={busy}>
              <CheckCircle size={13} /> End Trip
            </button>
          </>
        )}
        {!isRiderView && isPaused && trip && (
          <>
            <button className="btn btn-green" onClick={handleResume} disabled={busy}>
              <Play size={13} /> Resume
            </button>
            <button className="btn btn-cyan" onClick={handleEndTrip} disabled={busy}>
              <CheckCircle size={13} /> End Trip
            </button>
          </>
        )}

        {/* Completed — rider-only: pay, receipt, rate trip/driver */}
        {ride.status === 'COMPLETED' && isRiderView && (
          <>
            {paymentStatus !== 'SUCCESS' && (
              <button className="btn btn-green" onClick={handlePay} disabled={busy || paymentStatus === 'PENDING'}>
                <CreditCard size={13} />
                {paymentStatus === 'PENDING' ? ' Processing…' :
                 paymentStatus === 'FAILED'  ? ' Retry Payment' :
                 ` Pay ₹${
                   receipt?.fare_amount
                     ? Number(receipt.fare_amount).toFixed(2)
                     : trip?.fare_amount
                       ? Number(trip.fare_amount).toFixed(2)
                       : '…'
                 }`}
              </button>
            )}
            {trip && (
              <button className="btn btn-ghost" onClick={openReceipt} disabled={busy}>
                <Receipt size={13} /> Receipt
              </button>
            )}
            {!ride.rider_rating && (
              <button className="btn btn-amber" onClick={() => setShowRating(true)}>
                <Star size={13} /> Rate trip
              </button>
            )}
          </>
        )}
        {/* Cancellable */}
        {['REQUESTED', 'MATCHED', 'ACCEPTED'].includes(ride.status) && (
          <button className="btn btn-red" onClick={handleCancel} disabled={busy}>
            <XCircle size={13} /> Cancel
          </button>
        )}
      </div>

      {err && <div className="err-msg">⚠ {err}</div>}

      {/* Modals */}
      {showRating && (
        <RatingModal
          ride={ride}
          onClose={() => setShowRating(false)}
          onDone={() => { setShowRating(false); onUpdated?.(); }}
        />
      )}
      {showReceipt && receipt && (
        <ReceiptModal
          receipt={receipt}
          onClose={() => setShowReceipt(false)}
        />
      )}
    </div>
  );
}
