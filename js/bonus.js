/* Мои бонусы к стройке и к исследованиям: скорость по источникам (или итог из игры), Снаряжение
   Инженера / Учёного и другие снижения цены, бесплатное ускорение, помощь альянса. Данные — data/bonus.json
   (bonus_data.py, разделы build и tech) и meta.help (Посольство), настройки — в браузере. */
"use strict";

function makeBonus(kind, o) { return Object.assign(Object.create(BONUS_PROTO), { kind }, o); }

/* Уровень VIP — общий для калькуляторов (gaider.vip): null — не указан. meta.vip[lv-1] = [очки, сек. бесплатно, +% ресурсов] */
function vipLv() { const v = store("vip"); return Number.isInteger(v) ? v : null; }
function vipInfo(lv) {
  const r = lv ? (DATA.meta.vip || [])[lv - 1] : null;
  return { pts: r ? r[0] : 0, free: r ? r[1] / 60 : 0, prod: r ? r[2] : 0 };
}
function vipOptions(sel, fmt) {
  return `<option value="" ${sel === null ? "selected" : ""}>не указан</option>` +
    [0, ...(DATA.meta.vip || []).map((_, i) => i + 1)].map(lv =>
      `<option value="${lv}" ${sel === lv ? "selected" : ""}>VIP ${lv}${fmt ? fmt(vipInfo(lv)) : ""}</option>`).join("");
}

