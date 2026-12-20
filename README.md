# ThugPanel

Frontend panel klien dan admin ThugPanel, dibangun dengan Next.js dan TypeScript.

## Pengembangan lokal

```bash
npm install
cp .env.example .env.local
npm run dev
```

Panel berjalan di [http://localhost:3001](http://localhost:3001). Atur `NEXT_PUBLIC_API_BASE_URL` di `.env.local` bila API tidak berjalan di `http://localhost:8080`.

Helper request API tersedia di `lib/api.ts`. Untuk build, tetapkan `NEXT_PUBLIC_API_BASE_URL` pada environment build karena nilainya dimasukkan ke bundle browser saat `next build`.

Untuk fokus mengerjakan UI lokal, set `NEXT_PUBLIC_LOCAL_ROLE_SWITCH=true` di `.env.local` dan `ALLOW_LOCAL_ROLE_SWITCH=true` pada `.env` API, lalu restart kedua dev server. Halaman awal akan meminta memilih Admin atau Pelanggan tanpa email/password; API tetap memuat data nyata dari akun aktif pada role yang dipilih. Mode ini hanya diizinkan API saat bind ke loopback dan tidak boleh diaktifkan di deployment.

Untuk menguji autentikasi normal, set `NEXT_PUBLIC_LOCAL_ROLE_SWITCH=false` atau hapus variabel tersebut, restart frontend, lalu masuk memakai akun API. Role akun normal tetap ditetapkan server.

Panel pelanggan menampilkan layanan dan invoice aktual, serta memakai API untuk database hosting, domain, dan VPS. Verifikasi TXT membuktikan kontrol DNS; setelah sukses API meminta agent HTTP untuk memasang virtual host.

Panel admin membaca ringkasan, pengguna, server, produk, invoice, dan log dari endpoint `/api/admin/*`. API membatasi aksi berdasarkan autentikasi dan role.

Panduan kesiapan deployment seluruh komponen ada di [DEPLOYMENT_READINESS.md](../DEPLOYMENT_READINESS.md).
