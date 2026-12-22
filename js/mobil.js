/* «Всеобщий Сбор»: какие задания брать, во что обойдётся каждое и хватит ли ваших запасов.
   Данные — data/extra.json → mob (таблица заданий игры, без платных наборов) и goal (верх личной шкалы и шкалы альянса по рангам).
   Осколки и фрагменты в заданиях записаны очками; сколько это штук, считаем по очкам недельных событий. Настройки — gaider.mobil. */
"use strict";

CALC_TABS.push(["mobil", "Всеобщий Сбор", "banner", "Какие задания брать, а какие пропускать", undefined, "Всеобщий Сбор"]);

const MOBIL_RANK = ["Новичок", "Воин", "Элита", "Герой", "Легенда"];
const MOBIL_HAVE = [["en", "Энергия", "Энергия"], ["ap", "Очки Действия", "Очки Действия"], ["sp", "Ускорители, часов", "Ускорение"], ["hero", "Соберёте фрагментов 5★", "Карта выбора Героя (5★)"], ["am", "Ковок Оберегов", "Испытание Оберегов"]];
const MOBIL = {
  // очков недельного события за штуку: осколки 3★ и фрагменты героев 5★ (data/score.json)
  pts(rule, re) { const r = (((DATA.score || {}).rules || {})[rule] || {}).rows || [], x = r.find(y => re.test(y[0])); return x ? x[1] : 0; },
  // вид задания: free — без запасов, have — если есть запас, skip — лучше пропустить
  info(type, p, n, st) {
    const a = DATA.armies.find(x => x.k === "Стрелки" && x.t === +st.tier) || DATA.armies[0];
    const need = (id, v, t) => { const h = +st.have[id] || 0; return { kind: "have", cost: t, ok: h ? h >= v : null, id, v }; };
    if (type === 162 || type === 164) {
      const k = type === 162 ? "food" : RES_KEYS[p - 1], ga = store("gather") || {}, h = n / (DATA.extra.speed[k] * (1 + ((ga.sp === "" || ga.sp === undefined ? GATHER.tech(k) : +ga.sp || 0) + (+ga.item || 0)) / 100));
      return { kind: "free", cost: `${fmtHuman(Math.round(h * 60) * 60)} сбора одним маршем`, go: "gather" };
    }
    if (type === 251) return { kind: "free", cost: `${n} нажатий «Помочь»` };
    if (type === 443) return { kind: "free", cost: `${n} боёв на Арене` };
    if (type === 486) return { kind: "free", cost: `${n} ответов` };
    if (type === 145) return need("en", n, `${n} Энергии`);
    if (type === 416) return need("ap", n, `${n} Очков Действия`);
    if (type === 203) return need("sp", n / 60, `${fmtHuman(n * 60)} ускорителей`);
    if (type === 527) return need("am", n, `${n} ковок`);
    if (type === 524) { const q = MOBIL.pts(7, /5★/); return q ? need("hero", Math.ceil(n / q), `≈ ${Math.ceil(n / q)} фрагментов 5★`) : { kind: "have", cost: "фрагменты героев" }; }
    if (type === 446 && p === 1) { const u = Math.ceil(n / a.pw); return { kind: "have", cost: `${fmt(u)} юнитов Т${a.t}`, more: `лечение ${fmtHuman(u * a.time * a.ht / 100)}, обучение ${fmtHuman(u * a.time)} без бонусов`, ok: null, go: "heal" }; }
    if (type === 446) return { kind: "have", cost: `${p === 2 ? "стройка" : "исследование"} на ${fmtShort(n)} Силы`, ok: null, go: p === 2 ? "build" : "tech" };
    if (type === 341) return { kind: "skip", cost: `${fmt(n)} Алмазов` };
    if (type === 444 && p <= 4) { const q = MOBIL.pts({ 1: 27, 2: 33, 3: 24, 4: 26 }[p], /3★/); return { kind: "skip", cost: q ? `≈ ${Math.ceil(n / q)} осколков 3★` : "осколки" }; }
    return { kind: "skip", cost: type === 444 ? "модификаторы" : fmt(n) };
  },
  pic(type, p) {
    const T = { 145: "Энергия", 416: "Очки Действия", 203: "Ускорение", 524: "Карта выбора Героя (5★)", 527: "Испытание Оберегов", 251: "Посольство", 443: "Арена", 341: "Алмазы", 486: "Академия" };
    if (type === 162 || type === 164) return resIcon(type === 162 ? "food" : RES_KEYS[p - 1], "sm");
    if (type === 446) return tImg(["", "Лагерь Стрелков", "Сумеречный Дворец", "Академия"][p]) || icon("star");
    if (type === 444) return tImg(["", "Осколок Снаряжения", "Осколок Самоцвета", "Осколок Кристалла", "Осколок Руны", "Осколок Самоцвета", "Осколок Кристалла", "Осколок Руны"][p]) || icon("gem");
    return tImg(T[type]) || icon({ 145: "bolt", 416: "bolt", 203: "clock", 524: "crown", 527: "shield", 251: "banner", 443: "swords", 341: "gem", 486: "book" }[type] || "star");
  },
};

