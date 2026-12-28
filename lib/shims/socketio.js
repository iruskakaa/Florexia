/* Florexia - Cloudflare Workers icin Socket.IO (Engine.IO v4) sunucu uyumlulugu.
   Istemci socket.io-client v4 websocket tasimasi ile baglanir. */
'use strict';

const PING_INTERVAL = 25000;
const PING_TIMEOUT = 20000;

function randId() {
  let s = '';
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_';
  const buf = new Uint8Array(20);
  (globalThis.crypto || require('crypto')).getRandomValues(buf);
  for (let i = 0; i < buf.length; i++) s += chars[buf[i] % chars.length];
  return s;
}

class Sock {
  constructor(io, ws, id) {
    this.io = io;
    this.ws = ws;
    this.id = id;
    this.data = {};
    this.connected = true;
    this.handlers = new Map();
    this.rooms = new Set();
    this._pingTimer = null;
    this._pongTimer = null;
  }
  on(event, fn) {
    if (!this.handlers.has(event)) this.handlers.set(event, []);
    this.handlers.get(event).push(fn);
    return this;
  }
  _fire(event, args) {
    const list = this.handlers.get(event);
    if (!list) return;
    for (const fn of list) {
      try { fn(...args); } catch (e) { console.error('SOCKET HATA', event, e && e.message); }
    }
  }
  emit(event, data) {
    if (!this.connected) return false;
    const payload = JSON.stringify(data === undefined ? [event] : [event, data]);
    this.io._send(this.ws, '42' + payload);
    return true;
  }
  join(room) {
    if (this.rooms.has(room)) return this;
    this.rooms.add(room);
    this.io._join(this.id, room);
    return this;
  }
  leave(room) {
    if (!this.rooms.has(room)) return this;
    this.rooms.delete(room);
    this.io._leave(this.id, room);
    return this;
  }
  disconnect() {
    if (!this.connected) return this;
    try { this.ws.close(1000, 'disconnect'); } catch (e) { /* yok */ }
    this._close();
    return this;
  }
  _close() {
    if (!this.connected) return;
    this.connected = false;
    if (this._pingTimer) { clearInterval(this._pingTimer); this._pingTimer = null; }
    if (this._pongTimer) { clearTimeout(this._pongTimer); this._pongTimer = null; }
    this.io._remove(this);
    const list = this.handlers.get('disconnect');
    if (list) this._fire('disconnect', []);
  }
}

class Server {
  constructor() {
    this._connectionHandlers = [];
    this.sockets = { sockets: new Map(), adapter: { rooms: new Map() } };
    this.engine = { clientsCount: 0 };
  }
  on(event, fn) {
    if (event === 'connection' || event === 'connect') this._connectionHandlers.push(fn);
    return this;
  }
  _send(ws, text) {
    try { ws.send(text); } catch (e) { /* yok */ }
  }
  _join(id, room) {
    let set = this.sockets.adapter.rooms.get(room);
    if (!set) { set = new Set(); this.sockets.adapter.rooms.set(room, set); }
    set.add(id);
  }
  _leave(id, room) {
    const set = this.sockets.adapter.rooms.get(room);
    if (!set) return;
    set.delete(id);
    if (!set.size) this.sockets.adapter.rooms.delete(room);
  }
  _remove(sock) {
    for (const room of Array.from(sock.rooms)) this._leave(sock.id, room);
    sock.rooms.clear();
    this.sockets.sockets.delete(sock.id);
  }
  emit(event, data) {
    for (const s of this.sockets.sockets.values()) s.emit(event, data);
    return true;
  }
  to(room) {
    const self = this;
    return {
      emit(event, data) {
        const set = self.sockets.adapter.rooms.get(room);
        if (!set) return true;
        for (const id of Array.from(set)) {
          const s = self.sockets.sockets.get(id);
          if (s) s.emit(event, data);
        }
        return true;
      }
    };
  }
  /* WebSocket baglantisi (Engine.IO) baslatir. */
  _attach(ws) {
    const self = this;
    const sid = randId();
    this.engine.clientsCount++;
    let sock = null;
    let alive = true;
    const sendRaw = (t) => self._send(ws, t);

    sendRaw('0' + JSON.stringify({ sid, upgrades: [], pingInterval: PING_INTERVAL, pingTimeout: PING_TIMEOUT, maxPayload: 1000000 }));

    const pingTimer = setInterval(() => {
      if (!alive) return;
      sendRaw('2');
      if (sock) {
        if (sock._pongTimer) clearTimeout(sock._pongTimer);
        sock._pongTimer = setTimeout(() => { try { ws.close(1000, 'ping timeout'); } catch (e) { /* yok */ } }, PING_TIMEOUT);
      }
    }, PING_INTERVAL);

    function cleanup() {
      if (!alive) return;
      alive = false;
      clearInterval(pingTimer);
      self.engine.clientsCount = Math.max(0, self.engine.clientsCount - 1);
      if (sock && sock.connected) {
        sock._close();
      } else if (sock && sock._pongTimer) {
        clearTimeout(sock._pongTimer);
      }
    }

    ws.addEventListener('message', (ev) => {
      let data = ev.data;
      if (typeof data !== 'string') {
        try { data = new TextDecoder().decode(data); } catch (e) { return; }
      }
      if (!data) return;
      const type = data[0];
      if (type === '3') {
        if (sock && sock._pongTimer) { clearTimeout(sock._pongTimer); sock._pongTimer = null; }
        return;
      }
      if (type === '2') { sendRaw('3'); return; }
      if (type === '4') {
        const sub = data[1];
        if (sub === '0' || sub === '1') { // namespace connect
          if (sock) return;
          sock = new Sock(self, ws, randId());
          self.sockets.sockets.set(sock.id, sock);
          sendRaw('40' + JSON.stringify({ sid: sock.id }));
          sock._pingTimer = pingTimer;
          for (const fn of self._connectionHandlers) {
            try { fn(sock); } catch (e) { console.error('BAGLANTI HATA', e && e.message); }
          }
          return;
        }
        if (sub === '1') { try { ws.close(1000, 'disconnect'); } catch (e) { /* yok */ } return; }
        if (sub === '2' && sock) {
          let body = data.slice(2);
          let first = body[0];
          if (first >= '0' && first <= '9') {
            const i = body.search(/[^0-9]/);
            body = body.slice(i);
            first = body[0];
          }
          if (first !== '[') return;
          let arr;
          try { arr = JSON.parse(body); } catch (e) { return; }
          if (!Array.isArray(arr) || !arr.length) return;
          const event = String(arr[0]);
          const args = arr.slice(1);
          sock._fire(event, args);
          return;
        }
        if (sub === '3' && sock) {
          // istemci ack'i: kullanilmiyor
          return;
        }
      }
    });
    ws.addEventListener('close', cleanup);
    ws.addEventListener('error', cleanup);
  }
}

module.exports = { Server };
