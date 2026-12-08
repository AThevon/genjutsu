/* Starts the room: a static page carries its sheets in ROOM_BOOT, a live one asks its server. */
(function () {
  'use strict'
  const boot = window.ROOM_BOOT || { mode: 'live' }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => window.Room.start(boot))
  else window.Room.start(boot)
})()
