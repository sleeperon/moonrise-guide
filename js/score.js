/* Калькулятор очков событий: сколько очков дадут ускорения, обучение, энергия, материалы и т. п.
   Данные — data/score.json (score_data.py): правила начисления и этапы событий с порогами наград.
   Запасы игрока общие для всех событий (ключ — подпись строки), хранятся в браузере (gaider.score). */
"use strict";

CALC_TABS.push(["score", "Очки событий", "star", "Сколько очков дадут ваши запасы", undefined, "Славный Владыка"]);

const SC_ICONS = { min: "hourglass", tier: "helmet", hero: "crown", energy: "bolt", ap: "swords", quill: "swords",
  gear: "shield", beast: "sprout", charm: "star", relic: "gem", legacy: "star", coin: "gem", daily: "calendar",
  loss: "heal", gem: "gem" };
const SC_PIC = { hero: () => pic("heroes", "ch"), energy: () => pic("energy", "ch"), ap: () => pic("ap", "ch"), quill: () => tImg("Квилла", "ch"), gear: () => pic("gear", "ch"),
  beast: () => pic("beasts", "ch"), charm: () => gimg("item", "314001", "ch"), relic: () => tImg("Кровавая Жертва и реликвии", "ch"), legacy: () => tImg("Маска Бездны", "ch"),
  coin: () => gimg("item", 618089, "ch") || tImg("Счастливая Монета", "ch"), daily: () => pic("list", "ch"), loss: () => pic("heal", "ch"), gem: () => pic("gems", "ch") };
function scIcon(k) {
  const [t, v] = k.split(":");
  if (t === "res") return v === "jasper" ? tImg("Яшма", "ch") || icon("gem") : resIcon(v, "ch");
  if (t === "min") return gimg("sp", `${v}:3600`, "ch") || pic("time", "ch") || icon("hourglass");
  if (t === "tier") { const a = (DATA.armies || []).find(x => x.t === +v && x.k === "Пехота") || (DATA.armies || []).find(x => x.t === +v); return (a && gimg("army", a.id, "ch")) || icon("helmet"); }
  if (t === "item") return gimg("item", v, "ch") || icon("gem");
  if (t === "pow") return pic(v === "tech" ? "research" : "build", "ch") || icon(v === "tech" ? "flask" : "hammer");
  return (SC_PIC[t] && SC_PIC[t]()) || icon(SC_ICONS[t] || "star");
}
// очки за n: «x» — за каждую штуку, «d» — 1 очко за p единиц
function scPoints(row, n) { return row[2] === "d" ? Math.floor(n / row[1]) : n * row[1]; }
function scPrice(row) { return row[2] === "d" ? `1 очко за ${fmt(row[1])}` : `${fmt(row[1])} за 1`; }
function scAgeText(age) {
  if (!age) return "";
  return age[1] ? `сервер ${age[0]}–${age[1]} дн.` : `сервер от ${age[0]} дн.`;
}
const scName = s => s.n.replace(/\s*\(\d+\/\d+\)\s*/, "");
function scAgeOk(age, days) { return !age || (days >= age[0] && (!age[1] || days < age[1])); }
// очки этапа по запасам игрока
function scStage(stage, inp) {
  const R = DATA.score.rules;
  let total = 0;
  const parts = stage.src.map(rid => {
    const r = R[rid], sum = r.rows.reduce((a, row) => a + scPoints(row, +inp[row[0]] || 0), 0);
    total += sum;
    return { rid, r, sum };
  });
  const reached = stage.gifts.filter(g => total >= g).length;
  return { total, parts, reached, next: stage.gifts[reached] };
}

