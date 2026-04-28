const BASE = '/v1';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.success === false) {
    const msg = body?.error?.message || `Request failed: ${res.status}`;
    throw new Error(msg);
  }
  return body.data;
}

export const api = {
  createRide: (payload, idempotencyKey) =>
    request('/rides', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
    }),
  getRide: (id) => request(`/rides/${id}`),
  listRides: () => request('/rides'),
  cancelRide: (id) => request(`/rides/${id}/cancel`, { method: 'POST' }),

  listDrivers: () => request('/drivers'),
  updateDriverLocation: (id, lat, lng) =>
    request(`/drivers/${id}/location`, {
      method: 'POST',
      body: JSON.stringify({ lat, lng }),
    }),
  acceptRide: (driverId, rideId) =>
    request(`/drivers/${driverId}/accept`, {
      method: 'POST',
      body: JSON.stringify({ rideId }),
    }),

  endTrip: (tripId, endLat, endLng) =>
    request(`/trips/${tripId}/end`, {
      method: 'POST',
      body: JSON.stringify({ endLat, endLng }),
    }),

  triggerPayment: (rideId, idempotencyKey) =>
    request('/payments', {
      method: 'POST',
      body: JSON.stringify({ rideId }),
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
    }),
};
