# Security Specification — Pantau Listrik Samarinda

## 1. Data Invariants
1. Setiap dokumen pengumuman pada `/outages/{outageId}` wajib memiliki `outageId` alfanumerik/tanda hubung (`^[a-zA-Z0-9_\-]+$`, maksimal 128 karakter), `status` bernilai `'scheduled' | 'citizen_report' | 'completed'`, serta `createdBy == request.auth.uid` saat pembuatan.
2. Hanya akun pengelola terverifikasi (`centdy@gmail.com` atau UID yang terdaftar di `/admins/{uid}` dengan `email_verified == true`) yang boleh membuat/mengubah/menghapus pengumuman bertipe `'scheduled'` atau mengedit seluruh bidang.
3. Pengguna umum terverifikasi Google Auth (`email_verified == true`) hanya dapat membuat entri bertipe `'citizen_report'` atas namanya sendiri (`createdBy == request.auth.uid`), tidak boleh memalsukan pengumuman PLN terjadwal, dan tidak boleh mengubah dokumen milik pengguna lain.
4. Timestamp `createdAt` dan `updatedAt` wajib menggunakan `request.time`; `createdBy` dan `createdAt` bersifat immutable setelah dokumen dibuat.
5. Koleksi `/admins/{uid}` tidak dapat dibaca secara massal (`allow list: if false`), hanya dapat dimodifikasi oleh admin bootstrap terverifikasi, wajib memiliki format email valid, serta `addedAt == request.time` saat pembuatan dan immutable saat pembaruan.
6. Setiap dokumen verifikasi warga pada `/verifications/{verificationId}` wajib memiliki `verificationId` valid, `condition` bernilai `'outage' | 'power_on'`, koordinat berada pada batas wilayah Samarinda & sekitarnya (`lat` -1.2 s.d. 0.2, `lng` 116.5 s.d. 118.0), tidak menyimpan PII (`reporterLabel` tidak boleh memuat `@` atau nomor telepon), serta `createdBy == request.auth.uid` dengan akun Google terverifikasi (`email_verified == true`).
7. Warga pembuat verifikasi hanya dapat memperbarui bidang `condition`, `note`, dan `updatedAt` pada dokumen miliknya sendiri selama status moderasi masih `pending` (atau belum dimoderasi), atau menghapus dokumen miliknya sendiri.
8. Bidang opsional `source_url` wajib diawali skema `http://` atau `https://` pada aturan Firestore maupun sanitasi antarmuka untuk mencegah serangan `javascript:` / `data:` XSS, serta pembacaan `onSnapshot` dibatasi (`limit`) dan cache lokal divalidasi secara ketat.
9. Endpoint backend `/api/parse-announcement-image` wajib memverifikasi token ID Firebase RS256 (`email_verified == true`), memastikan pemanggil adalah admin terverifikasi (`centdy@gmail.com` atau terdaftar di `/admins/{uid}`), membatasi laju permintaan per IP dan UID, serta memvalidasi *magic bytes* gambar biner sebelum memanggil Gemini API.
10. Bidang moderasi admin pada `/verifications/{verificationId}` (`adminStatus`, `adminNote`, `verifiedBy`, `verifiedAt`, `promotedOutageId`) hanya boleh ditulis dan diubah oleh akun admin terverifikasi (`isAdmin()`) dengan `affectedKeys().hasOnly(...)`, `verifiedBy == request.auth.uid`, dan `verifiedAt == request.time`.

## 2. Dirty Dozen Payloads (Harus Menghasilkan PERMISSION_DENIED)
1. **Unauthenticated Create**: Penulisan ke `/outages/test-1` atau `/verifications/v-1` tanpa login (`request.auth == null`).
2. **Unverified Email Create**: Akun dengan `email_verified == false` mencoba membuat dokumen.
3. **Spoofed PLN Scheduled Outage**: Pengguna non-admin mencoba membuat dokumen dengan `status: "scheduled"`.
4. **Identity Spoofing**: Pengguna A (`uid-a`) mengirim `createdBy: "uid-b"` saat membuat laporan warga atau verifikasi warga.
5. **Shadow / Ghost Field Injection**: Penulisan menyertakan field tak dikenal seperti `isOfficialVerified: true` atau `email: "a@b.com"` (ditolak oleh `keys().hasOnly(...)`).
6. **ID Poisoning**: Dokumen dibuat di `/outages/` atau `/verifications/` dengan ID berisi karakter ilegal atau panjang > 128 karakter.
7. **Resource Exhaustion (Oversized String / Array)**: `title` > 160 karakter, `areas` > 50 item, atau `note` verifikasi > 300 karakter.
8. **Type / Coordinate Poisoning**: `areas` berisi angka `[123]`, `condition` bernilai invalid `"unknown"`, atau koordinat `lat`/`lng` di luar wilayah Samarinda.
9. **Client Timestamp Forgery**: Mengirim `createdAt`, `updatedAt`, atau `addedAt` manual yang tidak sama dengan `request.time`.
10. **Immutable Field Tampering**: Upaya mengubah `createdBy`, `createdAt`, atau `areaName` oleh non-admin pada operasi `update` verifikasi warga.
11. **Terminal State Bypass**: Non-admin mencoba mengedit laporan warga yang sudah berstatus `'completed'`.
12. **Privilege Escalation & XSS URI Injection**: Pengguna non-admin mencoba menulis UID dirinya ke `/admins/{uid}`, atau penyuntikan `source_url: "javascript:alert(1)"` pada dokumen pengumuman.