function scoreView(body) {
  const S = DATA.score;
  if (!S || !S.events.length) { body.innerHTML = `<p class="hint">Нет файла data/score.json — соберите его скриптом build_data.py.</p>`; return; }
  const days = typeof serverAge === "function" ? serverAge(Date.now()) : 365;
  const saved = store("score") || {};
  const st = { ev: saved.ev, stage: +saved.stage || 0, inp: saved.inp || {} };
  const ho = CALC.handoff && CALC.handoff.score;
  // из стройки приходят и минуты ускорений: свой запас ими не затираем
  if (ho) { for (const k in ho.inp || {}) if (!BAG.labels()[k] || !st.inp[k]) st.inp[k] = ho.inp[k]; if (ho.ev) { st.ev = ho.ev; st.stage = ho.stage || 0; } }
  const byId = id => S.events.find(e => String(e.id) === String(id));
  // событие по умолчанию — Славный Владыка (на молодых серверах) или Владыка Всех Земель для возраста сервера
  const pref = ["Славный Владыка", "Владыка Всех Земель"];
  if (!byId(st.ev)) st.ev = (pref.map(n => S.events.find(e => e.n === n && scAgeOk(e.age, days))).find(Boolean)
    || S.events.find(e => e.stages.length > 1 && scAgeOk(e.age, days)) || S.events[0]).id;

  body.innerHTML = `<div class="grid2">
    <div class="card stack">
      <h2>${icon("star")}Событие</h2>
      <div class="selrow"><span class="bti" id="sImg"></span>
        <label class="fl grow">Событие<select id="sEv"></select></label></div>
      <label class="fl" id="sStageL">Этап<select id="sStages"></select></label>
      <p class="hint ih">${icon("info")}<span>Вашему серверу ${days} дн. (меняется в разделе «События»). </span></p>
      <div id="sInputs" class="stack"></div>
      ${bagNote()}
      <div class="gall"><button type="button" class="btn ghost s" data-sclear>${icon("back")}Очистить запас</button></div>
    </div>
    <div class="card stack" id="sOut"></div>
  </div>
  <section class="card" id="sBest"></section>`;

  function fillEv() {
    const multi = S.events.filter(e => e.stages.length > 1), one = S.events.filter(e => e.stages.length === 1);
    const opt = e => `<option value="${e.id}" ${String(e.id) === String(st.ev) ? "selected" : ""}>${esc(e.n)}${e.age ? ` · ${e.age[1] ? `${e.age[0]}–${e.age[1]}` : `от ${e.age[0]}`} дн.` : ""}${scAgeOk(e.age, days) ? "" : " — не ваш сервер"}</option>`;
    $("#sEv").innerHTML = `<optgroup label="Многодневные">${multi.map(opt).join("")}</optgroup><optgroup label="На один-два дня">${one.map(opt).join("")}</optgroup>`;
  }
  function drawStages() {
    const ev = byId(st.ev);
    st.stage = Math.min(st.stage, ev.stages.length - 1);
    $("#sImg").innerHTML = gimg("ev", ev.n, "bt-img") || icon("star");
    $("#sStageL").hidden = ev.stages.length < 2;
    $("#sStages").innerHTML = ev.stages.map((s, i) => `<option value="${i}" ${i === st.stage ? "selected" : ""}>${i + 1}. ${esc(scName(s))}${s.dur ? ` · ${s.dur} ч` : ""}</option>`).join("");
  }
  function drawInputs() {
    const ev = byId(st.ev), stage = ev.stages[st.stage], R = S.rules;
    // у правила из одной строки заголовок не нужен: очки пишутся прямо в строке
    $("#sInputs").innerHTML = stage.src.map(rid => {
      const r = R[rid], one = r.rows.length === 1;
      return `<div class="sgrp">${one ? "" : `<h3>${esc(r.n)} <b class="ssum" data-sum="${rid}"></b></h3>`}
        ${r.rows.map(row => `<label class="srow"><span class="sci">${scIcon(row[3])}</span>
          <span class="scn">${esc(row[0])}<small>${esc(scPrice(row))}${one ? ` <b class="scv" data-sum="${rid}"></b>` : ""}</small></span>
          <input type="number" inputmode="numeric" min="0" step="1" data-k="${esc(row[0])}" value="${esc(st.inp[row[0]] ?? "")}" placeholder="0"></label>`).join("")}</div>`;
    }).join("");
  }
  function draw() {
    store("score", st);
    const ev = byId(st.ev), stage = ev.stages[st.stage], res = scStage(stage, st.inp);
    res.parts.forEach(p => { const el = $(`#sInputs [data-sum="${p.rid}"]`); if (el) el.textContent = p.sum ? (el.classList.contains("scv") ? "· +" : "+") + fmtShort(p.sum) : ""; });
    const miss = res.next ? res.next - res.total : 0;
    // чем добрать до следующей ступени: по каждой строке этапа — сколько нужно
    const fill = res.next ? stage.src.flatMap(rid => S.rules[rid].rows.map(row => [row, row[2] === "d" ? miss * row[1] : Math.ceil(miss / row[1])]))
      .sort((a, b) => b[0][1] - a[0][1]).slice(0, 8) : [];
    const week = ev.stages.length > 1 ? ev.stages.map((s, i) => ({ s, i, r: scStage(s, st.inp) })) : null;
    $("#sOut").innerHTML = `
      <div class="ohead">${gimg("ev", ev.n, "hd")}<div><h2>${esc(ev.n)}</h2>
        <div class="olv">${ev.stages.length > 1 ? `<span class="tag">этап ${st.stage + 1} из ${ev.stages.length}</span>` : ""}<span class="mutedc">${scName(stage) !== ev.n ? esc(scName(stage)) + " · " : ""}${stage.dur} ч${ev.age ? " · " + esc(scAgeText(ev.age)) : ""}</span></div></div></div>
      <div class="stats">
        ${stat("Очки этапа", fmtShort(res.total), fmt(res.total), "big", "star", "c-gold")}
        ${stage.gifts.length ? stat("Ступень наград", `${res.reached} из ${stage.gifts.length}`, res.next ? `до следующей ${fmtShort(miss)}` : "все ступени взяты", res.next ? "" : "ok", "crown", res.next ? "c-accent" : "c-ok") : ""}
      </div>
      ${stage.gifts.length ? `<div class="tiers">${stage.gifts.map((g, i) => `<span class="tier${res.total >= g ? " ok" : i === res.reached ? " next" : ""}" title="${i + 1}-я ступень">${i + 1}<b>${fmtShort(g)}</b></span>`).join("")}</div>` : ""}
      ${res.next ? `<div class="plist"><h3>${icon("arrow")}Чем добрать ${fmtShort(miss)} до ${res.reached + 1}-й ступени</h3>
        <div class="fills">${fill.map(([row, n]) => `<span class="fillc">${scIcon(row[3])}<span>${esc(row[0].replace(/, (ед|шт|мин|юнитов|побед)\.?$/, ""))}</span><b>${fmtShort(n)}${/мин$/.test(row[0]) ? " мин" : ""}</b></span>`).join("")}</div>
        <p class="hint">Любое одно из списка — или сочетание.</p></div>` : ""}
      ${week ? `<div><h3>${icon("calendar")}Все этапы с вашими запасами</h3>
        <div class="tbl-wrap"><table class="alltabs"><thead><tr><th class="l">Этап</th><th>Очки</th><th>Ступень</th></tr></thead><tbody>
        ${week.map(w => `<tr data-st="${w.i}" class="${w.i === st.stage ? "sel" : ""}"><td class="l t">${w.i + 1}. ${esc(scName(w.s))}</td>
          <td>${w.r.total ? fmtShort(w.r.total) : "—"}</td><td>${w.s.gifts.length ? `${w.r.reached}/${w.s.gifts.length}` : "—"}</td></tr>`).join("")}
        </tbody></table></div></div>` : ""}
      <p class="hint ih">${icon("info")}<span>Цена действий — из таблиц игры (${esc(DATA.meta.version)}). Сбор ресурсов: «1 очко за N» — по описанию в игре, со счётом в игре не сверено.</span></p>`;
    drawBest();
  }
  // где запас даст больше всего: все события вашего сервера, этапы с очками
  function drawBest() {
    const rows = [];
    for (const e of S.events) {
      if (!scAgeOk(e.age, days)) continue;
      e.stages.forEach((s, i) => {
        const r = scStage(s, st.inp);
        if (r.total > 0) rows.push({ e, s, i, r, frac: s.gifts.length ? r.reached / s.gifts.length : 0 });
      });
    }
    rows.sort((a, b) => b.frac - a.frac || b.r.total - a.r.total);
    $("#sBest").innerHTML = `<div class="bhead"><h2>${icon("scales")}Где ваш запас даст больше</h2>
        <span class="hint">События вашего сервера, где запас приносит очки. Сверху — где он закрывает больше ступеней наград.</span></div>
      ${rows.length ? `<div class="tbl-wrap"><table class="alltabs"><thead><tr><th class="l">Событие</th><th class="l">Этап</th><th>Очки</th><th>Ступень</th></tr></thead><tbody>
        ${rows.slice(0, 30).map(x => `<tr data-ev="${x.e.id}" data-st="${x.i}" class="${String(x.e.id) === String(st.ev) && x.i === st.stage ? "sel" : ""}">
          <td class="l t">${gimg("ev", x.e.n, "ch")}${esc(x.e.n)}</td><td class="l t">${x.e.stages.length > 1 ? esc(scName(x.s)) : "—"}</td>
          <td>${fmtShort(x.r.total)}</td><td>${x.s.gifts.length ? `${x.r.reached}/${x.s.gifts.length}` : "—"}</td></tr>`).join("")}
      </tbody></table></div>` : `<p class="hint">Впишите свои запасы слева — здесь появится, в каких событиях они дадут больше очков.</p>`}`;
  }

  $("#sEv").onchange = e => { st.ev = e.target.value; st.stage = 0; drawStages(); drawInputs(); draw(); };
  $("#sStages").onchange = e => { st.stage = +e.target.value; drawStages(); drawInputs(); draw(); };
  $("#sInputs").oninput = e => {
    const k = e.target.dataset.k;
    if (!k) return;
    if (e.target.value === "" || +e.target.value <= 0) delete st.inp[k]; else st.inp[k] = +e.target.value;
    draw();
  };
  body.onclick = e => {
    if (e.target.closest("[data-sclear]")) { if (BAG.clear()) { st.inp = {}; drawInputs(); draw(); } return; }
    const tr = e.target.closest("tr[data-st]");
    if (!tr) return;
    if (tr.dataset.ev) { st.ev = tr.dataset.ev; fillEv(); }
    st.stage = +tr.dataset.st;
    drawStages(); drawInputs(); draw();
    if (tr.dataset.ev) $("#page-calc").scrollIntoView({ behavior: "smooth", block: "start" });
  };
  fillEv(); drawStages(); drawInputs(); draw();
}
CALC_VIEWS.score = scoreView;