const BONUS_PROTO = {
  data() { return DATA.bonus && (DATA.bonus[this.kind] || (this.kind === "build" && DATA.bonus.speed ? DATA.bonus : null)); },
  // настройки по умолчанию; старый единый «бонус скорости» из калькулятора переносится в режим «итог»
  state() {
    const old = (store(this.oldKey) || {}).bonus || 0;
    const s = Object.assign({ mode: old ? "total" : "src", total: old, other: 0, src: {}, gear: {},
      cost: {}, costOther: 0, free: this.freeDefault, help: true, helpNum: "", helpSec: "" }, store(this.key) || {});
    for (const k of ["src", "gear", "cost"]) s[k] = s[k] || {};
    return s;
  },
  save(s) { store(this.key, s); },

  // значение строки по сохранённой настройке: lv — уровень (0 — нет), on — галочка, opt — номер варианта (0 — нет)
  rowVal(r, set) {
    if (!set) return 0;
    if (r.k === "lv") return r.v[set - 1] || 0;
    if (r.k === "on") return r.v || 0;
    if (r.k === "opt") return (r.o[set - 1] || [])[1] || 0;
    return 0;
  },

  /* Итог: скорость %, по группам; снижение цены: проценты и вычеты по ресурсам; бесплатные минуты. */
  calc(s) {
    s = s || this.state();
    const B = this.data();
    const out = { speed: 0, groups: {}, pct: { food: 0, wood: 0, steel: 0, fuel: 0 },
      flat: { food: 0, wood: 0, steel: 0, fuel: 0 }, free: Math.max(0, parseFloat(s.free) || 0), gearN: 0 };
    if (s.mode === "total") out.speed = parseFloat(s.total) || 0;
    else if (B) {
      for (const g of B.speed) {
        const v = g.rows.reduce((a, r) => a + this.rowVal(r, s.src[r.id]), 0);
        out.groups[g.id] = v;
        out.speed += v;
      }
      out.speed += parseFloat(s.other) || 0;
    }
    const add = (res, v, u) => {
      for (const k of res === "all" ? RES_KEYS : [res]) (u === "%" ? out.pct : out.flat)[k] += v;
    };
    if (B) {
      for (const p of B.gear) {
        const fx = p.st[s.gear[p.part]];
        if (!fx) continue;
        out.gearN++;
        for (const [res, v, u] of fx) add(res, v, u);
      }
      for (const g of B.cost) for (const r of g.rows) add(r.res, this.rowVal(r, s.cost[r.id]), r.u);
    }
    add("all", parseFloat(s.costOther) || 0, "%");
    for (const k of RES_KEYS) out.pct[k] = Math.min(100, out.pct[k]);
    out.speed = Math.round(out.speed * 100) / 100;
    // VIP указан: бесплатно = база без VIP + VIP + прочее (таланты, связки, «Ария Роз»); иначе — общее число из поля
    if (this.vip && vipLv() !== null) {
      out.vip = vipLv(); out.vipFree = vipInfo(out.vip).free;
      out.freeX = Math.max(0, parseFloat(s.freeX) || 0);
      out.free = this.freeDefault + out.vipFree + out.freeX;
    }
    Object.assign(out, this.helpOf(s));
    return out;
  },

  /* Помощь альянса: каждая помощь снимает с таймера несколько секунд. Сколько помощей и по сколько секунд —
     по уровню Посольства («Попытки Помощи», «Помощь союзнику (сек.)»); свои числа главнее. */
  embassy() {
    try { return typeof PLAN !== "undefined" ? PLAN.cityLevels()["402000"] || 0 : 0; } catch (e) { return 0; }
  },
  helpOf(s) {
    const lv = this.embassy(), row = (DATA.meta.help || [])[lv - 1] || [0, 0];
    const num = s.helpNum !== "" && s.helpNum != null ? Math.max(0, +s.helpNum || 0) : row[0];
    const sec = s.helpSec !== "" && s.helpSec != null ? Math.max(0, +s.helpSec || 0) : row[1];
    return { embLv: lv, helpBase: row, helpN: num, helpS: sec, help: s.help !== false ? num * sec : 0 };
  },

  // цена одного уровня после снижения: сначала проценты, потом вычет (порядок с игрой не сверен)
  levelCost(cost, c) {
    const o = {};
    for (const k in cost) o[k] = Math.max(0, cost[k] * (1 - (c.pct[k] || 0) / 100) - (c.flat[k] || 0));
    return o;
  },
  // время одного уровня: бонус скорости, потом помощь альянса и бесплатное ускорение
  levelTime(sec, c) { return Math.max(0, withBonus(sec, c.speed) - (c.help || 0) - c.free * 60); },

  hasCost(c) { return RES_KEYS.some(k => c.pct[k] || c.flat[k]); },
  costText(c, k) {
    const parts = [];
    if (c.pct[k]) parts.push(`−${+c.pct[k].toFixed(2)}%`);
    if (c.flat[k]) parts.push(`−${fmtShort(c.flat[k])}`);
    return parts.join(" и ");
  },

  short(c) {
    return [c.speed && `скорость +${c.speed}%`, this.hasCost(c) && "цена со скидкой", c.help > 0 && "помощь альянса"].filter(Boolean).join(" · ") || "не указаны";
  },

  /* ---------- панель настроек ---------- */
  rowIcon(r, g) {
    return (r.ic && gimg("bonus", r.ic, "bi-img")) || (r.tech && gimg("tech", r.tech, "bi-img"))
      || (r.item && gimg("item", r.item, "bi-img")) || (r.hero && gimg("hero", r.hero, "bi-img face"))
      || this.groupIcon(g);
  },
  groupIcon(g) {
    return (g.ic && gimg("bonus", g.ic, "bi-img")) || (g.term && tImg(g.term, "bi-img")) || icon("star");
  },
  valText(v, u) { return u === "" ? `−${fmtShort(v)}` : `${u === "%" ? "−" : "+"}${+(+v).toFixed(2)}%`; },
  control(r, set, kind) {
    const u = kind === "cost" ? (r.u ?? "%") : "+";
    const vt = v => (u === "+" ? `+${+(+v).toFixed(2)}%` : this.valText(v, u));
    const attrs = `data-b="${kind}" data-r="${esc(r.id)}"`;
    if (r.k === "on") {
      return `<span class="bsw"><input type="checkbox" ${attrs} ${set ? "checked" : ""}><b>${vt(r.v)}</b></span>`;
    }
    const opts = r.k === "lv"
      ? r.v.map((v, i) => [`${i + 1} ур. · ${vt(v)}`, i + 1])
      : r.o.map((o, i) => [`${o[0]} · ${vt(o[1])}`, i + 1]);
    return `<select ${attrs}><option value="0">нет</option>${opts.map(([l, v]) =>
      `<option value="${v}" ${v === +set ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
  },
  rowsHtml(g, sets, kind) {
    return g.rows.map(r => `<label class="brow${sets[r.id] ? " on" : ""}" title="${esc(r.hint || "")}">
        <span class="bi">${this.rowIcon(r, g)}</span>
        <span class="bn">${esc(r.n)}${r.hint ? `<small>${esc(r.hint)}</small>` : ""}</span>
        ${this.control(r, sets[r.id], kind)}</label>`).join("");
  },
  groupHtml(g, sets, kind, sum) {
    return `<details class="bgrp" data-g="${g.id}" ${sum ? "open" : ""}>
      <summary><span class="bi">${this.groupIcon(g)}</span><span class="bt">${esc(g.t)}</span>
        <span class="bv" data-sum="${kind}:${g.id}">${sum ? (kind === "speed" ? `+${+sum.toFixed(2)}%` : "вкл.") : ""}</span></summary>
      <div class="brows">${this.rowsHtml(g, sets, kind)}</div></details>`;
  },
  gearHtml(s) {
    const B = this.data();
    const fx = list => list.map(([res, v, u]) =>
      `<span class="gfx">${resIcon(res, "ch")}${this.valText(v, u)}</span>`).join("");
    return `<div class="gslots">${B.gear.map(p => {
      const cur = s.gear[p.part] || 0;
      return `<div class="gslot${cur ? " on" : ""}">
        <span class="gi">${gimg("bonus", p.ic, "gi-img") || icon(this.icon)}</span>
        <b>${esc(p.n)}</b>
        <div class="seg">${[0, ...Object.keys(p.st).map(Number)].map(st =>
          `<button type="button" data-gp="${p.part}" data-gs="${st}" aria-pressed="${st === +cur}">${st ? st + "★" : "—"}</button>`).join("")}</div>
        <div class="gfxs">${cur ? fx(p.st[cur]) : `<span class="mutedc">—</span>`}</div>
      </div>`;
    }).join("")}</div>
    <div class="gall">Надеть всё: ${[...new Set(B.gear.flatMap(p => Object.keys(p.st)))].map(st =>
      `<button type="button" class="btn ghost s" data-gall="${st}">${st}★</button>`).join("")}
      <button type="button" class="btn ghost s" data-gall="0">снять</button></div>`;
  },

  /* Панель целиком. onChange() вызывается после каждой правки — калькулятор пересчитывает итог. */
  panel(root, onChange) {
    const B = this.data();
    const s = this.state();
    if (!B) { root.innerHTML = `<p class="hint">Нет файла data/bonus.json — соберите его скриптом build_data.py.</p>`; return; }
    const c0 = this.calc(s);
    const q = sel => root.querySelector(sel);
    root.innerHTML = `<div class="bhead"><h2>${icon("spark")}${esc(this.title)}</h2>
        <span class="hint">${esc(this.forAll)}</span></div>
      <div class="bsec">
        <div class="bsec-h"><h3>${icon("clock")}${esc(this.speedTitle)} <b class="btot" data-id="speedTot"></b></h3>
          <div class="bmode" role="tablist">
            <button type="button" data-mode="src" aria-selected="${s.mode === "src"}">По источникам</button>
            <button type="button" data-mode="total" aria-selected="${s.mode === "total"}">Знаю итог</button></div></div>
        <div data-id="total" ${s.mode === "total" ? "" : "hidden"}>
          <label class="f bnum">${esc(this.speedName)}, %
            <input type="number" inputmode="decimal" min="0" step="0.1" data-bf="total" value="${esc(s.total)}"></label>
          <p class="hint ih">${icon("info")}<span>Итог есть в игре: Профиль → Бонусы → ${esc(this.speedName)}.</span></p>
        </div>
        <div data-id="src" ${s.mode === "src" ? "" : "hidden"}>
          <div class="bgroups">${B.speed.map(g => this.groupHtml(g, s.src, "speed", c0.groups[g.id])).join("")}
            <div class="bgrp other"><label class="f bnum">Что-то ещё, %
              <input type="number" inputmode="decimal" step="0.1" data-bf="other" value="${esc(s.other || "")}" placeholder="0"></label>
              <p class="hint">${esc(this.otherHint)}</p></div>
          </div>
        </div>
      </div>
      <div class="bsec">
        <div class="bsec-h"><h3>${icon(this.icon)}${esc(B.gearTitle || "Снаряжение")} <span class="mutedc">· цена ниже</span></h3></div>
        <div data-id="gear">${this.gearHtml(s)}</div>
        <p class="hint ih">${icon("info")}<span>Дешевле <b>каждый уровень</b>. Время не сокращает.</span></p>
      </div>
      <div class="bsec">
        <div class="bsec-h"><h3>${icon("scales")}Ещё снижают цену</h3></div>
        <div class="bgroups">${B.cost.map(g => this.groupHtml(g, s.cost, "cost",
          g.rows.some(r => s.cost[r.id]))).join("")}
          <div class="bgrp other"><label class="f bnum">Скидка на все ресурсы, %
            <input type="number" inputmode="decimal" step="0.1" min="0" data-bf="costOther" value="${esc(s.costOther || "")}" placeholder="0"></label></div>
        </div>
      </div>
      <div class="bsec">
        <div class="bsec-h"><h3>${icon("hourglass")}Бесплатное ускорение</h3></div>
        <div class="row">${this.vip ? `<label class="f bnum">Уровень VIP
            <select data-vip>${vipOptions(vipLv(), v => v.free ? ` · +${+v.free.toFixed(1)} мин` : "")}</select></label>` : ""}
          <label class="f bnum" data-id="freeTot">Минут на каждый уровень
          <input type="number" inputmode="decimal" min="0" step="1" data-bf="free" value="${esc(s.free)}"></label>
          ${this.vip ? `<label class="f bnum" data-id="freeX">Ещё минут сверх VIP
          <input type="number" inputmode="decimal" min="0" step="1" data-bf="freeX" value="${esc(s.freeX ?? "")}" placeholder="0"></label>` : ""}</div>
        <p class="hint ih" title="${esc(this.freeTitle)}">${icon("info")}<span data-id="freeInfo">${esc(this.freeHint)}</span></p>
      </div>
      <div class="bsec">
        <div class="bsec-h"><h3>${icon("banner")}Помощь альянса</h3></div>
        <label class="tgl"><input type="checkbox" data-bf="help" ${s.help !== false ? "checked" : ""}><span class="tg" aria-hidden="true"></span>
          <span class="tgt"><b>Учитывать помощь</b><small>Союзники жмут «Помочь» на каждом таймере</small></span></label>
        <div class="row">
          <label class="f bnum">Помощей на таймер
            <input type="number" inputmode="numeric" min="0" step="1" data-bf="helpNum" value="${esc(s.helpNum ?? "")}"></label>
          <label class="f bnum">Секунд за помощь
            <input type="number" inputmode="numeric" min="0" step="1" data-bf="helpSec" value="${esc(s.helpSec ?? "")}"></label></div>
        <p class="hint ih">${icon("info")}<span data-id="helpInfo"></span></p>
      </div>`;

    const refresh = () => {
      this.save(s);
      const c = this.calc(s);
      q('[data-id="speedTot"]').textContent = `+${c.speed}%`;
      if (this.vip) {
        const on = c.vip !== undefined;
        q('[data-id="freeTot"]').hidden = on;
        q('[data-id="freeX"]').hidden = !on;
        q('[data-id="freeInfo"]').innerHTML = on
          ? `Итого <b>${+c.free.toFixed(1)} мин</b>: ${this.freeDefault} без VIP + ${+c.vipFree.toFixed(1)} за VIP ${c.vip}${c.freeX ? ` + ${c.freeX} сверх` : ""}. Сверх VIP — таланты, связки, «Ария Роз».`
          : esc(this.freeHint);
      }
      q('[data-bf="helpNum"]').placeholder = c.helpBase[0];
      q('[data-bf="helpSec"]').placeholder = c.helpBase[1];
      q('[data-id="helpInfo"]').innerHTML = c.embLv
        ? `Посольство ${esc(lvName("402000", c.embLv))} (из «Моего города»): ${c.helpBase[0]} × ${c.helpBase[1]} сек. Итого −${fmtHuman(c.helpN * c.helpS)} с каждого уровня. Пустые поля — числа из игры.`
        : "Посольства нет — помощь недоступна. Уровень Посольства задаётся в «Моём городе».";
      root.querySelectorAll("[data-sum]").forEach(el => {
        const [kind, gid] = el.dataset.sum.split(":");
        if (kind === "speed") el.textContent = c.groups[gid] ? `+${+c.groups[gid].toFixed(2)}%` : "";
        else el.textContent = B.cost.find(g => g.id === gid).rows.some(r => s.cost[r.id]) ? "вкл." : "";
      });
      onChange(c);
    };
    root.oninput = e => {
      const t = e.target;
      if (t.matches("[data-vip]")) { store("vip", t.value === "" ? null : +t.value); refresh(); return; }
      if (t.dataset.b) {
        const sets = t.dataset.b === "speed" ? s.src : s.cost;
        const v = t.type === "checkbox" ? (t.checked ? 1 : 0) : +t.value;
        if (v) sets[t.dataset.r] = v; else delete sets[t.dataset.r];
        t.closest(".brow").classList.toggle("on", !!v);
        refresh();
      } else if (t.dataset.bf) {
        s[t.dataset.bf] = t.type === "checkbox" ? t.checked : t.value;
        refresh();
      }
    };
    this.refresh = refresh;   // «Мой город» поменялся — пересчитать помощь по Посольству
    root.onclick = e => {
      const m = e.target.closest("[data-mode]");
      if (m) {
        s.mode = m.dataset.mode;
        root.querySelectorAll("[data-mode]").forEach(b => b.setAttribute("aria-selected", b === m));
        q('[data-id="total"]').hidden = s.mode !== "total";
        q('[data-id="src"]').hidden = s.mode !== "src";
        refresh();
        return;
      }
      const g = e.target.closest("[data-gp]"), all = e.target.closest("[data-gall]");
      if (g || all) {
        if (g) {
          if (+g.dataset.gs) s.gear[g.dataset.gp] = +g.dataset.gs; else delete s.gear[g.dataset.gp];
        } else {
          for (const p of B.gear) {
            if (+all.dataset.gall && p.st[all.dataset.gall]) s.gear[p.part] = +all.dataset.gall; else delete s.gear[p.part];
          }
        }
        q('[data-id="gear"]').innerHTML = this.gearHtml(s);
        refresh();
      }
    };
    refresh();
  },

  /* Короткая сводка для карточки калькулятора: что сейчас учтено. */
  summary(c) {
    const cost = RES_KEYS.filter(k => c.pct[k] || c.flat[k]);
    return `<div class="bsum">
      <span class="bs">${icon("clock")}<b>+${c.speed}%</b> скорость</span>
      <span class="bs">${icon(this.icon)}${cost.length ? `<b>${cost.map(k => resIcon(k, "ch")).join("")}</b> дешевле` : "цена без скидок"}</span>
      <span class="bs">${icon("hourglass")}<b>${+c.free.toFixed(1)} мин</b> бесплатно${c.vip !== undefined ? ` · VIP ${c.vip}` : ""}</span>
      ${c.help ? `<span class="bs">${icon("banner")}<b>−${fmtHuman(c.help)}</b> помощь</span>` : ""}
      <button type="button" class="btn ghost s" data-act="bonus">${icon("spark")}Настроить</button></div>`;
  },
};

const BONUS = makeBonus("build", {
  key: "buildBonus", oldKey: "build", icon: "hammer", freeDefault: 5, vip: true,
  title: "Мои бонусы к стройке", forAll: "Для всех зданий, запоминаются в браузере.",
  speedTitle: "Скорость стройки", speedName: "Скорость Строительства", otherHint: "Святая, VIP, крепости сезона.",
  freeHint: "Без VIP — 5 мин. Выберите уровень VIP — минуты посчитаются сами.",
  freeTitle: "Кнопка «Бесплатно» появляется, когда до конца стройки осталось столько минут. Больше дают VIP, «Ария Роз» (+80), таланты Сары и Линды, связка «Колючие Розы».",
});
const TBONUS = makeBonus("tech", {
  key: "techBonus", oldKey: "tech", icon: "flask", freeDefault: 0,
  title: "Мои бонусы к исследованиям", forAll: "Для всех исследований, запоминаются в браузере.",
  speedTitle: "Скорость исследований", speedName: "Скорость Исследований", otherHint: "Всё, чего нет в списке.",
  freeHint: "Без талантов — 0 мин.",
  freeTitle: "Кнопку «Бесплатно» у исследований даёт талант героя «Бесплатное Исследование» и связки героев. Впишите, со скольких минут она появляется у вас.",
});
