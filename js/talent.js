/* Способности героев: сколько Очков Способностей (обычных и Элитных цвета героя) нужно на выбранные ступени ветки,
   с обязательными ступенями-предшественниками, как кнопка «Улучшить сразу» в игре.
   Данные — data/grow.json → talent (grow_data.py). Настройки и запасы — в браузере (gaider.talent). */
"use strict";

CALC_TABS.push(["talent", "Способности", "crown", "Очки на ветку героя", undefined, "Очки Способностей"]);

const TAL_PTS = 622000;            // Очки Способностей; Элитные — 622000 + цвет героя (1–5)
const TAL_REFUND = 0.8;            // Свиток Сброса возвращает 80% обычных Очков и все Элитные

function talData() { return DATA.grow && DATA.grow.talent; }
function talHero(id) { return (DATA.heroes || []).find(h => h.id === +id); }
function talHeroes() {
  const T = talData();
  return T.heroes.map(([id, color, lines]) => ({ id, color, lines, h: talHero(id) }))
    .filter(x => x.h).sort((a, b) => b.h.maxStar - a.h.maxStar || a.h.n.localeCompare(b.h.n, "ru"));
}
function talLineName(T, id) {
  const l = T.lines[id];
  return l ? l.n + (l.home ? " · без марша" : "") : String(id);
}
// узлы ветки: {id, n, info, vals, s, unlock, c1, c2, row}
function talNodes(T, line) {
  return (T.lines[line] ? T.lines[line].nodes : []).map(([id, n, info, vals, s, unlock, c1, c2, row]) =>
    ({ id, n, info, vals, s, unlock, c1, c2, row, max: vals.length }));
}
const talVal = (node, lv) => lv > 0 ? node.vals[Math.min(lv, node.max) - 1] : 0;
const talNum = v => Number.isInteger(v) ? fmt(v) : String(v).replace(".", ",");
// подпись бонуса: «Атака Пехоты: {v}%» → ["Атака Пехоты", "%"]
function talParts(node) {
  const i = (node.info || "").indexOf("{v}");
  if (i < 0) return [node.info || node.n, "", ""];
  const head = node.info.slice(0, i), minus = /−$/.test(head);
  return [head.replace(/[:\s−]+$/, ""), node.info.slice(i + 3), minus ? "−" : ""];
}
function talFmtVal(node, v) { const [l, u, m] = talParts(node); return `${l}: ${m}${talNum(v)}${u}`; }

/* цели с обязательными ступенями: eff[id] — до какого уровня дойдёт ступень, why[id] — ради какой ступени поднята */
function talClosure(nodes, cur, tgt) {
  const by = Object.fromEntries(nodes.map(n => [n.id, n]));
  const eff = {}, why = {};
  nodes.forEach(n => { eff[n.id] = Math.max(cur[n.id] || 0, tgt[n.id] || 0); });
  const stack = nodes.filter(n => eff[n.id] > 0).map(n => n.id);
  while (stack.length) {
    const id = stack.pop(), n = by[id];
    for (const [pid, g] of n.unlock) {
      if (!by[pid] || eff[pid] >= g) continue;
      eff[pid] = g;
      why[pid] = n.n;
      stack.push(pid);
    }
  }
  return { eff, why };
}
// цена с уровня a до b: первый уровень — c1, следующие — c2; [обычные, Элитные, третий]
function talCost(node, a, b) {
  const p = [0, 0, 0];
  for (let lv = a + 1; lv <= b; lv++) (lv === 1 ? node.c1 : node.c2).forEach((v, i) => { p[i] += v; });
  return p;
}
// бонусы ветки по подписи: одинаковые («Атака Пехоты») складываются
function talBonus(nodes, lv) {
  const sum = new Map();
  for (const n of nodes) {
    const v = talVal(n, lv[n.id] || 0);
    if (!v) continue;
    const k = n.info || n.n;
    sum.set(k, { node: n, v: ((sum.get(k) || {}).v || 0) + v });
  }
  return sum;
}

