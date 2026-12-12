/* Personel paneli: Panel (mesai + departman özeti) · Mazeret Bildir · El Kitapçığı.
   Kişisel veriler RLS sayesinde yalnızca giriş yapan personele aittir.
   Departman özeti (toplam personel, rütbe dağılımı, haftalık mesai) dept_overview() ile gelen TOPLU bilgidir. */
(() => {
  let sb;
  const S = { uid: null, profile: null, shifts: [], excuses: [], stats: { total_seconds: 0, week_seconds: 0, shift_count: 0 }, news: [], book: [], dept: null, deptErr: "", editing: null, q: "", sel: null };
  const ST = { pending: "Beklemede", approved: "Onaylandı", rejected: "Reddedildi", cancelled: "İptal Edildi" };
  const openShift = () => S.shifts.find(s => !s.ended_at);
  const uniq = (arr, key) => { const seen = new Set(); return arr.filter(x => { const k = key(x); if (seen.has(k)) return false; seen.add(k); return true; }); };

  function fatal(m) { document.body.innerHTML = `<div class="fatal glass"><h2>Bağlantı Hatası</h2><p>${esc(m)}</p><div style="display:flex;gap:10px;justify-content:center"><button class="btn primary" onclick="location.reload()">Yeniden Dene</button><a class="btn" href="login.html">Girişe Dön</a></div></div>`; }

  async function boot() {
    try {
      sb = db();
      const { data, error } = await sb.auth.getSession(); if (error) throw new Error(explain(error));
      if (!data.session) return location.replace("login.html");
      S.uid = data.session.user.id;
      await loadAll();
    } catch (e) { return fatal(e.message); }
    $("#userSlot").innerHTML = userboxHTML(S.profile); $("#logoutBtn").onclick = logout;
    sb.auth.onAuthStateChange((ev) => { if (ev === "SIGNED_OUT") location.replace("login.html"); });
    if (S.profile.is_admin) $("#links").insertAdjacentHTML("beforeend", '<a class="l" href="admin.html">⚙ Yönetim</a>');
    renderAll(); route(); addEventListener("hashchange", route); setInterval(tick, 1000);
  }

  /* Departman özeti: roles.sql henüz çalışmadıysa panel yine açılır, sadece o bölümde uyarı görünür */
  async function loadDept() { try { S.dept = await run(sb.rpc("dept_overview")); S.deptErr = ""; } catch (e) { S.dept = null; S.deptErr = e.message; } }

  async function loadAll() {
    const [profile, shifts, excuses, stats, news, book] = await Promise.all([
      run(sb.from("profiles").select("*").eq("id", S.uid).maybeSingle()),
      run(sb.from("shifts").select("*").eq("user_id", S.uid).order("started_at", { ascending: false }).limit(50)),
      run(sb.from("excuses").select("*").eq("user_id", S.uid).order("created_at", { ascending: false })),
      run(sb.rpc("my_stats")),
      run(sb.from("announcements").select("*").order("pinned", { ascending: false }).order("created_at", { ascending: false }).limit(30)),
      run(sb.from("handbook").select("*").order("sort"))
    ]);
    if (!profile) throw new Error("Personel profiliniz bulunamadı. Yetkililere başvurun.");
    Object.assign(S, { profile, shifts, excuses, stats, news: uniq(news, n => n.title + "|" + n.body), book: uniq(book, b => b.category + "|" + b.title) });
    if (!S.sel && S.book.length) S.sel = S.book[0].id;
    await loadDept();
  }
  async function reloadDuty() {
    const [shifts, stats] = await Promise.all([run(sb.from("shifts").select("*").eq("user_id", S.uid).order("started_at", { ascending: false }).limit(50)), run(sb.rpc("my_stats"))]);
    Object.assign(S, { shifts, stats }); await loadDept(); renderPanel();
  }
  async function reloadExcuses() { S.excuses = await run(sb.from("excuses").select("*").eq("user_id", S.uid).order("created_at", { ascending: false })); renderExcuses(); renderPanel(); }

  function route() {
    const t = ["panel", "mazeret", "kitapcik"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "panel";
    $$("[id^=tab-]").forEach(s => s.hidden = s.id !== "tab-" + t);
    $$("[data-tab]").forEach(a => a.classList.toggle("on", a.dataset.tab === t));
    $("#links").classList.remove("open");
  }
  $("#burger").onclick = () => $("#links").classList.toggle("open");
  const renderAll = () => { renderPanel(); renderExcuses(); renderBook(); };

  /* ---------------- DEPARTMAN ÖZETİ ---------------- */
  function deptHTML() {
    if (!S.dept) return `<div class="glass card-pad" style="margin-bottom:20px"><h3>Departman Özeti</h3><p class="muted">Departman özeti yüklenemedi: ${esc(S.deptErr || "bilinmeyen hata")}<br>(Supabase'de roles.sql çalıştırıldı mı?)</p></div>`;
    const d = S.dept, max = Math.max(1, ...d.ranks.map(r => r.count));
    return `<div class="page-head" style="margin:30px 0 16px"><div><span class="eyebrow">Departman</span><h2 style="font-size:1.6rem">Departman <span class="gold">Özeti</span></h2></div></div>
      <div class="dept">
        <div class="glass stat bigstat"><span>Toplam Personel</span><b>${d.total_staff}</b><small>${d.active_staff} aktif</small></div>
        <div class="glass card-pad"><h3>Rütbe Dağılımı</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Rütbe</th><th>Personel</th><th></th></tr></thead><tbody>
          ${d.ranks.map(r => `<tr><td>${esc(r.rank)}</td><td><b>${r.count}</b></td><td class="barcell"><i style="width:${Math.round(r.count / max * 100)}%"></i></td></tr>`).join("")}
        </tbody></table></div></div>
        <div class="glass card-pad"><h3>Bu Hafta Mesai Yapanlar</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Personel</th><th>Rütbe</th><th>Süre</th></tr></thead><tbody>
          ${d.week.map(w => `<tr><td>${esc(w.name)} ${w.on_duty ? '<span class="chip ok">● Mesaide</span>' : ""}</td><td>${esc(w.rank)}</td><td>${dur(w.seconds)}</td></tr>`).join("") || '<tr><td colspan="3" class="muted">Bu hafta henüz mesai yapan yok.</td></tr>'}
        </tbody></table></div></div>
      </div>`;
  }

  /* ---------------- PANEL ---------------- */
  function renderPanel() {
    const p = S.profile, o = openShift(), pend = S.excuses.filter(e => e.status === "pending").length;
    $("#tab-panel").innerHTML = `
      <div class="page-head"><div><span class="eyebrow">Personel Paneli</span><h1>Hoş geldin, <span class="gold">${esc(p.rank)} ${esc(p.full_name)}</span></h1></div>
        <span class="chip ${o ? "ok" : ""}">${o ? "● Mesaide" : "○ Mesai dışı"}</span></div>
      <div class="stat-grid">
        <div class="glass stat"><span>Toplam Mesai</span><b id="totalDur">${dur(S.stats.total_seconds)}</b></div>
        <div class="glass stat"><span>Bu Hafta</span><b id="weekDur">${dur(S.stats.week_seconds)}</b></div>
        <div class="glass stat"><span>Mesai Sayısı</span><b>${S.stats.shift_count}</b></div>
        <div class="glass stat"><span>Bekleyen Mazeret</span><b>${pend}</b></div>
      </div>
      <div class="two">
        <div class="glass card-pad idcard"><div class="avatar lg">${esc(initials(p.full_name))}</div>
          <h3>${esc(p.full_name)}</h3><p class="gold">${esc(p.rank)}</p>
          <dl><div><dt>Rozet No</dt><dd>${esc(p.badge || "—")}</dd></div><div><dt>Birim</dt><dd>${esc(p.unit || "—")}</dd></div><div><dt>Durum</dt><dd>${esc(p.status)}</dd></div><div><dt>Toplam Mesai</dt><dd>${dur(S.stats.total_seconds)}</dd></div></dl></div>
        <div class="glass card-pad duty"><h3>Mesai İşlemi</h3>
          <div class="timer" id="liveTimer">${o ? hms((Date.now() - new Date(o.started_at)) / 1000) : "00:00:00"}</div>
          <p class="muted">${o ? "Mesai başlangıcı: " + dTime(o.started_at) : "Aktif mesainiz yok."}</p>
          ${o ? `<button class="btn bad" id="dutyBtn">■ Mesaiyi Bitir</button>` : `<button class="btn primary" id="dutyBtn">▶ Mesaiyi Başlat</button>`}</div>
      </div>
      ${deptHTML()}
      <div class="two" style="margin-top:20px">
        <div class="glass card-pad"><h3>Mesai Geçmişim</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Başlangıç</th><th>Bitiş</th><th>Süre</th></tr></thead><tbody>
          ${S.shifts.slice(0, 15).map(s => `<tr><td>${dTime(s.started_at)}</td><td>${s.ended_at ? dTime(s.ended_at) : '<span class="chip ok">Devam ediyor</span>'}</td><td>${s.ended_at ? dur((new Date(s.ended_at) - new Date(s.started_at)) / 1000) : "—"}</td></tr>`).join("") || `<tr><td colspan="3" class="muted">Henüz mesai kaydı yok.</td></tr>`}
        </tbody></table></div></div>
        <div class="glass card-pad"><h3>Duyurular</h3><div class="news-list">${S.news.map(n => `<div class="news">${n.pinned ? '<span class="chip">📌 Sabit</span>' : ""}<b>${esc(n.title)}</b><p>${esc(n.body)}</p><small>${dTime(n.created_at)}</small></div>`).join("") || '<p class="muted">Duyuru yok.</p>'}</div></div>
      </div>`;
    $("#dutyBtn").onclick = async e => {
      const b = e.currentTarget; b.disabled = true;
      try { await run(sb.rpc(o ? "end_shift" : "start_shift")); toast(o ? "Mesai bitirildi." : "Mesai başlatıldı."); await reloadDuty(); }
      catch (er) { toast(er.message, "bad"); b.disabled = false; }
    };
  }
  function tick() {
    const o = openShift(), t = $("#liveTimer"); if (!o || !t) return;
    const el = (Date.now() - new Date(o.started_at)) / 1000;
    t.textContent = hms(el); const td = $("#totalDur"); if (td) td.textContent = dur(S.stats.total_seconds + el);
  }

  /* ---------------- MAZERET ---------------- */
  function renderExcuses() {
    const ed = S.editing ? S.excuses.find(e => e.id === S.editing) : null, today = new Date().toISOString().slice(0, 10);
    $("#tab-mazeret").innerHTML = `
      <div class="page-head"><div><span class="eyebrow">Mazeret Bildir</span><h1>Mazeret <span class="gold">Bildirimi</span></h1></div></div>
      <div class="two">
        <form class="glass card-pad" id="exForm" novalidate><h3>${ed ? "Mazereti Düzenle" : "Yeni Mazeret"}</h3>
          <div class="fields"><div class="field"><label>Başlangıç Tarihi</label><input type="date" id="exS" min="${ed ? "" : today}" value="${ed ? ed.start_date : ""}" required></div>
          <div class="field"><label>Bitiş Tarihi</label><input type="date" id="exE" min="${ed ? "" : today}" value="${ed ? ed.end_date : ""}" required></div></div>
          <div class="field"><label>Mazeret Açıklaması <span class="count" id="exC">0/10</span></label><textarea id="exR" placeholder="Mazeretinizi açıklayın (en az 10 karakter)…">${esc(ed ? ed.reason : "")}</textarea></div>
          <div id="exErr"></div>
          <div style="display:flex;gap:10px"><button class="btn primary" id="exBtn" type="submit">${ed ? "Güncelle" : "Mazereti Gönder"}</button>${ed ? '<button class="btn" type="button" id="exCancel">Vazgeç</button>' : ""}</div></form>
        <div class="glass card-pad"><h3>Mazeretlerim</h3>
          ${S.excuses.map(e => `<div class="ex"><div><b>${dDate(e.start_date)} → ${dDate(e.end_date)}</b> <span class="status ${e.status}">${ST[e.status]}</span><p>${esc(e.reason)}</p>${e.admin_note ? `<p class="note">📝 ${esc(e.admin_note)}</p>` : ""}<small>${dTime(e.created_at)}</small></div>
            ${e.status === "pending" ? `<div class="acts"><button class="btn sm" data-edit="${e.id}">Düzenle</button><button class="btn sm bad" data-cancel="${e.id}">İptal Et</button></div>` : ""}</div>`).join("") || '<p class="muted">Henüz mazeret bildirmediniz.</p>'}
        </div>
      </div>`;
    const R = $("#exR"), C = $("#exC"), upd = () => { C.textContent = `${R.value.length}/10`; C.classList.toggle("good", R.value.length >= 10); }; R.oninput = upd; upd();
    $("#exForm").onsubmit = saveExcuse;
    if ($("#exCancel")) $("#exCancel").onclick = () => { S.editing = null; renderExcuses(); };
    $$("[data-edit]").forEach(b => b.onclick = () => { S.editing = +b.dataset.edit; renderExcuses(); scrollTo({ top: 0, behavior: "smooth" }); });
    $$("[data-cancel]").forEach(b => b.onclick = async () => {
      if (!confirm("Bu mazereti iptal etmek istediğinize emin misiniz?")) return;
      try { await run(sb.from("excuses").update({ status: "cancelled" }).eq("id", +b.dataset.cancel).eq("user_id", S.uid)); toast("Mazeret iptal edildi."); await reloadExcuses(); } catch (e) { toast(e.message, "bad"); }
    });
  }
  async function saveExcuse(ev) {
    ev.preventDefault();
    const s = $("#exS").value, e = $("#exE").value, r = $("#exR").value.trim(), err = $("#exErr"), btn = $("#exBtn");
    const fail = m => { err.innerHTML = `<div class="alert">⚠️ ${esc(m)}</div>`; };
    if (!s || !e) return fail("Başlangıç ve bitiş tarihini seçin.");
    if (e < s) return fail("Bitiş tarihi başlangıçtan önce olamaz.");
    if (r.length < 10) return fail("Açıklama en az 10 karakter olmalı.");
    err.innerHTML = ""; btn.disabled = true;
    try {
      if (S.editing) await run(sb.from("excuses").update({ start_date: s, end_date: e, reason: r }).eq("id", S.editing).eq("user_id", S.uid));
      else await run(sb.from("excuses").insert({ start_date: s, end_date: e, reason: r }));
      toast(S.editing ? "Mazeret güncellendi." : "Mazeret gönderildi."); S.editing = null; await reloadExcuses();
    } catch (er) { fail(er.message); btn.disabled = false; }
  }

  /* ---------------- EL KİTAPÇIĞI (## = alt başlık, "- " = madde) ---------------- */
  function fmt(text) {
    let h = "", ul = false; const close = () => { if (ul) { h += "</ul>"; ul = false; } };
    esc(text).split("\n").forEach(l => {
      if (l.startsWith("## ")) { close(); h += `<h3>${l.slice(3)}</h3>`; }
      else if (l.startsWith("- ")) { if (!ul) { h += "<ul>"; ul = true; } h += `<li>${l.slice(2)}</li>`; }
      else if (!l.trim()) close();
      else { close(); h += `<p>${l}</p>`; }
    });
    close(); return h;
  }
  function renderBook() {
    const q = S.q.toLowerCase(), list = S.book.filter(b => !q || (b.title + " " + b.content + " " + b.category).toLowerCase().includes(q));
    const cats = [...new Set(list.map(b => b.category))], cur = S.book.find(b => b.id === S.sel);
    $("#tab-kitapcik").innerHTML = `
      <div class="page-head"><div><span class="eyebrow">El Kitapçığı & Yönetmelik</span><h1>Prosedürler <span class="gold">& Tüzük</span></h1></div></div>
      <div class="book"><aside class="glass card-pad side"><input id="bq" class="search" placeholder="🔍 Ara…" value="${esc(S.q)}">
        ${cats.map(c => `<h4>${esc(c)}</h4>${list.filter(b => b.category === c).map(b => `<a href="#kitapcik" data-b="${b.id}" class="${b.id === S.sel ? "on" : ""}">${esc(b.title)}</a>`).join("")}`).join("") || '<p class="muted">Sonuç yok.</p>'}</aside>
        <article class="glass card-pad content">${cur ? `<span class="eyebrow">${esc(cur.category)}</span><h2>${esc(cur.title)}</h2>${fmt(cur.content)}` : '<p class="muted">Soldan bir başlık seçin.</p>'}</article></div>`;
    const inp = $("#bq"); inp.oninput = () => { S.q = inp.value; const pos = inp.selectionStart; renderBook(); const n = $("#bq"); n.focus(); n.setSelectionRange(pos, pos); };
    $$("[data-b]").forEach(a => a.onclick = () => { S.sel = +a.dataset.b; renderBook(); });
  }
  boot();
})();
