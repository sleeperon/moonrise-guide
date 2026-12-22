/* «Мой запас»: всё, что лежит в рюкзаке, вписывается один раз — остальные расчёты берут числа отсюда.
   Хранится в gaider.bag → q: {ключ: количество}. Ключи: m:<вид> — минуты ускорителей, s:<вид>:<сек> — штуки по номиналам,
   i<id> — предметы, f:<звёзды> — фрагменты героев, r:<ресурс>, c:<код> — валюта без предмета, ap, energy, gift (Дары Войны), l:<подпись> — прочее.
   Расчёты по-прежнему держат свои настройки в gaider.<ключ>: store() из core.js при чтении подставляет в них запас (pull),
   при записи переносит правку сюда (push). Новый расчёт с полем «есть в запасе» — добавьте переходник в BAG.A. */
"use strict";

CALC_TABS.push(["bag", "Мой запас", "gem", "Впишите один раз — все расчёты возьмут числа отсюда", undefined, "Алмазный Ящик"]);

const BAG_SPEED = { universal: "Общие", build: "Стройка", research: "Исследования", train: "Обучение", heal: "Лечение" };
const BAG_RES = ["food", "wood", "steel", "fuel", "ess"];
const bagPos = v => (+v > 0 && isFinite(+v) ? +v : 0);

