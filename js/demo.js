/* «Показать на примере»: пока игрок ничего не вписал, расчёт можно посмотреть на готовых числах.
   Пример живёт только в памяти: store() из core.js читает и пишет в DEMO, данные игрока не трогаются.
   Заканчивается при переходе на другую страницу (route() в core.js) или по кнопке «Вписать свои». */
"use strict";

// средний игрок: запас для примеров, ключи — как в js/bag.js
const DEMO_BAG = { "m:universal": 7200, "m:build": 3600, "m:research": 2400, "m:train": 1800, "m:heal": 600, energy: 1800, ap: 400,
  "f:3": 60, "f:4": 40, "f:5": 25, "r:food": 45e6, "r:wood": 38e6, "r:steel": 9e6, "r:fuel": 4e6, "r:ess": 120000,
  i308301: 40, i308401: 18, i309301: 45, i309401: 12, i310301: 30, i311301: 24, i312401: 60, i312402: 60, i312404: 30, i312405: 30, i321001: 12,
  i512001: 900, i513001: 120, i314001: 80, i316003: 40, i622000: 300, i602005: 600,
  "s:universal:300": 60, "s:universal:3600": 40, "s:universal:28800": 9, "s:build:300": 80, "s:build:3600": 30, "s:research:3600": 40, "s:train:3600": 30 };

const DEMO = {
  on: false, id: "", mem: {}, bag: null,
  // расчёт → настройки примера; без настроек хватает одного запаса
  P: {
    week: {}, stock: {}, score: {}, mobil: {}, shop: {},
    speed: { speed: { kind: "build", time: "2д 6ч" } },
    res: { res: { need: { food: "60м", wood: "35м", steel: "12м", fuel: "3м" } } },
    tower: { tower: { at: {}, my: {}, goal: 10 } },
  },
  // своё уже вписано — пример не нужен
  empty: {
    week: () => { const q = BAG.all() || {}; return !["m:universal", ...Object.values(BAG.labels())].some(k => q[k]); },
    tower: () => !store("squad") && !Object.values((store("tower") || {}).at || {}).some(v => +v > 0),
    res: () => { const s = store("res") || {}; return ![s.have, s.need].some(o => o && Object.values(o).some(v => parseAmount(v) > 0)); },
  },
  can(id) { return !this.on && !!this.P[id] && !!DATA.squad && (this.empty[id] ? this.empty[id]() : !(BAG.map(id) || []).some(([, k]) => (BAG.all() || {})[k])); },

  start(id) {
    this.mem = JSON.parse(JSON.stringify(this.P[id]));
    if (!this.mem[id]) this.mem[id] = null;
    if (id === "week") this.mem.score = null;
    if (id === "tower") DATA.tower.towers.forEach((t, i) => { this.mem.tower.at[t.id] = Math.round(t.f.length * (.34 - i * .015)); });
    this.bag = BAG.q; BAG.q = Object.assign({}, DEMO_BAG);
    this.on = true; this.id = id;
    CALC.render(); CALC.top();
  },
  stop(draw) {
    if (!this.on) return;
    this.on = false; this.mem = {}; BAG.q = this.bag; this.bag = null;
    if (draw) { CALC.render(); CALC.top(); }
  },
  // store() во время примера: свои ключи — из памяти, чужие (город, отряд) — настоящие, но только на чтение
  store(key, val) {
    if (val !== undefined) { this.mem[key] = JSON.parse(JSON.stringify(val)); BAG.push(key, val); return undefined; }
    let v = null;
    if (key in this.mem) v = this.mem[key] && JSON.parse(JSON.stringify(this.mem[key]));
    else try { v = JSON.parse(localStorage.getItem("gaider." + key)); } catch (e) { v = null; }
    return BAG.pull(key, v);
  },
  head(id) {
    if (this.on) return `<div class="demo-b"><span><b>Это пример.</b> Ваши числа не тронуты.</span><button type="button" class="btn s" data-demo="stop">Вписать свои</button></div>`;
    return this.can(id) ? `<button type="button" class="btn ghost demo-go" data-demo="${id}">${icon("star")}Показать на примере</button>` : "";
  },
};
document.addEventListener("click", e => {
  const b = e.target.closest("[data-demo]");
  if (!b) return;
  if (b.dataset.demo === "stop") DEMO.stop(true); else DEMO.start(b.dataset.demo);
});
