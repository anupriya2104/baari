// Pushes changes to open browsers with Server-Sent Events: one long HTTP
// response that the server keeps writing to. Updates only ever travel from
// server to browser, so the two-way channel of a WebSocket isn't needed.

const MAX_PER_CLINIC = 1000;
const HEARTBEAT_MS = 25_000;
const rooms = new Map(); // clinic id -> Set of open responses

export function openStream(clinicId, res) {
  const room = rooms.get(clinicId) ?? new Set();
  rooms.set(clinicId, room);
  if (room.size >= MAX_PER_CLINIC) room.values().next().value.end(); // drop the oldest

  // "no-transform" also tells the compression middleware not to hold messages back.
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform' });
  res.flushHeaders();
  res.write(': connected\n\n');
  room.add(res);

  // Hosts close connections that stay silent for too long.
  const heartbeat = setInterval(() => res.write(': still here\n\n'), HEARTBEAT_MS);
  res.on('close', () => {
    clearInterval(heartbeat);
    room.delete(res);
    if (room.size === 0 && rooms.get(clinicId) === room) rooms.delete(clinicId);
  });
}

/**
 * Says only that something changed, never what or who. Each browser then asks
 * for what it is allowed to see, so no patient detail can leak through here.
 */
export function announce(clinicId) {
  for (const res of rooms.get(String(clinicId)) ?? []) res.write('data: changed\n\n');
}

export function closeStreams() {
  for (const room of rooms.values()) for (const res of room) res.end();
}
