/* Ana sayfa: başvuru modalı (Discord yönlendirmesi) ve oturum varsa kullanıcı rozeti */
(() => {
  $$("[data-discord]").forEach(a => { a.href = SITE.DISCORD_APPLY_URL; });
  const modal = $("#applyModal");
  const open = () => modal.classList.add("open"), close = () => modal.classList.remove("open");
  $$("[data-open-apply]").forEach(b => b.addEventListener("click", e => { e.preventDefault(); open(); }));
  $$("[data-close]").forEach(b => b.addEventListener("click", close));
  modal.addEventListener("click", e => { if (e.target === modal) close(); });
  addEventListener("keydown", e => e.key === "Escape" && close());
  $("#burger").onclick = () => $("#links").classList.toggle("open");
  addEventListener("scroll", () => $("#nav").classList.toggle("scrolled", scrollY > 10), { passive: true });
  const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && (e.target.classList.add("in"), io.unobserve(e.target))), { threshold: .12 });
  $$(".reveal").forEach(e => io.observe(e));

  // Oturum açıksa sağ üstte kullanıcı rozeti göster (yapılandırma yoksa sessizce giriş butonu kalır)
  (async () => {
    try {
      if (!configured()) return;
      const sb = db(), { data } = await sb.auth.getSession(); if (!data.session) return;
      const p = await run(sb.from("profiles").select("full_name,rank").eq("id", data.session.user.id).maybeSingle()); if (!p) return;
      $("#navRight").innerHTML = `<a class="btn primary sm" href="panel.html">Panele Git</a>` + userboxHTML(p);
      $("#logoutBtn").onclick = logout;
    } catch (e) { console.warn(explain(e)); }
  })();
})();
