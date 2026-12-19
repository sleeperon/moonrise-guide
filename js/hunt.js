/* «Монстры и лесенка»: какую квиллу или Падшего потянет отряд со страницы «Отряд» и как разложить марш по тирам.
   Состав и рекомендуемая сила монстров — из таблиц (data/squad.json → mon). Расчёта боя в данных игры нет, поэтому
   «потянет» — оценка: монстр считается отрядом с бонусами, во сколько раз его рекомендуемая сила больше силы войск.
   Игрок может указать, кого уже берёт один, — оценка подстроится (cal). Раскладки по тирам — опыт игроков, не таблицы.
   Настройки — gaider.hunt. */
"use strict";

CALC_TABS.push(["hunt", "Монстры и лесенка", "moon", "Кого потянет отряд, тиры в марше", undefined, "Квилла"]);

const HUNT_WIN = 1.12;            // с такого перевеса сил считаем, что отряд справится
const HUNT_KIND = { quill: "Квиллы, рейд", fallen: "Падшие, марш", fire: "Осада Адского Пламени" };
const HUNT_LADDER = { t1: "С Т1: по 1 000 больше", t4: "С Т4: по 1 000 больше", one: "Т1–Т3 по одному", x2: "Каждый тир вдвое больше" };

const HUNT = {
  mon(kind) { return DATA.squad.mon[kind]; },
  // монстр как отряд для SQ.force: у всех юнитов одинаковые бонусы q = рек. сила / сила войск
  foe(m) {
    if (m.R) return m.R;
    const units = m[4].map(([t, tier, n]) => ({ t, tier, n, u: SQ.army(t, tier) })).filter(x => x.u);
    const q = Math.max(1, m[2] / units.reduce((s, x) => s + x.n * x.u.pw, 0)), b = (q - 1) * 100;
    return (m.R = { q, rows: units.map(x => Object.assign(x, { p: { a: b, d: b, h: b, m: 0, r: 0, x: 0, y: 0 } })) });
  },
  // во сколько раз отряд сильнее монстра; в рейде работает ещё «Атака в рейде»
  ratio(Rq, m, rally) {
    const A = { rows: Rq.rows.map(r => Object.assign({}, r, { p: Object.assign({}, r.p, { va: r.p.va + (rally ? Rq.T.ea0 || 0 : 0) }) })) }, F = this.foe(m);
    return SQ.force(A, F.rows, "v").f / (SQ.force(F, A.rows).f || 1);
  },
  // по одному уровню, который игрок берёт сам: поправка ставит порог между этим уровнем и следующим
  calib(Rq, kind, lv) {
    const L = this.mon(kind), i = L.findIndex(m => m[0] === +lv);
    if (i < 0) return 1;
    const k = this.ratio(Rq, L[i], kind === "quill"), n = L[i + 1] ? this.ratio(Rq, L[i + 1], kind === "quill") : k / 1.3;
    return HUNT_WIN / Math.sqrt(k * n);
  },
  /* раскладка марша по тирам: [[тир, юнитов], …], старший — последним; small — ступени пришлось уменьшить */
  ladder(size, top, how) {
    const low = [];
    for (let t = how === "t4" ? 4 : 1; t < top; t++) low.push([t, how === "one" && t < 4 ? 1 : how === "x2" ? 2 ** (t - 1) : t * 1000]);
    if (how === "x2") { const unit = size / (2 ** top - 1); low.forEach(x => { x[1] = Math.floor(unit * x[1]); }); }
    let sum = low.reduce((s, x) => s + x[1], 0);
    const small = how !== "x2" && sum > size / 2;
    if (small) { const f = size / 2 / sum; low.forEach(x => { x[1] = Math.max(1, x[1] < 10 ? x[1] : Math.floor(x[1] * f / 10) * 10); }); sum = low.reduce((s, x) => s + x[1], 0); }
    return { rows: [...low.filter(x => x[1] > 0), [top, Math.max(0, size - sum)]], small };
  },
};

