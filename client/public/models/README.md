# Optional `.glb` Kenney Mini Avatar Models

Folder ini disiapkan untuk dukungan loader `.glb` opsional pada avatar 3D (`client/src/core/avatar/GlbAvatarLoader.tsx` & `ToonAvatar3D.tsx`).

- Secara default, game langsung berjalan menggunakan **Avatar Prosedural Kenney Low-Poly Mini** (*flat-shaded*, ringan untuk Desktop & HP).
- Jika Anda ingin menggunakan aset `.glb` (misalnya dari *Kenney Mini Characters* pack), letakkan file `.glb` di folder ini (contoh: `client/public/models/character-mini.glb`) lalu kirim prop `glbUrl="/models/character-mini.glb"` ke `ToonAvatar3D`.
- Jika file `.glb` belum ada atau gagal dimuat, komponen otomatis melakukan *fallback* mulus ke avatar prosedural Kenney tanpa error.