CALC_VIEWS.mobil = body => {
  const E = DATA.extra;
  if (!E || !E.mob) { body.innerHTML = `<div class="card"><h2>Всеобщий Сбор</h2><p class="hint">Данные не загрузились — обновите страницу.</p></div>`; return; }
  const st = Object.assign({ rank: 5, n: 5, tier: 10, min: 200, have: {} }, store("mobil") || {});
  if (!st.have || typeof st.have !== "object") st.have = {};
  body.innerHTML = `<div id="mbRoot"><div class="grid2">
    <div class="card stack"><h2>${icon("banner")}Условия</h2>
      <label class="fl">Ранг альянса<select data-m="rank">${sqOpts(E.goal.map((g, i) => [i + 1, `${MOBIL_RANK[i] || i + 1}: шкала до ${g[0]} очков`]), +st.rank)}</select></label>
      <div class="se-2"><label class="fl">Сколько заданий сделаете<select data-m="n">${sqOpts([2, 3, 4, 5, 6, 7, 8, 10, 12].map(n => [n, n]), +st.n)}</select></label><label class="fl">Ваш тир войск<select data-m="tier">${sqOpts(DATA.armies.filter(a => a.k === "Стрелки" && a.t > 3).map(a => [a.t, "Т" + a.t]), +st.tier)}</select></label></div>
      <label class="fl">Показать задания<select data-m="min">${sqOpts([[0, "все"], [100, "от 100 очков"], [200, "от 200 очков"], [300, "от 300 очков"]], +st.min)}</select></label>
      <h2>${icon("gem")}Что накопили</h2>
      ${MOBIL_HAVE.map(([id, n, pic]) => `<label class="srow"><span class="sci">${tImg(pic) || icon("star")}</span><span class="scn">${n}</span><input type="number" inputmode="numeric" min="0" data-h="${id}" value="${+st.have[id] || ""}" placeholder="0"></label>`).join("")}
      ${bagNote()}
    </div>
    <div class="card stack" id="mbOut"></div></div><section class="card stack" id="mbAll"></section></div>`;
  const root = $("#mbRoot");
  fold($("#mbAll"), "Все задания", "какие брать, а какие пропускать");

  function list() {
    const out = [];
    for (const [type, p, name, rows] of E.mob) for (const [n, pts, hrs, w] of rows) {
      const i = MOBIL.info(type, p, n, st), top = w ? [1.2, 1.5, 2].filter((_, j) => w[j]).pop() : 1, often = w ? [1.2, 1.5, 2][w.indexOf(Math.max(...w))] : 1;
      out.push(Object.assign({ type, p, name, n, pts, hrs, top, often }, i));
    }
    return out;
  }
  const row = x => `<div class="wk-r mb-r"><span class="sci">${MOBIL.pic(x.type, x.p)}</span><b>${esc(x.name)}<small>${x.cost}${x.more ? `: ${x.more}` : ""} · срок ${x.hrs} ч</small></b><em>${x.pts}${x.top > 1 ? `<small>до ${fmt(Math.round(x.pts * x.top))}</small>` : ""}</em></div>`;

  function out() {
    store("mobil", st);
    const L = list(), goal = E.goal[+st.rank - 1] || E.goal[E.goal.length - 1], N = +st.n, per = Math.ceil(goal[0] / N / 10) * 10;
    // что закрывается без новых трат: свободные задания и те, на которые хватает запаса; по одному, крупнейшему, на вид
    const best = new Map();
    for (const x of L) if (x.kind === "free" || x.ok) { const k = x.type + ":" + x.p, o = best.get(k); if (!o || x.pts > o.pts) best.set(k, x); }
    const plan = [...best.values()].sort((a, b) => b.pts - a.pts || b.top - a.top).slice(0, N), sum = plan.reduce((a, x) => a + x.pts, 0);
    const near = L.filter(x => x.ok === false && x.pts >= 200).sort((a, b) => b.pts - a.pts).slice(0, 3);
    $("#mbOut").innerHTML = `<div class="ohead"><div class="otile">${tImg("Всеобщий Сбор") || icon("banner")}</div><div><h2>${goal[0]} очков за ${N} ${plural(N, "задание", "задания", "заданий")}</h2><div class="olv"><span class="mutedc">вся личная шкала</span></div></div></div>
      <div class="stats">${stat("Берите в среднем от", `${fmt(per)}`, "очков за задание", "big", "star", "c-gold")}${stat("Хватит запасов на", fmt(sum), sum >= goal[0] ? "шкала закрыта" : `${Math.round(sum / goal[0] * 100)}% шкалы`, "", "check", sum >= goal[0] ? "c-ok" : "c-accent")}</div>
      <div class="tw-c"><h3>Ищите на доске</h3>${plan.map(row).join("")}</div>
      ${near.length ? `<div class="tw-c"><h3>Не хватает запаса</h3>${near.map(x => `<div class="wk-r"><span class="sci">${MOBIL.pic(x.type, x.p)}</span><b>${esc(x.name)}<small>нужно ${x.cost}</small></b><em>${x.pts}</em></div>`).join("")}</div>` : ""}
      <p class="sq-tip">${icon("bulb")}<span>Задания на доске случайные. Видите надбавку — берите её первой: ×2 к 300 очкам — это 600.</span></p>
      <p class="hint">Награды за очки забирайте вручную до конца события. Из альянса не выходите.</p>
      <div class="row"><button type="button" class="btn ghost s" data-mgo="guide">Гайд по событию</button></div>`;
    const G = [["free", "Без запасов", "берите в первую очередь"], ["have", "Если есть запас", "совмещайте с недельным событием"], ["skip", "Лучше пропустить", "осколки и Алмазы нужнее в другом месте"]];
    $("#mbAll").innerHTML = `<h2>${icon("scales")}Все задания${+st.min ? ` от ${+st.min} очков` : ""}</h2><div class="mb-g">${G.map(([k, n, s]) => { const R = L.filter(x => x.kind === k && x.pts >= +st.min).sort((a, b) => b.pts - a.pts || b.top - a.top); return `<div class="tw-c"><h3>${n}<small>${s}</small></h3>${R.map(row).join("") || `<p class="hint">Нет таких заданий.</p>`}</div>`; }).join("")}</div>
      <p class="hint">Задания и очки — из таблиц игры. «До» — очки с наибольшей надбавкой; точных шансов в таблицах нет, но у самых крупных заданий ×2 стоит чаще, чем ×1,2 и ×1,5. Число осколков и фрагментов — оценка по очкам недельных событий.</p>`;
  }
  root.oninput = e => { const t = e.target; if (!t.dataset.h) return; st.have[t.dataset.h] = Math.max(0, +t.value || 0); clearTimeout(root._t); root._t = setTimeout(out, 150); };
  root.onchange = e => { const t = e.target; if (t.dataset.m) { st[t.dataset.m] = +t.value; out(); } };
  root.onclick = e => { if (e.target.closest("[data-mgo]")) gotoGuide("Всеобщий сбор"); };
  out();
};
