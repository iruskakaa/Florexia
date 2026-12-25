# Florexia API

Florexia oyununun sunucusu (REST + Socket.IO). Veriler Firebase Realtime Database'de tutulur.

- Site: Firebase Hosting (`florexia-45670.web.app`)
- Sunucu: Render (ücretsiz web service, `render.yaml`)
- Kalıcı veri: Firebase Realtime Database

## Ortam değişkenleri

- `FIREBASE_SERVICE_ACCOUNT`: Firebase servis hesabı JSON'u (tek satır)
- `FIREBASE_DB_URL`: isteğe bağlı; varsayılan `https://<project_id>-default-rtdb.firebaseio.com`
- `CORS_ORIGINS`: virgülle ayrılmış izinli kaynaklar
- `PORT`: varsayılan 3000 (Render kendi portunu verir)