const BAG = {
  q: null,

  // подпись строки «Очков событий» → ключ запаса; null — это не запас, а план или итог боя
  label(row) {
    const n = row[0], t = row[3], d = (n.match(/\d+/) || [])[0];
    if (t === "item:517003") return "r:ess";
    if (/^item:/.test(t)) return "i" + t.slice(5);
    if (/^min:/.test(t)) return "m:" + ({ tech: "research" }[t.slice(4)] || t.slice(4));
    if (t === "ap" || t === "energy") return t;
    if (t === "hero") return "f:" + d;
    if ((t === "relic" && +d < 9) || t === "legacy" || (t === "res:jasper" && /класса/.test(n))) return "l:" + n;
    return null;
  },
  labels() {
    if (!this._l) { this._l = {}; for (const r of Object.values(DATA.score.rules)) for (const row of r.rows) { const k = this.label(row); if (k) this._l[row[0]] = k; } }
    return this._l;
  },
  cur(s) { return s.cur ? (s.cur.i ? "i" + s.cur.i : "c:" + s.cur.r) : null; },

  // переходники: [поле расчёта (путь), ключ запаса, множитель запас → поле]
  A: {
    score: () => Object.entries(BAG.labels()).map(([n, k]) => [["inp", n], k]),
    week: () => [[["any"], "m:universal"]],
    speed: () => Object.entries(DATA.meta.speedups).flatMap(([k, L]) => L.map(d => [["inv", `${k}:${d}`], `s:${k}:${d}`])),
    stock: () => [...stockIds().map(id => [[String(id)], "i" + id]), [["g"], "gift"], [["tu"], "m:universal", 1 / 60], [["tr"], "m:research", 1 / 60]],
    grow: () => [...DATA.grow.charm.shav, ...DATA.grow.saint.items].map(([id]) => [["have", String(id)], "i" + id]),
    talent: () => [[["have", "0"], "i622000"], ...[1, 2, 3, 4, 5].map(c => [["have", "e" + c], "i" + (622000 + c)])],
    refine: () => [[["have"], "i512001"]],
    mobil: () => [[["have", "en"], "energy"], [["have", "ap"], "ap"], [["have", "hero"], "f:5"]],
    res: () => BAG_RES.map(k => [["have", k], "r:" + k]),
    shop: () => DATA.shops.shops.filter(s => BAG.cur(s)).map(s => [["n", s.id], BAG.cur(s)]),
  },
  map(key) {
    const c = (this._m = this._m || {});
    if (!c[key]) { try { c[key] = this.A[key](); } catch (e) { return null; } }   // данные ещё не загружены
    return c[key];
  },

  all() {
    if (this.q) return this.q;
    const v = JSON.parse(localStorage.getItem("gaider.bag"));
    if (v && v.q) return (this.q = v.q);
    if (!DATA.score || !DATA.meta) return null;
    // первый раз: собираем то, что игрок уже вписал в расчётах
    const q = {};
    for (const key in this.A) {
      const old = JSON.parse(localStorage.getItem("gaider." + key)), M = old && this.map(key);
      if (M) for (const [p, k, x] of M) { const n = this.num(this.at(old, p), key); if (n && !q[k]) q[k] = n / (x || 1); }
      if (key === "stock" && old && +old.t > 0 && !q["m:research"]) q["m:research"] = Math.round(+old.t * 1440);
    }
    for (const kind in BAG_SPEED) if (!q["m:" + kind]) { const m = this.pieces(kind, q); if (m) q["m:" + kind] = m; }
    this.q = q;
    if (Object.keys(q).length) this.save();
    return q;
  },
  save() { if (!DEMO.on) localStorage.setItem("gaider.bag", JSON.stringify({ v: 1, q: this.q })); },
  at(o, p) { for (const k of p) { if (!o || typeof o !== "object") return undefined; o = o[k]; } return o; },
  // 2500000 → «2,5м», чтобы не считать нули
  txt(n) { const [d, s] = n >= 1e9 ? [1e9, "млрд"] : n >= 1e6 ? [1e6, "м"] : n >= 1e4 ? [1e3, "к"] : [1, ""], x = String(Math.round(n / d * 1000) / 1000).replace(".", ",") + s; return parseAmount(x) === n ? x : String(n); },
  num(v, key) { return bagPos(key === "res" ? parseAmount(String(v ?? "")) : v); },
  // минут в ускорителях, вписанных по номиналам
  pieces(kind, q) { return Math.round(((DATA.meta.speedups || {})[kind] || []).reduce((s, d) => s + d * ((q || this.all())[`s:${kind}:${d}`] || 0), 0) / 60); },

  // чтение настроек расчёта: запас подставляем поверх сохранённого
  pull(key, v) {
    if (!this.A[key]) return v;
    const q = this.all(), M = q && this.map(key);
    if (!M) return v;
    if (!v) { if (!M.some(([, k]) => q[k])) return v; v = {}; }
    for (const [p, k, x] of M) {
      const n = q[k] ? Math.round(q[k] * (x || 1) * 10) / 10 : 0;
      let o = v;
      if (!n && !this.at(v, p)) continue;
      p.slice(0, -1).forEach(s => { o = o[s] = o[s] && typeof o[s] === "object" ? o[s] : {}; });
      const f = p[p.length - 1];
      if (!n) delete o[f];
      else if (key !== "res") o[f] = n;
      else if (this.num(o[f], key) !== q[k]) o[f] = this.txt(q[k]);   // «1,5м» игрока оставляем как написал
    }
    if (key === "mobil") { const h = Object.keys(BAG_SPEED).reduce((s, t) => s + (q["m:" + t] || 0), 0); if (h && v.have && !v.have.sp) v.have.sp = Math.round(h / 60); }
    return v;
  },
  // запись настроек расчёта: правка полей запаса уходит в общий запас
  push(key, v) {
    if (!this.A[key]) return;
    const q = this.all(), M = q && this.map(key);
    if (!M || !v) return;
    const kinds = {};
    let ch = false;
    for (const [p, k, x] of M) {
      const n = this.num(this.at(v, p), key), was = q[k] ? Math.round(q[k] * (x || 1) * 10) / 10 : 0;
      if (n === was || (key === "res" && n === q[k])) continue;
      ch = true;
      const t = /^s:/.test(k) && k.split(":")[1];
      if (t && !(t in kinds)) kinds[t] = this.pieces(t);
      if (n) q[k] = x ? Math.round(n / x) : n; else delete q[k];
    }
    for (const t in kinds) this.follow(t, kinds[t]);
    if (ch) this.save();
  },
  // часы идут за номиналами, пока игрок не вписал часы сам; before — минут по номиналам до правки
  follow(kind, before) { const m = this.q["m:" + kind]; if (!m || m === before) this.total(kind); },
  total(kind) { const m = this.pieces(kind); if (m) this.q["m:" + kind] = m; else delete this.q["m:" + kind]; },
  set(k, n) {
    const q = this.all(), t = /^s:/.test(k) && k.split(":")[1], before = t && this.pieces(t);
    if (n > 0) q[k] = n; else delete q[k];
    if (t) this.follow(t, before);
    this.save();
  },
  count() { const q = this.all() || {}; return Object.keys(q).filter(k => q[k] && !/^s:/.test(k)).length; },
  // пора стереть всё: общий запас, спрашиваем
  clear() {
    if (!DEMO.on && this.count() && !confirm("Очистить запас? Он общий: числа пропадут во всех расчётах.")) return false;
    this.q = {}; this.save();
    return true;
  },
};

