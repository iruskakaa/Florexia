/* Cloudflare Workers ortam isareti: server.js ve uyum katmanlari bunu gorur. */
globalThis.__FLOREXIA_WORKER = true;
if (typeof globalThis.__dirname === 'undefined') globalThis.__dirname = '/';
if (typeof globalThis.__filename === 'undefined') globalThis.__filename = '/index.js';
