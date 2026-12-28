/* Florexia - Cloudflare Workers calisma ortami uyum katmani. */
'use strict';

const expressShim = require('./express.js');
const { Server } = require('./socketio.js');

const http = {
  createServer() {
    return { listen() { return this; }, on() { return this; }, close() { return this; }, address() { return null; } };
  }
};

module.exports = {
  express: expressShim.express,
  http,
  SocketServer: { Server },
  handleRequest: expressShim.handleRequest
};