// строка под полями запаса в расчётах
function bagNote() { return `<p class="hint bag-n">Запас общий для всех расчётов. <a href="#calc-bag">Открыть «Мой запас»</a></p>`; }

// разделы страницы: [ключ запаса, картинка, название, пометка на картинке]
function bagSections() {
  const D = SQ.D(), it = (id, mark) => ["i" + id, gimg("item", id) || icon("gem"), stockName(id), mark], lab = re => Object.entries(BAG.labels()).filter(([n, k]) => k[0] === "l" && re.test(n)).map(([n, k]) => [k, n]);
  const star = ["", "1★", "2★", "3★", "4★", "5★"], ups = kind => [312400, 312600, 312700].map((b, i) => it(b + STOCK_UP[kind], ["", "ред.", "точ."][i]));
  const cur = new Map(DATA.shops.shops.filter(s => BAG.cur(s) && s.cur.i).map(s => [BAG.cur(s), it(s.cur.i)]));
  const F = { 2: "Карта выбора Героя (3★)", 3: "Карта выбора Героя (3★)", 4: "Карта выбора Героя (4★)", 5: "Карта выбора Героя (5★)" };
  return [
    { id: "speed", n: "Ускорители", sub: "часов", img: tImg("Ускорение"), speed: 1, L: Object.entries(BAG_SPEED).map(([k, n]) => ["m:" + k, gimg("sp", `${k}:3600`) || tImg("Ускорение"), n]) },
    { id: "act", n: "Энергия и Очки Действия", img: tImg("Энергия"), L: [["energy", tImg("Энергия"), "Энергия"], ["ap", tImg("Очки Действия"), "Очки Действия"]] },
    { id: "res", n: "Ресурсы", sub: "можно «1,5м»", img: resIcon("food"), L: BAG_RES.map(k => ["r:" + k, resIcon(k), resName(k)]) },
    { id: "hero", n: "Фрагменты героев", img: tImg("Карта выбора Героя (5★)"), L: [2, 3, 4, 5].map(s => ["f:" + s, tImg(F[s]), `Фрагменты героев ${s}★`, s + "★"]) },
    ...Object.keys(STOCK_KIND).map(k => ({ id: "k" + k, n: STOCK_KIND[k], img: sqCellImg({ 1: "gear", 4: "gem1", 5: "ultra", 10: "cry1", 14: "rune1" }[k], 0, 7),
      L: [...D.shard[k].map(([id], i) => it(id, D.shard[k].length > 1 ? star[i + 1] : "")), ...ups(k)] })),
    { id: "mod", n: "Модификаторы", img: gimg("item", 321001), L: [321001, 322001, 323001].map(id => it(id)) },
    { id: "ore", n: "Мастерство и Престиж", img: gimg("item", STOCK_ORE), L: [it(STOCK_ORE), it(STOCK_SIGN)] },
    { id: "charm", n: "Обереги", img: gimg("item", STOCK_WH[0]), L: [...STOCK_WH.map((id, i) => it(id, i ? "ред." : "")), ...D.shard.charm.map(([id], i) => it(id, star[i + 1]))] },
    { id: "abil", n: "Очки Способностей", img: tImg("Очки Способностей"), L: [0, 1, 2, 3, 4, 5].map(c => it(STOCK_PTS + c, c ? "элит." : "")) },
    { id: "saint", n: "Церковь и Святая", img: tImg("Церковь и Святая"), L: [["gift", tImg("Дары Войны"), "Дары Войны"], ...DATA.grow.saint.items.map(([id]) => it(id)), ...lab(/^Фрагмент Реликвии/).map(([k, n]) => [k, tImg("Кровавая Жертва и реликвии"), n.replace(", шт.", ""), (n.match(/\d/) || [""])[0] + " кл."]), it(521903)] },
    { id: "jade", n: "Яшма", img: tImg("Яшма"), L: lab(/^Яшма/).map(([k, n]) => [k, tImg("Яшма"), n.replace(", шт.", ""), n.replace(/^Яшма (\d)-класса (\d) ур.*/, "$1 кл. $2")]) },
    { id: "leg", n: "Наследие", img: tImg("Сундук Наследий Масок"), L: lab(/^Наследие/).map(([k, n]) => [k, tImg("Сундук Наследий Масок"), n.replace(", шт.", ""), (n.match(/\d★/) || [""])[0]]) },
    { id: "coin", n: "Монеты магазинов", img: tImg("Медаль Испытаний"), L: [...cur.values()] },
  ].filter(s => s.L.length);
}