function huntView(body) {
  if (!DATA.squad || !DATA.squad.mon) { body.innerHTML = `<p class="hint">Нет данных о монстрах — обновите страницу.</p>`; return; }
  const st = Object.assign({ kind: "quill", who: "", lv: {}, known: {}, cal: 1, part: 50, how: "t1", size: "", top: "" }, store("hunt") || {});
  const ho = CALC.handoff && CALC.handoff.hunt;
  if (ho) { if (HUNT_KIND[ho.kind]) st.kind = ho.kind; if (ho.who !== undefined) st.who = ho.who; if (ho.kind === "fire") { st.size = ""; st.top = ""; } }
  const saved = SQP.list(), cur = store("squad");
  const state = () => {
    const m = /^([ps])(\d+)$/.exec(st.who);
    if (m && m[1] === "s" && saved[m[2]]) return SQ.norm(saved[m[2]].S);
    if (m && m[1] === "p" && SQ_LV[m[2]]) return SQ.preset(+m[2], cur && [1, 2, 3].includes(cur.t) ? cur.t : 3);
    return SQ.norm(cur || SQP.first());
  };
  const who = [["", cur ? `мой: ${cur.n}` : "ещё не собран — «Старт»"], ...saved.map((x, i) => [`s${i}`, x.n]), ...[1, 2, 3, 4].map(l => [`p${l}`, `готовый: ${SQ_LV[l].toLowerCase()}`])];

  body.innerHTML = `<div id="huRoot"><div class="grid2 hunt">
    <div class="card stack">
      <h2>${icon("moon")}Кого бьём</h2>
      <label class="fl">Цель<select data-h="kind">${sqOpts(Object.entries(HUNT_KIND), st.kind)}</select></label>
      <label class="fl">Отряд<select data-h="who">${sqOpts(who, st.who)}</select></label>
      <div id="huSq"></div><div id="huIn" class="stack"></div>
    </div>
    <div class="card stack" id="huOut"></div></div>
    <section class="card" id="huMore"></section></div>`;
  const root = $("#huRoot");

  const army = (t, tier) => gimg("army", (SQ.army(t, tier) || {}).id) || sqTroopImg(t);
  const copyBtn = `<button type="button" class="btn ghost s" data-hc>${icon("down")}Скопировать состав</button>`;
  let copy = "";

  /* ---------- квиллы и Падшие ---------- */
  function hunt(S, R) {
    const kind = st.kind, rally = kind === "quill", L = HUNT.mon(kind), K = L.map(m => HUNT.ratio(R, m, rally) * st.cal);
    let lim = -1;
    K.forEach((k, i) => { if (k >= HUNT_WIN) lim = i; });
    let at = L.findIndex(m => m[0] === +st.lv[kind]);
    if (at < 0) at = Math.max(0, lim);
    const m = L[at], k = K[at], F = HUNT.foe(m), need = Math.max(1, Math.ceil(HUNT_WIN / k - 1e-9));
    const word = x => (x >= 2 ? ["ok", "легко"] : x >= HUNT_WIN ? ["ok", "по силам"] : x >= .9 ? ["mid", "на грани"] : rally && HUNT_WIN / x <= 12 ? ["bad", `нужно ${Math.ceil(HUNT_WIN / x)} таких ${plural(Math.ceil(HUNT_WIN / x), "марш", "марша", "маршей")}`] : ["bad", "пока рано"]);
    $("#huIn").innerHTML = `<label class="fl">Уровень<select data-h="lv">${sqOpts(L.map(x => [x[0], `${x[0]} ур. · ${x[1]}`]), m[0])}</select></label>
      <label class="fl">Кого точно берёте один<select data-h="known">${sqOpts([["", "не указано"], ...L.map(x => [x[0], `${x[0]} ур.`])], st.known.kind === kind ? st.known.lv : "")}</select>
        <small class="mutedc">Укажите самый высокий уровень — оценка подстроится под вас</small></label>`;
    const [cls, w] = word(k), room = need * R.total > R.rally + R.total;
    $("#huOut").innerHTML = `<div class="ohead"><div><h2>${esc(m[1])}</h2><div class="olv"><span class="tag">${m[0]} ур.</span><span class="mutedc">${m[3]} энергии</span></div></div></div>
      <div class="sq-duel ${cls}"><div class="sq-dh"><span>${sqTroopImg(R.rows[0].t)}Вы</span><b>${w}</b><span>${rally ? "Квилла" : "Падший"}${tImg(rally ? "Квилла" : "Охота на Падших") || icon("moon")}</span></div>
        <div class="sq-db"><i style="width:${Math.max(4, Math.min(96, k * k / (1 + k * k) * 100)).toFixed(0)}%"></i></div>
        <p>${k >= 1 ? `Ваш марш сильнее в ${sqTimes(k)}.` : `Монстр сильнее в ${sqTimes(1 / k)}.`}${rally && need > 1 && need <= 12 ? (room ? ` Столько войск в ваш рейд не войдёт: он вмещает ${fmtShort(R.rally + R.total)}.` : " Позовите соклановцев в рейд.") : ""}</p></div>
      <div class="sq-form four hu-army">${m[4].map(([t, tier, n]) => `<div class="hu-u">${army(t, tier)}<b>${fmtShort(n)}</b><small>Т${tier}</small></div>`).join("")}</div>
      <div class="stats">${stat(rally ? "Один потянете" : "Потянете", lim < 0 ? "никого" : `${L[lim][0]} ур.`, lim < 0 ? "усильте отряд" : esc(L[lim][1]), "big", tImg(rally ? "Квилла" : "Охота на Падших") || "moon", "c-gold")}
        ${stat("Рекомендуемая сила", fmtShort(m[2]), "из таблицы игры", "", "bolt", "c-accent")}</div>
      ${st.cal !== 1 ? `<p class="hint">Оценка подстроена под ваш опыт: сила отряда × ${trim(st.cal)}.</p>` : ""}`;
    const a = Math.max(0, Math.min(L.length - 9, (lim < 0 ? 0 : lim) - 4)), rows = L.slice(a, a + 9).map((x, i) => [x, K[a + i], a + i]);
    const table = `<h2>${icon("star")}Вокруг вашего предела</h2><div class="tbl-wrap"><table class="hu-t"><thead><tr><th>Ур.</th><th class="l">Монстр</th><th>Войск</th><th>Энергия</th><th class="l">Ваш отряд</th></tr></thead>
      <tbody>${rows.map(([x, y, i]) => `<tr data-hl="${x[0]}" class="${i === at ? "sel" : ""}"><td>${x[0]}</td><td class="l">${esc(x[1])}</td><td>${fmtShort(x[4].reduce((s, u) => s + u[2], 0))} Т${Math.max(...x[4].map(u => u[1]))}</td><td>${x[3]}</td><td class="l hu-${word(y)[0]}">${word(y)[1]}</td></tr>`).join("")}</tbody></table></div>`;
    const how = `<p class="hint">Расчёта боя в данных игры нет: это оценка по составу монстра и его рекомендуемой силе. ${rally ? "Надёжнее всего — указать, какую квиллу вы уже берёте один." : "Указали одного Падшего — уточнится и прогноз по квиллам."}</p>`;
    $("#huMore").innerHTML = rally ? `${two(S, R)}${table}${how}` : table + how;
  }

  // два старших тира на квиллу
  function two(S, R) {
    const low = S.tier - 1, p = Math.max(25, Math.min(80, +st.part || 50)), n = Math.round(R.total * p / 100);
    if (!SQ.army(S.t, low)) return "";
    copy = `Т${S.tier} — ${fmt(n)}, Т${low} — ${fmt(R.total - n)}`;
    return `<h2>${icon("helmet")}Состав марша на квиллу</h2>
      <div class="hu-two"><label class="fl">Старшего тира<select data-h="part">${sqOpts(sqRange(30, 75, v => v + "%"), p)}</select></label>
        <div class="hu-u">${army(S.t, S.tier)}<b>${fmt(n)}</b><small>Т${S.tier}</small></div><div class="hu-u">${army(S.t, low)}<b>${fmt(R.total - n)}</b><small>Т${low}</small></div>${copyBtn}</div>
      <p class="sq-tip">${icon("bulb")}<span>Два соседних старших тира бьют квиллу сильнее одного. У клана лучше выходило <b>45–50%</b> старшего, у блогера — 60%; младшего меньше четверти — уже хуже одного тира.</span></p>
      <p class="hint">Свой процент ищите пробами: сдвигайте по 1% и делайте около 10 рейдов на каждый вариант с одним и тем же Духом. С 38-й квиллы Т8 и ниже не помогают.</p>`;
  }

  /* ---------- лесенка на Адское Пламя ---------- */
  function fire(S, R) {
    const tiers = SQ.tiers(S.t), top = tiers.includes(+st.top) ? +st.top : S.tier, size = Math.max(0, Math.round(+st.size)) || R.total;
    const { rows, small } = HUNT.ladder(size, top, st.how), cost = {};
    let time = 0;
    rows.slice(0, -1).forEach(([t, n]) => { const u = SQ.army(S.t, t); if (u) { addCost(cost, u.c, n); time += u.time * n; } });
    copy = rows.map(([t, n]) => `Т${t} — ${fmt(n)}`).join(", ");
    $("#huIn").innerHTML = `<div class="row"><label class="f">Юнитов в марше<input type="number" inputmode="numeric" min="100" data-h="size" value="${esc(st.size)}" placeholder="${R.total}"></label>
        <label class="f">Старший тир<select data-h="top">${sqOpts(tiers.filter(t => t > 2).map(t => [t, "Т" + t]), top)}</select></label></div>
      <label class="fl">Раскладка<select data-h="how">${sqOpts(Object.entries(HUNT_LADDER), st.how)}</select></label>`;
    const max = Math.max(...rows.map(r => r[1]), 1);
    $("#huOut").innerHTML = `<div class="ohead"><div><h2>Лесенка</h2><div class="olv"><span class="tag">${fmt(size)}</span><span class="mutedc">${SQ_T[S.t].toLowerCase()}, ${rows.length} ${plural(rows.length, "тир", "тира", "тиров")}</span></div></div>${copyBtn}</div>
      <div class="hu-l">${rows.slice().reverse().map(([t, n]) => `<div class="hu-r">${army(S.t, t)}<b>Т${t}</b><span class="sq-sb"><i style="width:${Math.max(1.5, n / max * 100).toFixed(1)}%"></i></span><em>${fmt(n)}</em></div>`).join("")}</div>
      ${small ? `<p class="hint">Марш маленький: младшие тиры уменьшены, чтобы половина места осталась старшему.</p>` : ""}`;
    $("#huMore").innerHTML = `<p class="sq-tip">${icon("bulb")}<span>По оценке игроков клана, лесенка бьёт Пламя <b>примерно на треть сильнее</b> марша из одного тира. Проверяли ступени до Т8–Т9, выше — то же правило. Сравните два своих удара.</span></p>
      <p class="sq-tip">${icon("warn")}<span>Только для Пламени: на квиллах, крепостях и Обсидиане лесенка слабее обычного марша.</span></p>
      <h2>${icon("helmet")}Обучить младшие тиры</h2>${costChips(cost)}<p class="hint">Без бонусов — ${fmtHuman(time)}. Лишних не держите: награды за рейтинг Пламени небольшие.</p>
      ${[2, 3].includes(S.t) ? "" : `<p class="hint">На Пламени важна только Атака: у наездников и стрелков она выше, чем у ${S.t === 1 ? "пехоты" : "транспорта"}.</p>`}`;
  }

  function draw() {
    store("hunt", st);
    const S = state(), R = SQ.calc(S), p = R.rows[0].p;
    $("#huSq").innerHTML = `<div class="sq-cells"><div class="sq-c own">${sqTroopImg(S.t)}<span><b>${SQ_T[S.t]} Т${S.tier} · ${fmt(R.total)}</b><small>Атака ${sqPct(p.a)}, Защита ${sqPct(p.d)}, ОЗ ${sqPct(p.h)}</small></span>
      <div class="sq-ctl"><button type="button" class="btn ghost s" data-hgo>${cur ? "Изменить" : "Собрать"}</button></div></div></div>`;
    if (st.kind === "fire") fire(S, R); else hunt(S, R);
  }
  root.onchange = e => {
    const k = e.target.dataset.h, v = e.target.value;
    if (!k) return;
    if (k === "lv") st.lv[st.kind] = +v;
    else if (k === "known") { st.known = v ? { kind: st.kind, lv: +v } : {}; st.cal = v ? HUNT.calib(SQ.calc(state()), st.kind, v) : 1; delete st.lv[st.kind]; }
    else st[k] = v;
    draw();
  };
  root.onclick = e => {
    const row = e.target.closest("[data-hl]");
    if (row) { st.lv[st.kind] = +row.dataset.hl; draw(); }
    else if (e.target.closest("[data-hgo]")) searchGoPage("squad");
    else if (e.target.closest("[data-hc]")) navigator.clipboard.writeText(copy).then(() => SHARE.toast("Состав скопирован"), () => prompt("Скопируйте состав:", copy));
  };
  draw();
}
CALC_VIEWS.hunt = huntView;
