/* Ortak yardımcılar: Supabase istemcisi, hata çevirici, logo, arka plan, bildirimler */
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

function applyLogos() {
  $$("img.logo").forEach(img => { img.referrerPolicy = "no-referrer"; img.onerror = () => { img.onerror = null; img.src = SITE.LOGO_FALLBACK; }; img.src = SITE.LOGO; });
}

/** Arka plana atmosferik şehir silueti ekler (altın, çok soluk) */
function skyline() {
  let seed = 7, x = 0, r = "";
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  while (x < 1600) { const w = 22 + rnd() * 48, h = 40 + rnd() * 210; r += `<rect x="${x.toFixed(0)}" y="${(300 - h).toFixed(0)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}"/>`; x += w + 2 + rnd() * 6; }
  const el = document.createElement("div"); el.className = "skyline";
  el.innerHTML = `<svg viewBox="0 0 1600 300" preserveAspectRatio="none" fill="currentColor">${r}</svg>`; document.body.prepend(el);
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

/** Sağ üstteki kullanıcı rozeti + çıkış */
function userboxHTML(p) {
  return `<div class="userbox"><div class="avatar">${esc(initials(p.full_name))}</div><div class="who"><b>${esc(p.full_name)}</b><small>${esc(p.rank)}</small></div><button class="btn sm ghost" id="logoutBtn" title="Çıkış">Çıkış ⎋</button></div>`;
}
async function logout() { try { await db().auth.signOut(); } catch {} location.href = "login.html"; }

document.addEventListener("DOMContentLoaded", () => { applyLogos(); skyline(); });
