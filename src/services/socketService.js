'use strict';

// Thin wrapper around the Socket.io instance so services don't depend on
// transport details. The actual io is injected at boot time (src/config/socket).
let io = null;

function setIo(instance) {
  io = instance;
}

function emit(event, payload) {
  if (!io) return;
  io.emit(event, payload);
}

function emitToRoom(room, event, payload) {
  if (!io) return;
  io.to(room).emit(event, payload);
}

module.exports = { setIo, emit, emitToRoom };
