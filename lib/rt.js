/* Florexia - calisma ortami secimi: Cloudflare Workers ise uyum katmani,
   normal Node (yerel test / eski sunucu) ise gercek paketler kullanilir. */
'use strict';

if (globalThis.__FLOREXIA_WORKER) {
  module.exports = require('./shims/index.js');
} else {
  /* Gercek Node paketleri (esbuild bunlari paketlemesin diye module.require). */
  const express = module.require('express');
  const http = module.require('http');
  const socketio = module.require('socket.io');
  module.exports = {
    express,
    http,
    SocketServer: socketio,
    handleRequest: null
  };
}
