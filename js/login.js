/* Personel girişi (Supabase Auth, e-posta/kullanıcı adı + şifre) */
(() => {
  const err = $("#err"), btn = $("#go");
  const showErr = m => { err.innerHTML = m ? `<div class="alert">⚠️ ${esc(m)}</div>` : ""; };
  (async () => { try { if (!configured()) throw new Error(SITE.__missing ? "js/config.js dosyası yüklenemedi (dosya eksik veya yolu hatalı)." : "js/config.js içindeki Supabase ayarları geçersiz görünüyor."); const { data } = await db().auth.getSession(); if (data.session) location.replace("panel.html"); } catch (e) { showErr(explain(e)); } })();

  async function login() {
    showErr("");
    const id = $("#id").value.trim(), pw = $("#pw").value;
    if (!id || !pw) return showErr("Kullanıcı adı ve şifre gerekli.");
    const email = id.includes("@") ? id : `${id.toLowerCase()}@${SITE.STAFF_EMAIL_DOMAIN}`;
    btn.disabled = true; btn.textContent = "Giriş yapılıyor…";
    try { await run(db().auth.signInWithPassword({ email, password: pw })); location.replace("panel.html"); }
    catch (e) { showErr(e.message); btn.disabled = false; btn.textContent = "Giriş Yap"; }
  }
  btn.onclick = login;
  $("#pw").addEventListener("keydown", e => e.key === "Enter" && login());
  $$("[data-discord]").forEach(a => { a.href = SITE.DISCORD_APPLY_URL; });
})();
