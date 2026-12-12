/* Ortak yardımcılar: Supabase istemcisi, hata çevirici, ikonlar, logo, arka plan, bildirimler */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* js/config.js yüklenemediyse (yanlış yol / 404) sayfa çökmesin; net bir hata gösterilsin */
if (typeof SITE === "undefined") {
  window.SITE = { __missing: true, LOGO: "img/fallback-logo.svg", LOGO_FALLBACK: "img/fallback-logo.svg", DISCORD_APPLY_URL: "#", STAFF_EMAIL_DOMAIN: "lssd.local" };
  console.error("js/config.js yüklenemedi. HTML içindeki <script src=\"js/config.js\"> yolunu ve dosyanın varlığını kontrol edin.");
}

/** Supabase ayarları GERÇEKTEN geçerli mi? (yalnızca bilinen yer tutucuları ve boş/bozuk değerleri reddeder) */
const configured = () => {
  if (SITE.__missing) return false;
  const u = String(SITE.SUPABASE_URL || "").trim(), k = String(SITE.SUPABASE_ANON_KEY || "").trim();
  return /^https:\/\/[a-z0-9-]+\.supabase\.(co|in)\/?$/i.test(u) && !/\/\/xxxx\./i.test(u)
    && k.length >= 20 && !/PUBLIC_ANON|YOUR_|BURAYA/i.test(k);
};

/** Supabase istemcisi; ayar eksikse net bir hata fırlatır (sessizce "Failed to fetch" vermez). */
function db() {
  if (!window.__sb) {
    if (!configured()) throw new Error(SITE.__missing ? "js/config.js dosyası yüklenemedi (dosya eksik veya yolu hatalı)." : "js/config.js içindeki SUPABASE_URL / SUPABASE_ANON_KEY değerleri geçersiz görünüyor.");
    if (!window.supabase) throw new Error("Supabase kütüphanesi yüklenemedi (internet bağlantısı veya CDN engeli). Sayfayı yenileyin.");
    window.__sb = supabase.createClient(SITE.SUPABASE_URL.replace(/\/+$/, ""), SITE.SUPABASE_ANON_KEY.trim());
  }
  return window.__sb;
}

/** Hata mesajlarını anlaşılır Türkçeye çevirir */
function explain(err) {
  const m = String((err && err.message) || err || "Bilinmeyen hata");
  if (/failed to fetch|networkerror|load failed|fetch failed/i.test(m)) return "Supabase sunucusuna ulaşılamadı. İnternetinizi ve config.js içindeki SUPABASE_URL değerini kontrol edin.";
  if (/invalid login|invalid credentials/i.test(m)) return "Kullanıcı adı veya şifre hatalı.";
  if (/email not confirmed/i.test(m)) return "Hesap onaylanmamış. Yetkili, kullanıcıyı Supabase'de 'Auto Confirm' ile oluşturmalı.";
  if (/does not exist|schema cache|could not find the (table|function)/i.test(m)) return "Veritabanı tabloları/fonksiyonları bulunamadı. supabase.sql dosyasını SQL Editor'de çalıştırdınız mı?";
  if (/permission denied|row-level security|violates row-level/i.test(m)) return "Bu işlem için yetkiniz yok.";
  if (/invalid api key|jwt/i.test(m)) return "Supabase anahtarı geçersiz. config.js içindeki SUPABASE_ANON_KEY değerini kontrol edin.";
  return m;
}
/** { data, error } döndüren Supabase çağrısını bekler; hata varsa anlaşılır Error fırlatır */
async function run(p) { let r; try { r = await p; } catch (e) { throw new Error(explain(e)); } if (r.error) throw new Error(explain(r.error)); return r.data; }

