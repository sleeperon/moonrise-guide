/* Прокачка: уровни Героя (опыт и Манускрипты на прорывах), Оберег (Стружка и Точильные камни), Святая (опыт и Сила).
   Данные — data/grow.json (grow_data.py). Настройки и запасы — в браузере (gaider.grow). */
"use strict";

CALC_TABS.push(["grow", "Герои и Святая", "crown", "Опыт, Стружка, Манускрипты", undefined, "Церковь и Святая"]);

const GROW_KINDS = {
  hero: { n: "Уровень героя", ic: "crown" },
  charm: { n: "Оберег героя", ic: "shield" },
  saint: { n: "Святая", ic: "star" },
};

function growName(id) { return (DATA.grow && DATA.grow.names[id]) || (DATA.meta.itemNames || {})[id] || "Предмет " + id; }
function growTiles(items) {
  return Object.entries(items).filter(([, n]) => n > 0).map(([id, n]) =>
    stat(growName(id), fmtShort(n), fmt(n), "item", gimg("item", id) || "gem", "c-gold")).join("");
}

// расчёт по виду прокачки: {exp, items: {id: шт.}, pow?, notes: []}
function growCalc(kind, a, b, G) {
  const out = { exp: 0, items: {}, notes: [] };
  const add = (id, n) => { out.items[id] = (out.items[id] || 0) + n; };
  if (kind === "hero") {
    for (let lv = a; lv < b; lv++) {
      const c = G.hero.cost[lv];
      if (c) { c.forEach(([id, n]) => add(id, n)); out.notes.push(lv); }
      else out.exp += G.hero.exp[lv - 1] || 0;
    }
  } else if (kind === "charm") {
    const T = G.charm.tot;
    out.exp = (T[b - 1] || 0) - (T[a - 1] || 0);
    // Пробуждения: потолок уровня растёт по звёздам; берём то, что нужно для цели сверх нынешнего потолка
    const S = G.charm.stars, starOf = lv => S.findIndex(s => s[0] >= lv);
    for (let i = Math.max(0, starOf(a)); i < starOf(b); i++) { S[i][2].forEach(([id, n]) => add(id, n)); out.notes.push(S[i]); }
  } else {
    for (let lv = a; lv < b; lv++) out.exp += G.saint.exp[lv - 1] || 0;
    out.pow = (G.saint.pow[b - 1] || 0) - (G.saint.pow[a - 1] || 0);
  }
  return out;
}