function talentView(body) {
  const T = talData();
  if (!T || !DATA.heroes) { body.innerHTML = `<p class="hint">Нет данных о Способностях — соберите их скриптом build_data.py.</p>`; return; }
  const list = talHeroes();
  const st = Object.assign({ hero: null, line: null, awk: 5, by: {}, have: {} }, store("talent") || {});
  const ho = CALC.handoff && CALC.handoff.talent;
  if (ho && ho.hero) { st.hero = ho.hero; st.line = ho.line || null; }
  if (!list.some(x => x.id === +st.hero)) st.hero = (list.find(x => x.h.n === "Седрик") || list[0]).id;

  body.innerHTML = `<div class="grid2">
    <div class="card stack">
      <h2>${icon("crown")}Герой и ветка</h2>
      <div class="selrow"><span class="bti" id="tImg"></span>
        <label class="fl grow">Герой<select id="tHero">${list.map(x =>
          `<option value="${x.id}">${esc(x.h.n)} · ${x.h.maxStar}★</option>`).join("")}</select></label></div>
      <div class="row"><label class="f">Ветка<select id="tLine"></select></label>
        <label class="f">Пробуждение героя<select id="tAwk">${[2, 3, 4, 5].map(a => `<option value="${a}">+${a}</option>`).join("")}</select></label></div>
      <div class="gall"><button type="button" class="btn ghost s" data-tq="all">${icon("star")}Вся ветка</button>
        <button type="button" class="btn ghost s" data-tq="clear">${icon("back")}Убрать цели</button>
        <button type="button" class="btn ghost s" data-tq="zero">Ничего не изучено</button></div>
      <p class="hint ih">${icon("info")}<span>Способности открываются у героя 5★ и выше после прорыва на 210-м уровне. Ниже у каждой ступени укажите, сколько уже изучено и до какого уровня качать — обязательные ступени посчитаются сами.</span></p>
      <div id="tHave" class="stack"></div>
    </div>
    <div class="card stack" id="tOut"></div>
  </div>
  <section class="card" id="tNodes"></section>`;

  const heroOf = () => list.find(x => x.id === +st.hero);
  const lvOf = () => {
    const k = st.hero;
    st.by[k] = st.by[k] || { cur: {}, tgt: {} };
    return st.by[k];
  };
  const ptsOf = x => [TAL_PTS, TAL_PTS + (x.color || 0), 0];
  const ptsName = (x, i) => i === 2 ? "Третий ресурс" : growName(String(ptsOf(x)[i]));

  function fillHero() {
    const x = heroOf();
    $("#tHero").value = x.id;
    $("#tImg").innerHTML = gimg("hero", x.id) || icon("crown");
    if (!x.lines.map(String).includes(String(st.line))) st.line = x.lines[0];
    $("#tLine").innerHTML = x.lines.map(l => `<option value="${l}" ${String(l) === String(st.line) ? "selected" : ""}>${esc(talLineName(T, l))}</option>`).join("");
    $("#tAwk").value = st.awk;
    $("#tHave").innerHTML = `<h3>${icon("scales")}Есть в запасе</h3>` + [0, 1, 2].map(i => {
      const id = ptsOf(x)[i];
      return `<label class="srow"><span class="sci">${(id && gimg("item", String(id), "ch")) || icon("gem")}</span>
        <span class="scn">${esc(ptsName(x, i))}${i === 2 ? "<small>название — в окне Способностей</small>" : ""}</span>
        <input type="number" inputmode="numeric" min="0" step="1" data-th="${i}" value="${esc(st.have[i === 1 ? "e" + x.color : i] ?? "")}" placeholder="0"></label>`;
    }).join("");
  }

  function drawNodes(nodes, eff, why) {
    const L = lvOf(), rows = new Map();
    nodes.forEach(n => { if (!rows.has(n.row)) rows.set(n.row, []); rows.get(n.row).push(n); });
    const opt = (n, v) => levelOptions(n.max, v, 0, i => i ? `${i}/${n.max}` : "—");
    $("#tNodes").innerHTML = `<h2>${icon("section")}${esc(talLineName(T, st.line))}: ступени</h2>
      <div class="tal-head"><span>Ступень</span><span>Изучено</span><span>Цель</span></div>
      ${[...rows.entries()].map(([r, ns]) => `<div class="tal-row-h">Ряд ${r}</div>` + ns.map(n => {
        const cur = L.cur[n.id] || 0, tgt = Math.max(cur, L.tgt[n.id] || 0), e = eff[n.id] || 0;
        const lock = n.s > st.awk;
        const price = [n.c1[0] && `${fmt(n.c1[0])}`, n.c1[1] && `${fmt(n.c1[1])} Элитных`, n.c1[2] && `${fmt(n.c1[2])} третьего`].filter(Boolean).join(" + ");
        return `<div class="tal-n${e > cur ? " up" : ""}${lock ? " lock" : ""}">
          <div class="tal-t"><b>${esc(n.n)}</b>
            <small>${esc(talFmtVal(n, n.vals[n.max - 1]))}${n.max > 1 ? ` на ${n.max}-м ур.` : ""} · за уровень ${esc(price)}${n.s > 2 ? ` · Пробуждение +${n.s}` : ""}</small>
            ${e > tgt ? `<small class="tal-why">${icon("arrow")}до ${e}-го ур.: нужно для «${esc(why[n.id] || "")}»</small>` : ""}
            ${lock && e > cur ? `<small class="tal-why warn">${icon("warn")}нужно Пробуждение +${n.s}</small>` : ""}</div>
          <select data-tc="${n.id}" aria-label="Изучено: ${esc(n.n)}">${opt(n, cur)}</select>
          <select data-tt="${n.id}" aria-label="Цель: ${esc(n.n)}">${opt(n, tgt)}</select>
        </div>`;
      }).join("")).join("")}`;
  }

  function draw() {
    store("talent", st);
    const x = heroOf(), L = lvOf(), nodes = talNodes(T, st.line);
    const { eff, why } = talClosure(nodes, L.cur, L.tgt);
    const need = [0, 0, 0], spent = [0, 0, 0];
    let awkNeed = 0, steps = 0;
    for (const n of nodes) {
      const cur = L.cur[n.id] || 0, e = eff[n.id] || 0;
      talCost(n, cur, e).forEach((v, i) => { need[i] += v; });
      talCost(n, 0, cur).forEach((v, i) => { spent[i] += v; });
      if (e > cur) { awkNeed = Math.max(awkNeed, n.s); steps += e - cur; }
    }
    const have = [+st.have[0] || 0, +st.have["e" + x.color] || 0, +st.have[2] || 0];
    const miss = need.map((v, i) => Math.max(0, v - have[i]));
    const before = talBonus(nodes, L.cur), after = talBonus(nodes, eff);
    const bonus = [...after.entries()].map(([k, a]) => {
      const b = before.get(k);
      return [a.node, a.v, b ? b.v : 0];
    }).filter(([, a, b]) => a !== b);
    const tile = i => need[i] ? stat(ptsName(x, i), fmtShort(need[i]), !have[i] ? fmt(need[i]) : miss[i] ? `не хватает ${fmt(miss[i])}` : "хватает",
      miss[i] || !have[i] ? "" : "ok", (ptsOf(x)[i] && gimg("item", String(ptsOf(x)[i]))) || "gem", "c-gold") : "";
    const refund = [Math.floor(spent[0] * TAL_REFUND), spent[1]];

    $("#tOut").innerHTML = !steps ? `<div class="ohead">${gimg("hero", x.id, "hd")}<div><h2>${esc(x.h.n)}</h2>
        <div class="olv"><span class="tag">${esc(talLineName(T, st.line))}</span></div></div></div>
      <p class="empty">Выберите цели у ступеней ниже или нажмите «Вся ветка».</p>
      ${spent[0] ? `<p class="hint ih">${icon("info")}<span>Уже вложено ${fmt(spent[0])} обычных и ${fmt(spent[1])} Элитных Очков. Свиток Сброса вернёт ${fmt(refund[0])} обычных и ${fmt(refund[1])} Элитных.</span></p>` : ""}`
      : `<div class="ohead">${gimg("hero", x.id, "hd")}<div><h2>${esc(x.h.n)}</h2>
        <div class="olv"><span class="tag">${esc(talLineName(T, st.line))}</span><span class="mutedc">${steps} ${plural(steps, "уровень", "уровня", "уровней")} ступеней</span></div></div></div>
      <div class="stats">${tile(0)}${tile(1)}${tile(2)}
        ${stat("Пробуждение героя", "+" + awkNeed, awkNeed > st.awk ? `сейчас +${st.awk} — не хватает` : "хватает", awkNeed > st.awk ? "" : "ok", "star", awkNeed > st.awk ? "c-accent" : "c-ok")}</div>
      ${bonus.length ? `<div class="plist"><h3>${icon("arrow")}Что даст</h3><ul class="tal-bonus">${bonus.map(([n, a, b]) =>
        `<li><span>${esc(talParts(n)[0])}</span><b>${b ? `${talParts(n)[2]}${talNum(b)}${esc(talParts(n)[1])} → ` : ""}${talParts(n)[2]}${talNum(a)}${esc(talParts(n)[1])}</b></li>`).join("")}</ul></div>` : ""}
      ${spent[0] ? `<p class="hint ih">${icon("info")}<span>Уже вложено ${fmt(spent[0])} обычных и ${fmt(spent[1])} Элитных Очков. Свиток Сброса вернёт ${fmt(refund[0])} обычных и ${fmt(refund[1])} Элитных.</span></p>` : ""}
      <p class="hint ih">${icon("info")}<span>Цена — по таблице игры ${esc(DATA.meta.version)}; сверена с викториной игры («Мото-рейд»: 1 500 + 70 Элитных). Элитные Очки — цвета героя (${esc(x.h.fac || "")}).</span></p>`;
    drawNodes(nodes, eff, why);
  }

  $("#tHero").onchange = e => { st.hero = +e.target.value; st.line = null; fillHero(); draw(); };
  $("#tLine").onchange = e => { st.line = +e.target.value; draw(); };
  $("#tAwk").onchange = e => { st.awk = +e.target.value; draw(); };
  body.querySelector(".gall").onclick = e => {
    const q = e.target.closest("[data-tq]");
    if (!q) return;
    const L = lvOf(), nodes = talNodes(T, st.line);
    nodes.forEach(n => {
      if (q.dataset.tq === "all") { if (n.s <= st.awk) L.tgt[n.id] = n.max; }
      else if (q.dataset.tq === "clear") delete L.tgt[n.id];
      else { delete L.cur[n.id]; delete L.tgt[n.id]; }
    });
    draw();
  };
  $("#tHave").oninput = e => {
    const i = e.target.dataset.th;
    if (i === undefined) return;
    const k = i === "1" ? "e" + heroOf().color : i;
    if (e.target.value === "" || +e.target.value <= 0) delete st.have[k]; else st.have[k] = +e.target.value;
    draw();
  };
  $("#tNodes").onchange = e => {
    const L = lvOf(), c = e.target.dataset.tc, t = e.target.dataset.tt;
    if (c) { if (+e.target.value) L.cur[c] = +e.target.value; else delete L.cur[c]; }
    if (t) { if (+e.target.value) L.tgt[t] = +e.target.value; else delete L.tgt[t]; }
    draw();
  };
  fillHero(); draw();
}
CALC_VIEWS.talent = talentView;

