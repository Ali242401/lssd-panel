/* Personel paneli: Panel · Mazeret Bildir · El Kitapçığı · Başvuru.
   Veri ve işlem mantığı değişmedi; yalnızca arayüz şablonları yenilendi.
   Kişisel veriler RLS sayesinde yalnızca giriş yapan personele aittir.
   Departman özeti (toplam personel, rütbe dağılımı, haftalık mesai) dept_overview() ile gelen TOPLU bilgidir. */
(() => {
  let sb;
  const S = { uid: null, profile: null, shifts: [], excuses: [], stats: { total_seconds: 0, week_seconds: 0, shift_count: 0 }, news: [], book: [], dept: null, deptErr: "", editing: null, q: "", sel: null };
  const ST = { pending: "Beklemede", approved: "Onaylandı", rejected: "Reddedildi", cancelled: "İptal Edildi" };
  /* Rütbe Dağılımı sırası (en yüksekten en düşüğe). Sayılar veritabanından dinamik gelir; listede olmayan rütbeler en alta eklenir.
     Sırayı değiştirmek için config.js içine  RANK_ORDER: [...]  ekleyebilirsiniz. */
  const RANK_ORDER = (typeof SITE !== "undefined" && SITE.RANK_ORDER) || ["Sheriff", "Undersheriff", "Captain", "Lieutenant 2", "Lieutenant 1", "Sergeant 3", "Sergeant 2", "Sergeant 1", "Senior Deputy 3", "Senior Deputy 2", "Senior Deputy 1", "Deputy Sheriff 2", "Deputy Sheriff 1", "Deputy Trainee"];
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
    if (S.profile.is_admin) $("#links").insertAdjacentHTML("beforeend", `<a class="l" href="admin.html">${ico("gear")}Yönetim</a>`);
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

  const TABS = ["panel", "mazeret", "kitapcik", "basvuru"];
  function route() {
    const t = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "panel";
    $$("[id^=tab-]").forEach(s => s.hidden = s.id !== "tab-" + t);
    $$("[data-tab]").forEach(a => a.classList.toggle("on", a.dataset.tab === t));
    $("#links").classList.remove("open"); scrollTo({ top: 0 });
  }
  $("#burger").onclick = () => $("#links").classList.toggle("open");
  const renderAll = () => { renderPanel(); renderExcuses(); renderBook(); renderApply(); };

  /* ---------------- PANEL ---------------- */
  const head = (icon, title, sub, right = "") => `<div class="ch"><div class="ci">${ico(icon)}</div><div><h3>${title}</h3>${sub ? `<small>${sub}</small>` : ""}</div>${right}</div>`;
  const deptWarn = () => `<p class="muted">Departman özeti yüklenemedi: ${esc(S.deptErr || "bilinmeyen hata")}<br>(Supabase'de roles.sql çalıştırıldı mı?)</p>`;
  const tier = n => /^(Sheriff|Undersheriff|Admin)$/.test(n) ? "t1" : /^Captain|^Lieutenant/.test(n) ? "t2" : /^Sergeant/.test(n) ? "t3" : /^Senior/.test(n) ? "t4" : "t5";
  function rankRows(d) {
    const m = new Map(d.ranks.map(r => [r.rank, r.count])), rows = RANK_ORDER.map(n => [n, m.get(n) || 0]);
    d.ranks.forEach(r => { if (!RANK_ORDER.includes(r.rank) && r.count > 0) rows.push([r.rank, r.count]); });
    return rows;
  }

  function renderPanel() {
    const p = S.profile, o = openShift(), pend = S.excuses.filter(e => e.status === "pending").length, d = S.dept;
    const today = new Date().toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    const rows = d ? rankRows(d) : [], max = Math.max(1, ...rows.map(r => r[1]));
    const act = d ? d.week.filter(w => w.on_duty) : [];
    $("#tab-panel").innerHTML = `
      <section class="welcome glass" style="padding:28px 30px">
        <div><span class="eyebrow">${esc(today)}</span><h1>Hoş geldin, <span class="gold">${esc(p.full_name)}</span></h1>
          <div class="w-tags"><span class="tag">${ico("award")}${esc(p.rank)}</span><span class="tag">${ico("shield")}${esc(p.unit || "—")}</span><span class="tag">${ico("id")}Rozet ${esc(p.badge || "—")}</span></div></div>
        <span class="state ${o ? "on" : ""}"><i></i>${o ? "Mesaide" : "Mesai dışı"}</span>
      </section>

      <div class="stat-grid">
        <div class="glass stat"><div class="si">${ico("clock")}</div><span>Toplam Mesai</span><b id="totalDur">${dur(S.stats.total_seconds)}</b></div>
        <div class="glass stat"><div class="si">${ico("calendar")}</div><span>Bu Hafta</span><b id="weekDur">${dur(S.stats.week_seconds)}</b></div>
        <div class="glass stat"><div class="si">${ico("list")}</div><span>Mesai Sayısı</span><b>${S.stats.shift_count}</b></div>
        <div class="glass stat"><div class="si">${ico("file")}</div><span>Bekleyen Mazeret</span><b>${pend}</b></div>
      </div>

      <div class="dgrid">
        <div class="glass card-pad idcard s4 card-hover"><div class="avatar lg">${esc(initials(p.full_name))}<i class="dot ${p.status === "Aktif" ? "on" : ""}"></i></div>
          <h3>${esc(p.full_name)}</h3><p class="gold">${esc(p.rank)}</p>
          <dl><div><dt>Rozet No</dt><dd>${esc(p.badge || "—")}</dd></div><div><dt>Birim</dt><dd>${esc(p.unit || "—")}</dd></div><div><dt>Durum</dt><dd>${esc(p.status)}</dd></div><div><dt>Toplam Mesai</dt><dd>${dur(S.stats.total_seconds)}</dd></div></dl></div>

        <div class="glass card-pad duty s4 card-hover">${head("clock", "Mesai İşlemi", o ? "Mesai devam ediyor" : "Mesai başlatmaya hazır")}
          <div class="dutyring ${o ? "on" : ""}"><div class="timer" id="liveTimer">${o ? hms((Date.now() - new Date(o.started_at)) / 1000) : "00:00:00"}</div></div>
          <p class="muted" style="margin-bottom:16px">${o ? "Başlangıç: " + dTime(o.started_at) : "Aktif mesainiz yok."}</p>
          ${o ? `<button class="btn bad lg" id="dutyBtn">${ico("stop")}Mesaiyi Bitir</button>` : `<button class="btn primary lg" id="dutyBtn">${ico("play")}Mesaiyi Başlat</button>`}</div>

        <div class="glass card-pad s4 card-hover">${head("pulse", "Aktif Mesai", "Şu an görevde olanlar", d ? `<span class="chip ok">${act.length}</span>` : "")}
          ${d ? (act.map(w => `<div class="actv"><div class="avatar">${esc(initials(w.name))}<i class="dot on"></i></div><div><b>${esc(w.name)}</b><small>${esc(w.rank)}</small></div></div>`).join("") || '<p class="muted">Şu an mesaide kimse yok.</p>') : deptWarn()}</div>

        <div class="glass card-pad s8 card-hover">${head("award", "Rütbe Dağılımı", "Her rütbedeki güncel personel sayısı", d ? `<span class="chip">${d.total_staff} personel</span>` : "")}
          ${d ? rows.map(([n, c]) => `<div class="rk ${tier(n)} ${c ? "" : "zero"}"><i></i><div class="nm">${esc(n)}<div class="bar"><em style="width:${Math.round(c / max * 100)}%"></em></div></div><b>${c}</b></div>`).join("") : deptWarn()}</div>

        <div class="glass bigstat s4 card-hover">${head("users", "Toplam Personel", "Güncel kadro")}
          ${d ? `<b class="gold" style="font:600 4.2rem Oswald;display:block;line-height:1;margin-top:10px">${d.total_staff}</b><small class="muted">${d.active_staff} aktif personel</small>` : deptWarn()}</div>

        <div class="glass card-pad s7 card-hover">${head("list", "Mesai Geçmişim", "Son 15 kayıt")}
          <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Başlangıç</th><th>Bitiş</th><th>Süre</th></tr></thead><tbody>
          ${S.shifts.slice(0, 15).map(s => `<tr><td>${dTime(s.started_at)}</td><td>${s.ended_at ? dTime(s.ended_at) : '<span class="chip ok">Devam ediyor</span>'}</td><td>${s.ended_at ? dur((new Date(s.ended_at) - new Date(s.started_at)) / 1000) : "—"}</td></tr>`).join("") || `<tr><td colspan="3" class="muted">Henüz mesai kaydı yok.</td></tr>`}
          </tbody></table></div></div>

        <div class="glass card-pad s5 card-hover">${head("bell", "Duyurular", "Departman yönetiminden", `<span class="chip">${S.news.length}</span>`)}
          <div class="news-list">${S.news.map(n => `<div class="news">${n.pinned ? `<span class="chip">${ico("pin")}Sabit</span>` : ""}<b>${esc(n.title)}</b><p>${esc(n.body)}</p><small>${dTime(n.created_at)}</small></div>`).join("") || '<p class="muted">Duyuru yok.</p>'}</div></div>

        <div class="glass card-pad s12">${head("calendar", "Bu Hafta Mesai Yapanlar", "Haftalık mesai süresine göre")}
          ${d ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Personel</th><th>Rütbe</th><th>Süre</th></tr></thead><tbody>
          ${d.week.map(w => `<tr><td>${esc(w.name)} ${w.on_duty ? '<span class="chip ok">● Mesaide</span>' : ""}</td><td>${esc(w.rank)}</td><td>${dur(w.seconds)}</td></tr>`).join("") || '<tr><td colspan="3" class="muted">Bu hafta henüz mesai yapan yok.</td></tr>'}</tbody></table></div>` : deptWarn()}</div>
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
    const cnt = k => S.excuses.filter(e => e.status === k).length;
    $("#tab-mazeret").innerHTML = `
      <div class="page-head"><div><span class="eyebrow">Mazeret Bildir</span><h1>Mazeret <span class="gold">Bildirimi</span></h1></div>
        <div class="sum"><span class="chip">${ico("clock")}Beklemede ${cnt("pending")}</span><span class="chip ok">${ico("check")}Onaylı ${cnt("approved")}</span><span class="chip">Toplam ${S.excuses.length}</span></div></div>
      <div class="dgrid">
        <form class="glass card-pad s5" id="exForm" novalidate>${head(ed ? "edit" : "send", ed ? "Mazereti Düzenle" : "Yeni Mazeret", "Katılamayacağınız günleri bildirin")}
          <div class="fields"><div class="field"><label>Başlangıç Tarihi</label><input type="date" id="exS" min="${ed ? "" : today}" value="${ed ? ed.start_date : ""}" required></div>
          <div class="field"><label>Bitiş Tarihi</label><input type="date" id="exE" min="${ed ? "" : today}" value="${ed ? ed.end_date : ""}" required></div></div>
          <div class="field"><label>Mazeret Açıklaması <span class="count" id="exC">0/10</span></label><textarea id="exR" placeholder="Mazeretinizi açıklayın (en az 10 karakter)…">${esc(ed ? ed.reason : "")}</textarea></div>
          <div id="exErr"></div>
          <div style="display:flex;gap:10px"><button class="btn primary" id="exBtn" type="submit">${ico("send")}${ed ? "Güncelle" : "Mazereti Gönder"}</button>${ed ? '<button class="btn" type="button" id="exCancel">Vazgeç</button>' : ""}</div></form>
        <div class="glass card-pad s7">${head("file", "Mazeret Geçmişim", "Gönderdiğiniz tüm mazeretler")}
          ${S.excuses.map(e => `<div class="ex ${e.status}"><div style="flex:1"><b>${dDate(e.start_date)} → ${dDate(e.end_date)}</b> <span class="status ${e.status}">${ST[e.status]}</span><p>${esc(e.reason)}</p>${e.admin_note ? `<p class="note">${ico("chat")} ${esc(e.admin_note)}</p>` : ""}<small>${dTime(e.created_at)}</small></div>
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

  /* ---------------- EL KİTAPÇIĞI — MDT görünümü (## = alt başlık, "- " = madde) ---------------- */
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
    const i = list.findIndex(b => b.id === S.sel), prev = i > 0 ? list[i - 1] : null, next = i >= 0 && i < list.length - 1 ? list[i + 1] : null;
    $("#tab-kitapcik").innerHTML = `
      <div class="mdt-bar glass"><div class="mdt-title"><i></i>MDT · El Kitapçığı & Yönetmelik</div>
        <div class="mdt-search">${ico("search")}<input id="bq" class="search" placeholder="Prosedür, kural veya kelime ara…" value="${esc(S.q)}"></div><span class="chip">${list.length} başlık</span></div>
      <div class="book"><aside class="glass side">
        ${cats.map(c => { const items = list.filter(b => b.category === c); return `<h4>${esc(c)}<em>${items.length}</em></h4>${items.map(b => `<a href="#kitapcik" data-b="${b.id}" class="${b.id === S.sel ? "on" : ""}">${ico("file")}${esc(b.title)}</a>`).join("")}`; }).join("") || '<p class="muted" style="padding:10px">Sonuç yok.</p>'}</aside>
        <article class="glass content">${cur ? `<div class="crumb">${ico("book")} El Kitapçığı ${ico("right")} <b>${esc(cur.category)}</b></div><h2>${esc(cur.title)}</h2>
          <div class="meta"><span class="chip">${ico("shield")}LSSD Prosedürü</span><span class="chip ok">${ico("check")}Güncel</span></div>${fmt(cur.content)}
          <div class="pager">${prev ? `<button class="btn" data-b="${prev.id}">${ico("left")}${esc(prev.title)}</button>` : "<span></span>"}${next ? `<button class="btn" data-b="${next.id}">${esc(next.title)}${ico("right")}</button>` : ""}</div>` : '<p class="muted">Soldan bir başlık seçin.</p>'}</article></div>`;
    const inp = $("#bq"); inp.oninput = () => { S.q = inp.value; const pos = inp.selectionStart; renderBook(); const n = $("#bq"); n.focus(); n.setSelectionRange(pos, pos); };
    $$("[data-b]").forEach(a => a.onclick = ev => { ev.preventDefault(); S.sel = +a.dataset.b; renderBook(); scrollTo({ top: 0, behavior: "smooth" }); });
  }

  /* ---------------- BAŞVURU (form yok, sadece Discord yönlendirmesi) ---------------- */
  function renderApply() {
    const url = SITE.DISCORD_APPLY_URL || "#";
    $("#tab-basvuru").innerHTML = `
      <div class="page-head"><div><span class="eyebrow">Başvuru</span><h1>LSSD'ye <span class="gold">Katıl</span></h1></div></div>
      <section class="apply-hero glass"><div class="ico" style="margin:0 auto 14px;width:64px;height:64px;font-size:1.8rem">${ico("chat")}</div><span class="eyebrow">Discord Üzerinden</span>
        <h2>Başvurular <span class="gold">Discord'da</span> alınır</h2><p>Bu sitede başvuru formu yoktur ve başvuru verisi toplanmaz. Aşağıdaki bilgileri okuyup Discord sunucumuzdan başvurunuzu yapabilirsiniz.</p>
        <a class="btn discord-btn lg" href="${esc(url)}" target="_blank" rel="noopener">${ico("chat")}Discord'a Git${ico("ext")}</a></section>
      <div class="dgrid">
        <div class="glass card-pad s3 card-hover"><div class="ci">${ico("mic")}</div><h3 style="margin-top:14px">Mikrofon</h3><p class="muted">Kaliteli ve gürültüsüz bir mikrofon zorunludur.</p></div>
        <div class="glass card-pad s3 card-hover"><div class="ci">${ico("star")}</div><h3 style="margin-top:14px">RP Kalitesi</h3><p class="muted">Saygılı, gerçekçi ve sürükleyici rol yapma beklenir.</p></div>
        <div class="glass card-pad s3 card-hover"><div class="ci">${ico("user")}</div><h3 style="margin-top:14px">Yaş Sınırı</h3><p class="muted">OOC yaşınız en az 18 olmalıdır.</p></div>
        <div class="glass card-pad s3 card-hover"><div class="ci">${ico("bell")}</div><h3 style="margin-top:14px">Dönüş Süresi</h3><p class="muted">Ortalama 2–5 iş günü; sonuç Discord DM ile bildirilir.</p></div>
      </div>`;
  }
  boot();
})();
