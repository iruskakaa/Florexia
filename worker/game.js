/* Florexia - Durable Object: tum oyun sunucusu (API + WebSocket) tek yerde.
   Durum bellekte; kullanici verisi Firebase Realtime Database'de kalir. */
import { DurableObject } from 'cloudflare:workers';
import core from '../server.js';
import { handleRequest } from '../lib/shims/express.js';
import apkBase64 from './apk-data.js';

const DEFAULT_ORIGINS = ['https://florexia-45670.web.app', 'https://florexia-45670.firebaseapp.com'];

export class Game extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.env = env;
    const origins = String(env.CORS_ORIGINS || DEFAULT_ORIGINS.join(',')).split(',').map((s) => s.trim()).filter(Boolean);
    this.origins = origins;
    this.ready = ctx.blockConcurrencyWhile(async () => {
      process.env.FIREBASE_SERVICE_ACCOUNT = env.FIREBASE_SERVICE_ACCOUNT;
      process.env.FIREBASE_DB_URL = env.FIREBASE_DB_URL || '';
      process.env.CORS_ORIGINS = origins.join(',');
      if (!env.FIREBASE_DB_URL) {
        try {
          const c = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT || '{}');
          if (c.project_id) process.env.FIREBASE_DB_URL = 'https://' + c.project_id + '-default-rtdb.firebaseio.com';
        } catch (e) { /* yok */ }
      }
      await core.initData();
    });
  }

  async fetch(request) {
    await this.ready;
    const url = new URL(request.url);
    const origin = request.headers.get('origin') || '';
    const originOk = this.origins.includes(origin);

    if (url.pathname === '/Florexia.apk') {
      const bin = atob(apkBase64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new Response(bytes, {
        status: 200,
        headers: {
          'content-type': 'application/vnd.android.package-archive',
          'content-disposition': 'attachment; filename="Florexia.apk"',
          'cache-control': 'public, max-age=300'
        }
      });
    }
    if (url.pathname.startsWith('/socket.io')) {
      const upgrade = (request.headers.get('upgrade') || '').toLowerCase();
      if (upgrade === 'websocket') {
        if (origin && !originOk) return new Response('origin', { status: 403 });
        const pair = new WebSocketPair();
        const client = pair[0];
        const server = pair[1];
        server.accept();
        core.io._attach(server);
        return new Response(null, { status: 101, webSocket: client });
      }
      return new Response('Florexia socket.io', { status: 200, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }

    const method = request.method.toUpperCase();
    const headers = {};
    for (const [k, v] of request.headers) headers[k.toLowerCase()] = v;
    const body = method === 'GET' || method === 'HEAD' ? '' : await request.text();
    const out = await handleRequest(core.app, { method, url: url.pathname + url.search, headers, body });

    const resHeaders = new Headers();
    for (const [k, v] of Object.entries(out.headers || {})) {
      try { resHeaders.set(k, String(v)); } catch (e) { /* yok */ }
    }
    if (origin && originOk) {
      resHeaders.set('Access-Control-Allow-Origin', origin);
      resHeaders.set('Vary', 'Origin');
    }
    if (method === 'OPTIONS') {
      if (origin && originOk) {
        resHeaders.set('Access-Control-Allow-Headers', 'Content-Type, x-token');
        resHeaders.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      }
      return new Response(null, { status: 204, headers: resHeaders });
    }
    if (url.pathname === '/api/ping') resHeaders.set('Cache-Control', 'no-store');
    return new Response(out.body || '', { status: out.status || 200, headers: resHeaders });
  }
}
