import './boot.js';
import { Game } from './game.js';
import apkBase64 from './apk-data.js';

export { Game };

function apkResponse() {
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/Florexia.apk') return apkResponse();
    if (url.pathname === '/' || url.pathname === '') {
      return Response.redirect('https://florexia-45670.web.app/', 302);
    }
    const id = env.GAME.idFromName('main3');
    const stub = env.GAME.get(id);
    return stub.fetch(request);
  }
};