// куда пригодится запас: расчёт → сколько его полей заполнено
const BAG_USE = [["week", "в какой день что тратить"], ["stock", "что усилить первым"], ["score", "сколько очков дадут события"], ["speed", "какие ускорители потратить"], ["res", "хватит ли на стройку"], ["mobil", "какие задания брать"], ["shop", "что купить за монеты"], ["grow", "Обереги и Святая"], ["talent", "способности героев"], ["refine", "Мастерство"]];

CALC_VIEWS.bag = body => {
  if (!DATA.squad || !DATA.score || !DATA.grow || !DATA.shops || !BAG.all()) { body.innerHTML = `<div class="card"><p class="hint">Данные не загрузились — обновите страницу.</p></div>`; return; }
  const S = bagSections(), open = store("bagOpen") || { speed: 1, act: 1 };
  const val = k => { const n = BAG.all()[k]; return !n ? "" : k[0] === "m" ? String(Math.round(n / 6) / 10) : k[0] === "r" ? BAG.txt(n) : String(n); };
  const cell = ([k, img, n, mark], cap) => `<label class="st-i${cap ? " cap" : ""}" title="${esc(n)}"><span class="st-im">${img || icon("gem")}${mark ? `<i>${esc(mark)}</i>` : ""}</span>${cap ? `<small>${esc(n).replace("Исследования", "Исследо&shy;вания")}</small>` : ""}<input type="${k[0] === "r" ? "text" : "number"}" inputmode="decimal" min="0" data-bk="${esc(k)}" value="${esc(val(k))}" placeholder="0" aria-label="${esc(n)}"></label>`;
  const filled = s => s.L.filter(x => BAG.all()[x[0]]).length;
  // названия нужны там, где по картинке не понять
  const CAP = new Set(["speed", "act", "res", "mod", "ore", "coin"]);
  const piece = kind => `<h4>${BAG_SPEED[kind]}</h4><div class="st-g">${DATA.meta.speedups[kind].map(d => cell([`s:${kind}:${d}`, gimg("sp", `${kind}:${d}`), `${BAG_SPEED[kind]}, ${fmtSpeedup(d)}`, fmtSpeedup(d)])).join("")}</div>`;
  const diff = () => Object.keys(BAG_SPEED).filter(k => { const p = BAG.pieces(k); return p && p !== (BAG.all()["m:" + k] || 0); });

  body.innerHTML = `<div id="bgRoot"><div class="grid2 bg-2"><div class="card stack"><h2>Что в рюкзаке</h2>
      <p class="hint">Заполняйте только то, что накопили. Остальное можно не трогать.</p>
      <div class="st-s">${S.map(s => `<details class="st-d" ${open[s.id] || filled(s) ? "open" : ""} data-bs="${s.id}"><summary><span class="st-si">${s.img || icon("gem")}</span><b>${esc(s.n)}</b>${s.sub ? `<small>${esc(s.sub)}</small>` : ""}<em>${filled(s) || ""}</em></summary>
        <div class="st-g${CAP.has(s.id) ? " capg" : ""}">${s.L.map(x => cell(x, CAP.has(s.id))).join("")}</div>
        ${s.speed ? `<p class="hint" id="bgDiff" hidden></p><details class="bg-p" ${open.piece ? "open" : ""} data-bs="piece"><summary>Вписать по номиналам</summary><p class="hint">Нужно для расчёта «Ускорители». Часы выше посчитаются сами.</p>${Object.keys(BAG_SPEED).map(piece).join("")}</details>` : ""}</details>`).join("")}</div>
      <div class="row"><button type="button" class="btn ghost s" data-bclear>${icon("back")}Очистить всё</button></div>
      <p class="hint">Запас хранится только в этом браузере.</p></div>
    <div class="card stack" id="bgUse"></div></div></div>`;
  const root = $("#bgRoot");

  function use() {
    const q = BAG.all(), L = BAG_USE.map(([id, t]) => { const s = new Set((BAG.map(id) || []).map(x => x[1]).filter(k => q[k])); if (id === "week") Object.values(BAG.labels()).forEach(k => q[k] && s.add(k)); return [id, t, s.size]; }).filter(x => x[2]);
    $("#bgUse").innerHTML = `<h2>${L.length ? "Теперь можно посчитать" : "Зачем это"}</h2>
      ${L.length ? `<div class="lnks one">${L.map(([id, t]) => { const c = CALC_TABS.find(x => x[0] === id); return `<a class="lk" href="#calc-${id}"><span class="pic">${calcPic(id)}</span><span><b>${esc(c[1])}</b><small>${esc(t)}</small></span></a>`; }).join("")}</div>`
      : `<p class="empty">Впишите запас — здесь появятся расчёты, которые возьмут эти числа сами. Второй раз вписывать не придётся.</p>`}`;
    const d = diff(), el = $("#bgDiff");
    el.hidden = !d.length;
    el.innerHTML = d.length ? `По номиналам выходит иначе: ${d.map(k => `${BAG_SPEED[k].toLowerCase()} — ${fmt(BAG.pieces(k) / 60)} ч`).join(", ")}. <button type="button" class="lnk" data-bpiece>Взять по номиналам</button>` : "";
  }
  const marks = () => S.forEach(s => { $(`[data-bs="${s.id}"] > summary em`, root).textContent = filled(s) || ""; });
  const sync = () => $$("[data-bk^='m:']", root).forEach(i => { if (i !== document.activeElement) i.value = val(i.dataset.bk); });

  root.oninput = e => {
    const k = e.target.dataset.bk;
    if (!k) return;
    const v = k[0] === "r" ? parseAmount(e.target.value) : +e.target.value;
    BAG.set(k, k[0] === "m" ? Math.round(bagPos(v) * 60) : k[0] === "r" ? bagPos(v) : Math.floor(bagPos(v)));
    if (k[0] === "s") sync();
    marks();
    clearTimeout(root._t); root._t = setTimeout(use, 200);
  };
  root.onclick = e => {
    if (e.target.closest("[data-bclear]")) { if (BAG.clear()) CALC_VIEWS.bag(body); }
    else if (e.target.closest("[data-bpiece]")) { diff().forEach(k => BAG.total(k)); BAG.save(); sync(); use(); }
  };
  root.addEventListener("toggle", e => { const k = e.target.dataset.bs; if (!k) return; if (e.target.open) open[k] = 1; else delete open[k]; store("bagOpen", open); }, true);
  use();
};
