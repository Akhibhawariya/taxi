const BASE = '/v1';

async function request(path, options = {}) {
  const { headers: extraHeaders, ...rest } = options;
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(extraHeaders || {}) },
    ...rest,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.success === false) {
    const msg = body?.error?.message || `Request failed: ${res.status}`;
    throw new Error(msg);
  }
  return body.data;
}

export const api = {
  // Rides
  createRide: (payload, idempotencyKey) =>
    request('/rides', {
      method: 'POST',
      body: JSON.stringify(payload),
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
    }),
  getRide:           (id)      => request(`/rides/${id}`),
  listRides:         ()        => request('/rides'),
  getActiveForRider: (riderId) => request(`/rides/active/${riderId}`),
  cancelRide:  (id) => request(`/rides/${id}/cancel`,  { method: 'POST' }),
  declineRide: (id) => request(`/rides/${id}/decline`, { method: 'POST' }),
  rateRide:   (id, riderId, rating, comment) =>
    request(`/rides/${id}/rate`, {
      method: 'POST',
      body: JSON.stringify({ riderId, rating, comment }),
    }),

  // Drivers
  listDrivers:          ()            => request('/drivers'),
  getDriver:            (id)          => request(`/drivers/${id}`),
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
  getDriverRatings: (id) => request(`/drivers/${id}/ratings`),

  // Trips
  endTrip:    (tripId, endLat, endLng) =>
    request(`/trips/${tripId}/end`, {
      method: 'POST',
      body: JSON.stringify({ endLat, endLng }),
    }),
  pauseTrip:  (tripId) => request(`/trips/${tripId}/pause`,  { method: 'POST' }),
  resumeTrip: (tripId) => request(`/trips/${tripId}/resume`, { method: 'POST' }),
  getReceipt: (tripId) => request(`/trips/${tripId}/receipt`),

  // Payments
  triggerPayment: (rideId, idempotencyKey) =>
    request('/payments', {
      method: 'POST',
      body: JSON.stringify({ rideId }),
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
    }),
  getPaymentsForRide: (rideId) => request(`/payments/ride/${rideId}`),

  // Surge
  getSurge: (region = 'blr') => request(`/surge/${region}`),
};
