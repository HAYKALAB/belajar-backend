# Kontrak API buat backend

Frontend ini manggil endpoint di bawah. Semua request dan response pakai JSON.
Alamat default backend: `http://localhost:3000` (bisa diganti lewat tombol **Pengaturan**).

## Wajib: aktifkan CORS

Frontend dibuka dari file / origin lain, jadi backend harus izinkan CORS:
- Header yang diizinkan: `Content-Type`, `Authorization`
- Method: `GET, POST, PUT, DELETE, OPTIONS`

Contoh Express: `app.use(require('cors')())`.
FastAPI: `CORSMiddleware` dengan `allow_origins=["*"]`, `allow_headers=["*"]`, `allow_methods=["*"]`.

## Format error

Kalau gagal, kirim status 4xx/5xx dengan body:

```json
{ "message": "Email sudah terdaftar" }
```

Pesan di `message` bakal ditampilin di layar.
Kalau token salah atau kedaluwarsa, kirim **401** dan user otomatis di-logout.

## Endpoint

### `POST /register`
Request:
```json
{ "name": "Arya", "email": "arya@mail.com", "password": "rahasia123" }
```
Response **201**:
```json
{ "message": "Registrasi berhasil" }
```
Error: 400 (field kosong / password < 6 karakter), 409 (email sudah terdaftar).

### `POST /login`
Request:
```json
{ "email": "arya@mail.com", "password": "rahasia123" }
```
Response **200**:
```json
{
  "token": "eyJhbGciOi...",
  "user": { "id": 1, "name": "Arya", "email": "arya@mail.com" }
}
```
Error: 401 (email atau password salah).

---

Endpoint di bawah butuh header:
```
Authorization: Bearer <token>
```
User cuma boleh lihat dan ubah catatan miliknya sendiri.

### `GET /notes`
Response **200** (urutkan dari yang terbaru):
```json
[
  { "id": 3, "title": "Belanja", "content": "Telur, susu", "created_at": "2026-11-27T08:30:00Z" }
]
```
(Boleh juga dibungkus jadi `{ "data": [ ... ] }`.)

### `POST /notes`
Request:
```json
{ "title": "Belanja", "content": "Telur, susu" }
```
Response **201**: objek catatan yang baru dibuat. Error 400 kalau `title` kosong.

### `PUT /notes/:id`
Request: sama kayak `POST /notes`.
Response **200**: objek catatan yang sudah diubah. Error 404 kalau catatan nggak ada atau bukan milik user.

### `DELETE /notes/:id`
Response **204** (tanpa body). Error 404 kalau catatan nggak ada atau bukan milik user.

## Tabel database yang disarankan

```sql
CREATE TABLE users (
  id         SERIAL PRIMARY KEY,
  name       VARCHAR(100) NOT NULL,
  email      VARCHAR(255) UNIQUE NOT NULL,
  password   VARCHAR(255) NOT NULL,          -- simpan hasil bcrypt, bukan plain text
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE notes (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      VARCHAR(200) NOT NULL,
  content    TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```
