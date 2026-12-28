# Florexia API

Florexia oyununun sunucusu (REST + Socket.IO). Veriler Firebase Realtime Database'de tutulur.

- Site: Firebase Hosting (`florexia-45670.web.app`)
- Sunucu: Cloudflare Workers + Durable Object (`https://florexa-api.florexa-api.workers.dev`)
- Kalıcı veri: Firebase Realtime Database
- APK indirme: Worker üzerinden `/Florexia.apk` (Hosting `.apk` dosyasını engelliyor)

## Yapı

- `server.js`: oyun sunucusu (REST + oda/oyun mantığı). Node ve Cloudflare ortamında aynı kod çalışır.
- `lib/rt.js`: ortam seçimi. Cloudflare'de `lib/shims/` (küçük Express + Socket.IO uyum katmanı), Node'da gerçek paketler kullanılır.
- `lib/cloud.js`: Firebase Realtime Database eşitlemesi (REST + servis hesabı JWT).
- `worker/index.js`: Worker girişi; `/Florexia.apk` burada sunulur, diğer istekler Durable Object'e gider.
- `worker/game.js`: Durable Object (tüm API + WebSocket bağlantıları tek örnekte).
- `worker/apk-data.js`: `dist/Florexia.apk` dosyasının base64 kopyası (APK değişince yeniden üret).
- `wrangler.toml`: Worker yapılandırması ve Durable Object bağlaması.

## Yayınlama

```bash
# Sunucu (Cloudflare). Gerekli: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID
npx wrangler deploy

# Site (Firebase Hosting)
node /tmp/deploy_hosting.js   # veya: firebase deploy --only hosting
```

Gizli değerler (Cloudflare): `FIREBASE_SERVICE_ACCOUNT`, `FIREBASE_DB_URL`.

## Ortam değişkenleri

- `FIREBASE_SERVICE_ACCOUNT`: Firebase servis hesabı JSON'u (tek satır)
- `FIREBASE_DB_URL`: isteğe bağlı; varsayılan `https://<project_id>-default-rtdb.firebaseio.com`
- `CORS_ORIGINS`: virgülle ayrılmış izinli kaynaklar
- `PORT`: varsayılan 3000 (yerel Node)
