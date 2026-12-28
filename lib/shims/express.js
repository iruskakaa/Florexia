/* Florexia - Cloudflare Workers icin kucuk Express uyumlulugu.
   Sunucudaki rotalar aynen calissin diye app.get/post/put/patch/delete/use,
   Router, json, static, req/res alanlari taklit edilir. */
'use strict';

function compile(path) {
  const keys = [];
  if (path === '*' || path === '/*') return { regex: /^.*$/, keys };
  const parts = String(path).split('/').filter((s) => s.length);
  if (!parts.length) return { regex: /^\/?$/, keys };
  let source = '';
  for (const part of parts) {
    if (part === '*') { source += '/(.*)'; keys.push('wild'); }
    else if (part[0] === ':') { source += '/([^/]+)'; keys.push(part.slice(1)); }
    else source += '/' + part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return { regex: new RegExp('^' + source + '/?$'), keys };
}

function isRouter(fn) { return fn && typeof fn === 'object' && typeof fn.handle === 'function'; }

function createRouter() {
  const stack = [];

  function add(method, path, handlers) {
    const flat = [];
    for (const h of handlers) { if (Array.isArray(h)) flat.push(...h); else flat.push(h); }
    const compiled = method === null ? null : compile(path);
    stack.push({ method, path: path || '/', handlers: flat, regex: compiled ? compiled.regex : null, keys: compiled ? compiled.keys : null });
  }

  const router = {};
  for (const m of ['get', 'post', 'put', 'patch', 'delete']) {
    router[m] = (path, ...handlers) => add(m, path, handlers);
  }
  router.use = (path, ...handlers) => {
    if (typeof path === 'function' || isRouter(path) || Array.isArray(path)) { handlers.unshift(path); path = '/'; }
    add(null, path, handlers);
  };
  router.set = () => router;
  router.enable = () => router;
  router.disable = () => router;
  router.engine = () => router;

  router.handle = function handle(req, res, out) {
    let i = 0;
    function next(err) {
      if (i >= stack.length) return out ? out(err) : notFound(res);
      const layer = stack[i++];
      let subPath = null;
      if (layer.method !== null) {
        if (layer.method !== req.method.toLowerCase()) return next(err);
        const m = layer.regex.exec(req.path);
        if (!m) return next(err);
        req.params = {};
        if (layer.keys) layer.keys.forEach((k, idx) => { req.params[k] = decodeURIComponent(m[idx + 1] || ''); });
      } else {
        const p = layer.path;
        if (p && p !== '/' && p !== '*') {
          if (req.path === p) subPath = '/';
          else if (req.path.startsWith(p + '/')) subPath = req.path.slice(p.length);
          else return next(err);
        } else {
          subPath = req.path;
        }
      }
      let h = 0;
      function run(err2) {
        if (err2) err = err2;
        if (h >= layer.handlers.length) return next(err);
        const fn = layer.handlers[h++];
        if (isRouter(fn)) {
          if (err) return run(err);
          const saved = req.path;
          if (subPath !== null) { req.baseUrl = (req.baseUrl || '') + layer.path; req.path = subPath; }
          return fn.handle(req, res, (e) => { req.path = saved; run(e); });
        }
        if (typeof fn !== 'function') return run(err);
        const isErrHandler = fn.length === 4;
        if (isErrHandler) {
          if (!err) return run();
          try { return fn(err, req, res, run); } catch (e) { return run(e); }
        }
        if (err) return run(err);
        try {
          const r = fn(req, res, run);
          if (r && typeof r.then === 'function') r.catch(run);
        } catch (e) { run(e); }
      }
      run(err);
    }
    next();
  };
  router.stack = stack;
  return router;
}

function notFound(res) {
  if (!res.headersSent) res.status(404).json({ error: 'NOT_FOUND' });
}

function json(options) {
  const limit = (options && options.limit) || '1mb';
  const lim = parseLimit(limit);
  return function jsonBody(req, res, next) {
    if (req.body !== undefined) return next();
    const raw = req._rawBody || '';
    if (!raw) { req.body = {}; return next(); }
    if (raw.length > lim) {
      const e = new Error('too large'); e.type = 'entity.too.large'; e.status = 413;
      return next(e);
    }
    const ct = String((req.headers && req.headers['content-type']) || '');
    if (!/application\/json/i.test(ct)) { req.body = {}; return next(); }
    try { req.body = JSON.parse(raw); } catch (e) {
      const err = new Error('bad json'); err.type = 'entity.parse.failed'; err.status = 400;
      return next(err);
    }
    next();
  };
}

function parseLimit(v) {
  if (typeof v === 'number') return v;
  const m = /^(\d+(?:\.\d+)?)\s*(b|kb|mb|gb)?$/i.exec(String(v).trim());
  if (!m) return 1024 * 1024;
  const n = Number(m[1]);
  const unit = (m[2] || 'b').toLowerCase();
  const mul = { b: 1, kb: 1024, mb: 1024 * 1024, gb: 1024 * 1024 * 1024 }[unit] || 1;
  return n * mul;
}

/* Statik dosya sunumu: site Firebase Hosting'de oldugu icin burada gerekmez. */
function staticMiddleware() { return function (req, res, next) { next(); }; }

function createApp() {
  const app = createRouter();
  return app;
}

const express = createApp;
express.Router = createRouter;
express.json = json;
express.static = staticMiddleware;
express.urlencoded = () => (req, res, next) => next();

/* Gelen istegi Express benzeri req/res ile calistirir; sonucu dondurur. */
function handleRequest(app, incoming) {
  return new Promise((resolve) => {
    const headers = {};
    for (const k of Object.keys(incoming.headers || {})) headers[k.toLowerCase()] = incoming.headers[k];
    const url = new URL(incoming.url, 'http://localhost');
    const req = {
      method: (incoming.method || 'GET').toUpperCase(),
      url: url.pathname + url.search,
      originalUrl: url.pathname + url.search,
      path: url.pathname,
      baseUrl: '',
      headers,
      params: {},
      query: Object.fromEntries(url.searchParams.entries()),
      body: undefined,
      ip: headers['cf-connecting-ip'] || headers['x-forwarded-for'] || '',
      _rawBody: incoming.body || ''
    };
    let finished = false;
    const outHeaders = {};
    let status = 200;
    let body = '';
    const listeners = {};
    const res = {
      statusCode: 200,
      headersSent: false,
      locals: {},
      status(c) { status = c; res.statusCode = c; return res; },
      setHeader(k, v) { outHeaders[String(k).toLowerCase()] = v; return res; },
      getHeader(k) { return outHeaders[String(k).toLowerCase()]; },
      removeHeader(k) { delete outHeaders[String(k).toLowerCase()]; },
      type(t) { outHeaders['content-type'] = String(t); return res; },
      set(k, v) { return res.setHeader(k, v); },
      json(obj) {
        if (!outHeaders['content-type']) outHeaders['content-type'] = 'application/json; charset=utf-8';
        return res.send(JSON.stringify(obj));
      },
      send(b) {
        if (finished) return res;
        finished = true;
        res.headersSent = true;
        if (b === undefined || b === null) body = '';
        else if (typeof b === 'object' && !(b instanceof Uint8Array)) { body = JSON.stringify(b); if (!outHeaders['content-type']) outHeaders['content-type'] = 'application/json; charset=utf-8'; }
        else body = typeof b === 'string' ? b : String(b);
        for (const cb of (listeners.finish || [])) { try { cb(); } catch (e) { /* yok */ } }
        resolve({ status, headers: outHeaders, body });
        return res;
      },
      end(b) { return res.send(b); },
      sendStatus(c) { res.status(c); return res.send(String(c)); },
      sendFile() { res.status(404).json({ error: 'NOT_FOUND' }); return res; },
      on(ev, cb) { (listeners[ev] = listeners[ev] || []).push(cb); return res; },
      once(ev, cb) { return res.on(ev, cb); }
    };
    try {
      app.handle(req, res, (err) => {
        if (finished) return;
        if (err) { console.error('API HATA', req.method, req.originalUrl, err && err.message); res.status(500).json({ error: 'BAD' }); }
        else notFound(res);
      });
    } catch (e) {
      console.error('API HATA (dis)', e && e.message);
      res.status(500).json({ error: 'BAD' });
    }
  });
}

module.exports = { express, createApp, createRouter, handleRequest, json, staticMiddleware };
