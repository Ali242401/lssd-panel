/* Yönetim sayfası: yalnızca profiles.is_admin = true olanlar. Veritabanı (RLS + fonksiyonlar) aynı kuralı ayrıca uygular. */
(() => {
  let sb;
  const S = { me: null, staff: [], stats: {}, excuses: [], shifts: [], ranks: [], ann: [], filter: "pending", q: "" };
  const ST = { pending: "Beklemede", approved: "Onaylandı", rejected: "Reddedildi", cancelled: "İptal Edildi" };
  const byId = id => S.staff.find(p => p.id === id);
  const nm = id => (byId(id) || {}).full_name || "Bilinmeyen";

  function fatal(m) { document.body.innerHTML = `<div class="fatal glass"><h2>Hata</h2><p>${esc(m)}</p><div style="display:flex;gap:10px;justify-content:center"><button class="btn primary" onclick="location.reload()">Yeniden Dene</button><a class="btn" href="panel.html">Personel Paneli</a></div></div>`; }

  async function boot() {
    try {
      sb = db();
      const { data, error } = await sb.auth.getSession(); if (error) throw new Error(explain(error));
      if (!data.session) return location.replace("login.html");
      const me = await run(sb.from("profiles").select("*").eq("id", data.session.user.id).maybeSingle());
      if (!me) throw new Error("Personel profiliniz bulunamadı.");
      if (!("is_admin" in me)) throw new Error("admin.sql henüz Supabase'de çalıştırılmamış.");
      if (!me.is_admin) return location.replace("panel.html");
      S.me = me; await loadAll();
    } catch (e) { return fatal(e.message); }
    $("#userSlot").innerHTML = userboxHTML(S.me); $("#logoutBtn").onclick = logout;
    $("#burger").onclick = () => $("#links").classList.toggle("open");
    $("#modal").addEventListener("click", e => { if (e.target.id === "modal") closeModal(); });
    renderAll(); route(); addEventListener("hashchange", route);
  }
  async function loadAll() {
    const need = "roles.sql henüz Supabase'de çalıştırılmamış.";
    const [staff, stats, excuses, shifts, ranks, ann] = await Promise.all([
      run(sb.from("profiles").select("*").order("created_at")),
      run(sb.rpc("admin_staff_stats")),
      run(sb.from("excuses").select("*").order("created_at", { ascending: false })),
      run(sb.from("shifts").select("*").order("started_at", { ascending: false }).limit(100)),
      run(sb.from("ranks").select("*").order("level")).catch(() => { throw new Error(need); }),
      run(sb.from("announcements").select("*").order("pinned", { ascending: false }).order("created_at", { ascending: false }))
    ]);
    Object.assign(S, { staff, excuses, shifts, ranks, ann, stats: Object.fromEntries(stats.map(x => [x.user_id, x])) });
  }
  const reload = async () => { try { await loadAll(); renderAll(); } catch (e) { toast(e.message, "bad"); } };
  function route() {
    const m = { personel: "staff", mazeretler: "excuses", mesai: "shifts", duyurular: "ann" }, t = m[location.hash.slice(1)] || "staff";
    $$("[id^=tab-]").forEach(s => s.hidden = s.id !== "tab-" + t);
    $$("[data-tab]").forEach(a => a.classList.toggle("on", a.dataset.tab === t)); $("#links").classList.remove("open");
  }
  const renderAll = () => { renderStaff(); renderExcuses(); renderShifts(); renderAnn(); };
  const closeModal = () => $("#modal").classList.remove("open");
  /* Terfi/düşürme sırası: "Admin" bir rütbe değil rol göstergesidir, basamaklara dahil edilmez */
  const ladder = () => S.ranks.filter(r => r.name !== "Admin");

  /* ---------------- Personel & Roller ---------------- */
  function renderStaff() {
    const st = Object.values(S.stats), pend = S.excuses.filter(e => e.status === "pending").length;
    $("#tab-staff").innerHTML = `
      <div class="page-head"><div><span class="eyebrow">Yönetim</span><h1>Personel <span class="gold">& Roller</span></h1></div></div>
      <div class="stat-grid">
        <div class="glass stat"><span>Toplam Personel</span><b>${S.staff.length}</b></div>
        <div class="glass stat"><span>Şu An Mesaide</span><b>${st.filter(x => x.on_duty).length}</b></div>
        <div class="glass stat"><span>Bekleyen Mazeret</span><b>${pend}</b></div>
        <div class="glass stat"><span>Toplam Mesai</span><b>${dur(st.reduce((a, x) => a + Number(x.total_seconds), 0))}</b></div>
      </div>
      <div class="glass card-pad"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Personel</th><th>Rütbe</th><th>Rol</th><th>Rozet</th><th>Birim</th><th>Durum</th><th>Toplam</th><th>Bu Hafta</th><th>Mesai</th></tr></thead><tbody>
      ${S.staff.map(p => { const x = S.stats[p.id] || {}; return `<tr class="row" data-p="${p.id}"><td><div class="person"><div class="avatar">${esc(initials(p.full_name))}</div><b>${esc(p.full_name)}</b></div></td><td>${esc(p.rank)}</td><td>${p.is_admin ? '<span class="chip">Admin</span>' : "Personel"}</td><td>${esc(p.badge || "—")}</td><td>${esc(p.unit || "—")}</td><td>${esc(p.status)}</td><td>${dur(x.total_seconds || 0)}</td><td>${dur(x.week_seconds || 0)}</td><td>${x.on_duty ? '<span class="chip ok">● Mesaide</span>' : '<span class="chip">—</span>'}</td></tr>`; }).join("")}
      </tbody></table></div><p class="muted" style="margin-top:12px">Bir satıra tıklayarak rütbe, rol ve bilgileri düzenleyebilir; terfi veya düşürme yapabilirsiniz.</p></div>`;
    $$("tr[data-p]").forEach(tr => tr.onclick = () => editPerson(byId(tr.dataset.p)));
  }
  function editPerson(p) {
    const L = ladder(), idx = L.findIndex(r => r.name === p.rank), up = idx >= 0 ? L[idx + 1] : null, down = idx > 0 ? L[idx - 1] : null;
    const names = S.ranks.map(r => r.name); if (!names.includes(p.rank)) names.push(p.rank);
    const inp = (id, l, v) => `<div class="field"><label>${l}</label><input id="${id}" value="${esc(v || "")}"></div>`;
    const sel = (id, l, opts, cur) => `<div class="field"><label>${l}</label><select id="${id}">${opts.map(([v, t]) => `<option value="${esc(v)}" ${v === cur ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></div>`;
    $("#box").innerHTML = `<h3>${esc(p.full_name)} <span class="gold">· ${esc(p.rank)}</span></h3>
      <div class="quick"><button class="btn sm bad" id="qDown" ${down ? "" : "disabled"}>▼ Düşür${down ? " → " + esc(down.name) : ""}</button><button class="btn sm good" id="qUp" ${up ? "" : "disabled"}>▲ Terfi Ettir${up ? " → " + esc(up.name) : ""}</button></div>
      <div class="fields">${inp("pN", "Ad Soyad", p.full_name)}${sel("pR", "Rütbe", names.map(n => [n, n]), p.rank)}${inp("pB", "Rozet No", p.badge)}${inp("pU", "Birim", p.unit)}
      ${sel("pS", "Durum", ["Aktif", "İzinli", "Askıda"].map(x => [x, x]), p.status)}${sel("pRole", "Rol", [["staff", "Personel"], ["admin", "Admin (yönetici)"]], p.is_admin ? "admin" : "staff")}</div>
      <div id="mErr"></div><div style="display:flex;gap:10px;justify-content:flex-end"><button class="btn" id="mX">Vazgeç</button><button class="btn primary" id="mOk">Kaydet</button></div>`;
    $("#modal").classList.add("open"); $("#mX").onclick = closeModal;
    const quick = target => async e => {
      e.currentTarget.disabled = true;
      try { await run(sb.rpc("admin_set_rank", { p_id: p.id, p_rank: target.name })); toast(`${p.full_name}: ${target.name}`); closeModal(); await reload(); }
      catch (er) { $("#mErr").innerHTML = `<div class="alert">⚠️ ${esc(er.message)}</div>`; e.currentTarget.disabled = false; }
    };
    if (up) $("#qUp").onclick = quick(up); if (down) $("#qDown").onclick = quick(down);
    $("#mOk").onclick = async e => {
      const btn = e.currentTarget; btn.disabled = true;
      try {
        await run(sb.rpc("admin_update_profile", { p_id: p.id, p_full_name: $("#pN").value, p_rank: $("#pR").value, p_badge: $("#pB").value, p_unit: $("#pU").value, p_status: $("#pS").value }));
        const wantAdmin = $("#pRole").value === "admin";
        if (wantAdmin !== !!p.is_admin) await run(sb.rpc("admin_set_role", { p_id: p.id, p_is_admin: wantAdmin }));
        toast("Personel güncellendi."); closeModal(); await reload();
      } catch (er) { $("#mErr").innerHTML = `<div class="alert">⚠️ ${esc(er.message)}</div>`; btn.disabled = false; }
    };
  }

  /* ---------------- Mazeretler ---------------- */
  function renderExcuses() {
    const q = S.q.toLowerCase(), list = S.excuses.filter(e => (!S.filter || e.status === S.filter) && (nm(e.user_id) + " " + e.reason).toLowerCase().includes(q));
    $("#tab-excuses").innerHTML = `
      <div class="page-head"><div><span class="eyebrow">Yönetim</span><h1>Tüm <span class="gold">Mazeretler</span></h1></div></div>
      <div class="admin-bar"><input id="eq" placeholder="Ara: personel, açıklama…" value="${esc(S.q)}"><select id="ef"><option value="">Tüm durumlar</option>${Object.entries(ST).map(([k, v]) => `<option value="${k}" ${S.filter === k ? "selected" : ""}>${v}</option>`).join("")}</select></div>
      <div class="glass card-pad">${list.map(e => `<div class="ex"><div style="flex:1"><b>${esc(nm(e.user_id))}</b> · ${dDate(e.start_date)} → ${dDate(e.end_date)} <span class="status ${e.status}">${ST[e.status]}</span><p>${esc(e.reason)}</p><small>${dTime(e.created_at)}</small>
        ${e.status !== "cancelled" ? `<div class="note-in"><input data-n="${e.id}" placeholder="Not (personele görünür)" value="${esc(e.admin_note || "")}">
          ${e.status !== "approved" ? `<button class="btn sm good" data-a="${e.id}" data-s="approved">Onayla</button>` : ""}${e.status !== "rejected" ? `<button class="btn sm bad" data-a="${e.id}" data-s="rejected">Reddet</button>` : ""}</div>` : ""}</div></div>`).join("") || '<p class="muted">Kayıt yok.</p>'}</div>`;
    const q2 = $("#eq"); q2.oninput = () => { S.q = q2.value; const pos = q2.selectionStart; renderExcuses(); const n = $("#eq"); n.focus(); n.setSelectionRange(pos, pos); };
    $("#ef").onchange = e => { S.filter = e.target.value; renderExcuses(); };
    $$("[data-a]").forEach(b => b.onclick = async () => {
      b.disabled = true;
      try { await run(sb.rpc("admin_set_excuse", { p_id: +b.dataset.a, p_status: b.dataset.s, p_note: $(`[data-n="${b.dataset.a}"]`).value })); toast("Mazeret güncellendi."); await reload(); }
      catch (er) { toast(er.message, "bad"); b.disabled = false; }
    });
  }

  /* ---------------- Mesai kayıtları ---------------- */
  function renderShifts() {
    $("#tab-shifts").innerHTML = `
      <div class="page-head"><div><span class="eyebrow">Yönetim</span><h1>Mesai <span class="gold">Kayıtları</span></h1></div><span class="muted">Son 100 kayıt</span></div>
      <div class="glass card-pad"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Personel</th><th>Başlangıç</th><th>Bitiş</th><th>Süre</th></tr></thead><tbody>
      ${S.shifts.map(s => `<tr><td>${esc(nm(s.user_id))}</td><td>${dTime(s.started_at)}</td><td>${s.ended_at ? dTime(s.ended_at) : '<span class="chip ok">Devam ediyor</span>'}</td><td>${s.ended_at ? dur((new Date(s.ended_at) - new Date(s.started_at)) / 1000) : "—"}</td></tr>`).join("") || '<tr><td colspan="4" class="muted">Kayıt yok.</td></tr>'}
      </tbody></table></div></div>`;
  }

  /* ---------------- Duyurular ---------------- */
  function renderAnn() {
    $("#tab-ann").innerHTML = `
      <div class="page-head"><div><span class="eyebrow">Yönetim</span><h1>Duyuru <span class="gold">Yayınla</span></h1></div></div>
      <div class="two">
        <form class="glass card-pad" id="anForm" novalidate><h3>Yeni Duyuru</h3>
          <div class="field"><label>Başlık</label><input id="anT" maxlength="120" placeholder="Duyuru başlığı"></div>
          <div class="field"><label>Metin</label><textarea id="anB" maxlength="2000" placeholder="Duyuru metni…"></textarea></div>
          <label class="chk" style="margin-bottom:16px"><input type="checkbox" id="anP"><span>📌 Sabitle (listenin en üstünde kalsın)</span></label>
          <div id="anErr"></div><button class="btn primary" id="anBtn" type="submit">Yayınla</button></form>
        <div class="glass card-pad"><h3>Yayındaki Duyurular (${S.ann.length})</h3><div class="news-list">
          ${S.ann.map(n => `<div class="news"><div style="display:flex;justify-content:space-between;gap:10px">${n.pinned ? '<span class="chip">📌 Sabit</span>' : "<span></span>"}<button class="btn sm bad" data-del="${n.id}">Sil</button></div><b>${esc(n.title)}</b><p>${esc(n.body)}</p><small>${dTime(n.created_at)}</small></div>`).join("") || '<p class="muted">Duyuru yok.</p>'}</div></div>
      </div>`;
    $("#anForm").onsubmit = async ev => {
      ev.preventDefault();
      const t = $("#anT").value.trim(), b = $("#anB").value.trim(), btn = $("#anBtn"), er = $("#anErr");
      const fail = m => { er.innerHTML = `<div class="alert">⚠️ ${esc(m)}</div>`; };
      if (t.length < 3) return fail("Başlık en az 3 karakter olmalı.");
      if (b.length < 5) return fail("Metin en az 5 karakter olmalı.");
      er.innerHTML = ""; btn.disabled = true;
      try { await run(sb.rpc("admin_publish_announcement", { p_title: t, p_body: b, p_pinned: $("#anP").checked })); toast("Duyuru yayınlandı."); await reload(); }
      catch (e) { fail(e.message); btn.disabled = false; }
    };
    $$("[data-del]").forEach(b => b.onclick = async () => {
      if (!confirm("Bu duyuru kalıcı olarak silinsin mi?")) return;
      try { await run(sb.rpc("admin_delete_announcement", { p_id: +b.dataset.del })); toast("Duyuru silindi."); await reload(); } catch (e) { toast(e.message, "bad"); }
    });
  }
  boot();
})();
