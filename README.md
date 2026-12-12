# LSSD Personel Paneli (statik, Vercel)

Kök dizin = yayın dizini. Derleme yok.

    index.html  login.html  panel.html  vercel.json
    css/style.css
    js/config.js  common.js  landing.js  login.js  panel.js
    img/fallback-logo.svg

Ayarlar tek yerde: `js/config.js` (Supabase URL/anahtar, Discord linki, e-posta alan adı).

## Vercel'e yükleme
- Git deposuna push edip Vercel'de "Add New → Project" → Framework: **Other**, Build/Output ayarlarına dokunmayın (vercel.json belirler).
- Ya da klasörde `npx vercel --prod`.

## Supabase tarafı (bir kez)
- Şema `supabase.sql` ile kurulmuş olmalı; Authentication → Providers → Email: sign-up ve "Confirm email" kapalı.
- Personel: Authentication → Users → Add user → `kullanici@lssd.local` + şifre + Auto Confirm.