/* открыть калькулятор Способностей на герое и ветке (из Справочника) */
function talOpenCalc(hero, line) {
  const ho = { talent: { hero: +hero, line: +line || null } };
  CALC.tab = "talent";
  store("calcTab", "talent");
  if (PAGES.calc.inited) CALC.go("talent", ho); else CALC.handoff = ho;
  location.hash = "calc";
}

/* блок «Способности» в карточке героя: три ветки, главные бонусы всей ветки, кнопка расчёта */
function talCardHtml(h) {
  const T = talData();
  const rec = T && T.heroes.find(x => x[0] === h.id);
  if (!rec) return "";
  const [, color, lines] = rec;
  const rows = lines.map(l => {
    const nodes = talNodes(T, l), full = Object.fromEntries(nodes.map(n => [n.id, n.max]));
    const top = [...talBonus(nodes, full).values()]
      .filter(b => talParts(b.node)[1] === "%" && !talParts(b.node)[2])
      .sort((a, b) => b.v - a.v).slice(0, 3)
      .map(b => `${esc(talParts(b.node)[0])} <b>+${talNum(b.v)}%</b>`);
    const ln = T.lines[l];
    return `<li><div class="tal-cl"><b>${esc(ln.n)}</b>${ln.home ? ` <span class="mutedc">· без марша</span>` : ""}
        <small>${top.join(" · ")}</small></div>
      <button type="button" class="btn ghost s" data-tal-hero="${h.id}" data-tal-line="${l}" title="Сколько очков нужно на эту ветку">${icon("scales")}Посчитать</button></li>`;
  }).join("");
  const elite = growName(String(TAL_PTS + color));
  return `<details class="more"><summary>Способности · ${lines.length} ${plural(lines.length, "ветка", "ветки", "веток")}</summary>
    <ul class="tal-card">${rows}</ul>
    <p class="hint">Бонусы — вся ветка на максимуме. Элитные очки этого героя: ${esc(elite)}. Специальный Оберег героя усиливает войска, только пока надет на него: у A и S бонусы полные, открываются на Пробуждении +0, +2 и +4.</p>
  </details>`;
}