/* ---------------- İkonlar (satır içi SVG, harici istek yok) ---------------- */
const ICONS = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
  book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 21.5V4.5M9 7h7"/>',
  send: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  calendar: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M22 21a7 7 0 0 0-4.5-6.5"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8"/><path d="M10 21a2 2 0 0 0 4 0"/>',
  award: '<circle cx="12" cy="9" r="6"/><path d="M8.5 14L7 22l5-3 5 3-1.5-8"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  id: '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="12" r="2.2"/><path d="M13 10h6M13 14h5M5 17c.6-1.5 1.8-2 3-2s2.4.5 3 2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/>',
  star: '<path d="M12 2l3 6.5 7 1-5 5 1.2 7L12 18l-6.2 3.5L7 14.5l-5-5 7-1z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  ext: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3"/>',
  left: '<path d="M15 18l-6-6 6-6"/>',
  right: '<path d="M9 18l6-6-6-6"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  pulse: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  pin: '<path d="M12 17v5M8 3h8l-1 7 3 3H6l3-3z"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
  cake: '<path d="M4 21h16M5 21v-8h14v8M12 13V9M12 9a2 2 0 0 0 0-4 2 2 0 0 0 0 4z"/>'
};
const ico = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ""}</svg>`;

function applyLogos() {
  $$("img.logo").forEach(img => { img.referrerPolicy = "no-referrer"; img.onerror = () => { img.onerror = null; img.src = SITE.LOGO_FALLBACK; }; img.src = SITE.LOGO; });
}

/** Atmosferik arka plan: gece şehri siluetı (yanan pencereler), polis ışığı parıltıları ve okunabilirlik karartması */
function atmosphere() {
  if ($(".atmo")) return;
  let seed = 11, x = 0, b = "", w = "";
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  while (x < 1600) {
    const bw = 24 + rnd() * 56, bh = 50 + rnd() * 220, y = 300 - bh;
    b += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${bw.toFixed(0)}" height="${bh.toFixed(0)}"/>`;
    for (let wy = y + 10; wy < 292; wy += 14) for (let wx = x + 6; wx < x + bw - 8; wx += 12) if (rnd() > .62) w += `<rect x="${wx.toFixed(0)}" y="${wy.toFixed(0)}" width="4" height="6"/>`;
    x += bw + 3 + rnd() * 8;
  }
  const el = document.createElement("div"); el.className = "atmo"; el.setAttribute("aria-hidden", "true");
  el.innerHTML = `<div class="pl r"></div><div class="pl b"></div><div class="city"><svg viewBox="0 0 1600 300" preserveAspectRatio="none"><g fill="currentColor" opacity=".5">${b}</g><g fill="currentColor">${w}</g></svg></div>`;
  document.body.prepend(el);
}

function toast(msg, kind = "ok") {
  let box = $("#toast"); if (!box) { box = document.createElement("div"); box.id = "toast"; document.body.append(box); }
  const t = document.createElement("div"); t.className = "t " + kind; t.textContent = msg; box.append(t); setTimeout(() => t.remove(), 4500);
}

const pad = n => String(n).padStart(2, "0");
const hms = s => { s = Math.max(0, Math.floor(s)); return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s % 3600 / 60))}:${pad(s % 60)}`; };
const dur = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h} sa ${m} dk` : `${m} dk`; };
const dDate = d => new Date(d).toLocaleDateString("tr-TR");
const dTime = d => new Date(d).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" });
const initials = n => String(n || "?").split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase();

/** Sağ üstteki kullanıcı kartı + çıkış (id="logoutBtn" korunur) */
function userboxHTML(p) {
  const st = String(p.status || "").toLowerCase();
  return `<div class="userbox"><div class="avatar">${esc(initials(p.full_name))}<i class="dot ${st === "aktif" ? "on" : ""}"></i></div><div class="who"><b>${esc(p.full_name)}</b><small>${esc(p.rank)}</small></div><button class="btn sm ghost out" id="logoutBtn" title="Çıkış" aria-label="Çıkış">${ico("logout")}<span>Çıkış</span></button></div>`;
}
async function logout() { try { await db().auth.signOut(); } catch {} location.href = "login.html"; }

document.addEventListener("DOMContentLoaded", () => {
  applyLogos(); atmosphere();
  $$("[data-ico]:not([data-done])").forEach(e => { e.insertAdjacentHTML("afterbegin", ico(e.dataset.ico)); e.dataset.done = "1"; });
});
