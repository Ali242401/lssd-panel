/* =====================================================================
   AYARLAR — tek yapılandırma dosyası (yol: /js/config.js)
   Buradaki Supabase anahtarı "publishable" (herkese açık) anahtardır; veri güvenliğini
   Supabase'deki Row Level Security (RLS) kuralları sağlar. secret / service_role anahtarını
   ASLA bu dosyaya koymayın.
   ===================================================================== */
const SITE = {
  NAME: "Los Santos County Sheriff",
  SHORT: "LSSD",
  SLOGAN: "Service • Integrity • Respect",
  LOGO: "https://static.wikia.nocookie.net/gtawiki/images/1/10/LSSD-GTAV-Logo.png/revision/latest?cb=20150829032550",
  LOGO_FALLBACK: "img/fallback-logo.svg",

  // Başvuru butonlarının yönlendireceği Discord linki (tek yer)
  DISCORD_APPLY_URL: "https://discord.gg/7WtJhjYP4",

  // Supabase > Project Settings > API
  SUPABASE_URL: "https://ckxjnoctgcpipwaafjot.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_YstuSzgvw_mdWsQ1o-b0SA_fn5FcZMD",

  // Girişte sadece kullanıcı adı yazılırsa bu alan adı eklenir (ör. "ahmet" → ahmet@lssd.local)
  STAFF_EMAIL_DOMAIN: "lssd.local"
};