function growView(body) {
  const G = DATA.grow;
  if (!G) { body.innerHTML = `<p class="hint">Нет файла data/grow.json — соберите его скриптом build_data.py.</p>`; return; }
  const max = { hero: G.hero.exp.length, charm: G.charm.tot.length, saint: G.saint.exp.length };
  const st = Object.assign({ kind: "hero", lv: {}, have: {} }, store("grow") || {});
  const lvOf = k => Object.assign({ hero: [1, 30], charm: [1, 12], saint: [1, 20] }[k].slice(), st.lv[k] || []);

  body.innerHTML = `<div class="grid2">
    <div class="card stack">
      <h2>${icon("crown")}Что качаем</h2>
      <label class="fl">Прокачка<select id="gKind">${Object.entries(GROW_KINDS).map(([k, v]) =>
        `<option value="${k}" ${k === st.kind ? "selected" : ""}>${esc(v.n)}</option>`).join("")}</select></label>
      <div class="row"><label class="f">Сейчас, ур.<select id="gFrom"></select></label>
        <label class="f">Цель, ур.<select id="gTo"></select></label></div>
      <div class="gall" id="gQuick"></div>
      <div id="gHave" class="stack"></div>
    </div>
    <div class="card stack" id="gOut"></div>
  </div>`;

  // запасы: какими предметами меряется опыт этого вида
  const stock = kind => kind === "charm" ? G.charm.shav : kind === "saint" ? G.saint.items : [];
  function fillLevels() {
    const [a, b] = lvOf(st.kind), m = max[st.kind];
    $("#gFrom").innerHTML = levelOptions(m, Math.min(a, m), 1);
    $("#gTo").innerHTML = levelOptions(m, Math.min(Math.max(b, a), m), 1);
    $("#gQuick").innerHTML = [["+1", 1], ["+5", 5], ["+10", 10], ["Максимум", m]].map(([t, n]) =>
      `<button type="button" class="btn ghost s" data-gq="${n === m ? "max" : n}">${t}</button>`).join("");
    const list = stock(st.kind);
    $("#gHave").innerHTML = list.length ? `<h3>${icon("scales")}Есть в запасе</h3>
      ${list.map(([id, v]) => `<label class="srow"><span class="sci">${gimg("item", id, "ch") || icon("gem")}</span>
        <span class="scn">${esc(growName(id))}<small>${fmt(v)} опыта за 1</small></span>
        <input type="number" inputmode="numeric" min="0" step="1" data-gh="${id}" value="${esc(st.have[id] ?? "")}" placeholder="0"></label>`).join("")}`
      : `<p class="hint ih">${icon("info")}<span>Опыт героя копится сам (Кампания, Холм Героев, награды) — здесь только сколько его нужно и какие Манускрипты понадобятся на прорывах.</span></p>`;
  }
  function draw() {
    store("grow", st);
    let [a, b] = lvOf(st.kind);
    const kind = st.kind, m = max[kind];
    a = Math.min(a, m); b = Math.min(Math.max(b, a), m);
    const r = growCalc(kind, a, b, G), list = stock(kind);
    const haveExp = list.reduce((s, [id, v]) => s + (+st.have[id] || 0) * v, 0);
    const miss = Math.max(0, r.exp - haveExp);
    // недостающий опыт — в штуках каждого предмета (сколько понадобится, если добирать только им)
    const fill = list.length && miss ? list.slice().reverse().map(([id, v]) =>
      `<span class="fillc">${gimg("item", id, "ch") || icon("gem")}<span>${esc(growName(id))}</span><b>${fmtShort(Math.ceil(miss / v))}</b></span>`).join("") : "";
    let notes = "";
    if (kind === "hero" && r.notes.length) notes = `<p class="hint ih">${icon("info")}<span>Прорыв на ${r.notes.map(x => x + "-м").join(", ")} ${plural(r.notes.length, "уровне", "уровнях", "уровнях")}: вместо опыта тратятся Манускрипты.</span></p>`;
    if (kind === "charm" && r.notes.length) notes = `<p class="hint ih">${icon("info")}<span>${r.notes.length} ${plural(r.notes.length, "Пробуждение", "Пробуждения", "Пробуждений")}: ${r.notes.map(s => { const nx = G.charm.stars[G.charm.stars.indexOf(s) + 1]; return `на ${s[1]}-м ур. (потолок ${s[0]} → ${nx ? nx[0] : "макс."})`; }).join(", ")}. Уже сделанные Пробуждения Камней не требуют.</span></p>`;
    $("#gOut").innerHTML = a >= b ? `<h2>Итог</h2><p class="empty">Цель должна быть выше нынешнего уровня.</p>` : `
      <div class="ohead"><div><h2>${esc(GROW_KINDS[kind].n)}</h2><div class="olv"><span class="tag">${a} → ${b}</span><span class="mutedc">${b - a} ${plural(b - a, "уровень", "уровня", "уровней")}</span></div></div></div>
      <div class="stats">
        ${r.exp ? stat("Нужно опыта", fmtShort(r.exp), fmt(r.exp), "big", "star", "c-gold") : ""}
        ${list.length && r.exp ? stat("Хватает", haveExp >= r.exp ? "да" : `${Math.floor(haveExp / r.exp * 100)}%`, miss ? `не хватает ${fmtShort(miss)} опыта` : `в запасе ${fmtShort(haveExp)} опыта`, haveExp >= r.exp ? "ok" : "", "scales", haveExp >= r.exp ? "c-ok" : "c-accent") : ""}
        ${r.pow ? stat("Сила", "+" + fmtShort(r.pow), fmt(r.pow), "", "shield", "c-accent") : ""}
        ${growTiles(r.items)}
      </div>
      ${fill ? `<div class="plist"><h3>${icon("arrow")}Добрать ${fmtShort(miss)} опыта</h3><div class="fills">${fill}</div>
        <p class="hint">Любым из предметов — или сочетанием.</p></div>` : ""}
      ${notes}
      ${kind === "saint" ? `<p class="hint ih">${icon("info")}<span>Сила Святой засчитывается в событиях «Сила». Опыт — по таблице игры ${esc(DATA.meta.version)}.</span></p>` : ""}`;
  }
  function setLv(i, v) { const l = lvOf(st.kind); l[i] = v; if (i === 0 && l[1] < v) l[1] = v; st.lv[st.kind] = l; }

  $("#gKind").onchange = e => { st.kind = e.target.value; fillLevels(); draw(); };
  $("#gFrom").onchange = e => { setLv(0, +e.target.value); fillLevels(); draw(); };
  $("#gTo").onchange = e => { setLv(1, +e.target.value); draw(); };
  $("#gQuick").onclick = e => {
    const q = e.target.closest("[data-gq]");
    if (!q) return;
    const a = lvOf(st.kind)[0], m = max[st.kind];
    setLv(1, q.dataset.gq === "max" ? m : Math.min(m, a + +q.dataset.gq));
    fillLevels(); draw();
  };
  $("#gHave").oninput = e => {
    const id = e.target.dataset.gh;
    if (!id) return;
    if (e.target.value === "" || +e.target.value <= 0) delete st.have[id]; else st.have[id] = +e.target.value;
    draw();
  };
  fillLevels(); draw();
}
CALC_VIEWS.grow = growView;
