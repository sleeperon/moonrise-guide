/* Поделиться городом (уровни зданий, исследования, план стройки, VIP и бонусы) или отрядом — одной ссылкой или кодом.
   Код — JSON, сжатый deflate-raw (если браузер умеет) и записанный base64url: «z…» сжатый, «j…» без сжатия.
   Ссылки: <адрес сайта>?city=<код>#calc и ?squad=<код>#squad. Чужой отряд ждёт в SHARE.guest, пока игрок не решит,
   что с ним делать. Значения из чужого кода проходят чистку: clean — город, SQ.norm — отряд. Перед загрузкой чужого города свой сохраняется (gaider.shareBackup). */
"use strict";

const SHARE = {
  guest: null,
  KEYS: { c: "city", t: "techLv", p: "bplan", vp: "vip", b: "buildBonus", r: "techBonus" },   // v — версия кода

  b64u(bytes) {
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  },
  unb64u(s) {
    const b = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(b, ch => ch.charCodeAt(0));
  },
  async pipe(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); },

  collect() {
    const o = { v: 1 };
    for (const [k, key] of Object.entries(this.KEYS)) {
      const val = store(key);
      if (val === null || val === undefined || (typeof val === "object" && !Object.keys(val).length)) continue;
      o[k] = val;
    }
    return o;
  },
  async encode(o) {
    const bytes = new TextEncoder().encode(JSON.stringify(o));
    if (typeof CompressionStream === "function") return "z" + this.b64u(await this.pipe(bytes, new CompressionStream("deflate-raw")));
    return "j" + this.b64u(bytes);
  },
  async decode(code) {
    code = String(code || "").trim();
    const m = code.match(/[?&#](?:city|squad)=([\w-]+)/);
    if (m) code = m[1];
    if (!/^[zj][\w-]+$/.test(code)) throw new Error("не похоже на код города или отряда");
    let bytes = this.unb64u(code.slice(1));
    if (code[0] === "z") {
      if (typeof DecompressionStream !== "function") throw new Error("браузер слишком старый для этого кода");
      bytes = await this.pipe(bytes, new DecompressionStream("deflate-raw"));
    }
    const o = JSON.parse(new TextDecoder().decode(bytes));
    if (!o || o.v !== 1) throw new Error("неизвестная версия кода");
    return this.clean(o);
  },
  // чужие данные попадают на страницу: пропускаем только числа, да/нет и короткие строки без разметки
  clean(x, deep = 0) {
    if (typeof x === "number") return Number.isFinite(x) ? x : 0;
    if (typeof x === "boolean" || x === null) return x;
    if (typeof x === "string") return x.replace(/[<>"'&`\\]/g, "").slice(0, 60);
    if (typeof x !== "object" || deep > 8) return null;
    if (Array.isArray(x)) return x.slice(0, 500).map(y => this.clean(y, deep + 1));
    return Object.fromEntries(Object.entries(x).filter(([k]) => /^[\w.:-]{1,40}$/.test(k) && k !== "__proto__").map(([k, v]) => [k, this.clean(v, deep + 1)]));
  },
  // короткое описание для подтверждения
  describe(o) {
    const c = o.c || {}, castle = Math.max(0, ...((c[CASTLE] || [])));
    const parts = [];
    if (castle) parts.push(`Дворец ${lvName(CASTLE, castle)}`);
    parts.push(`зданий указано: ${Object.keys(c).length}`);
    if (o.t) parts.push(`исследований: ${Object.keys(o.t).length}`);
    if (o.p && o.p.length) parts.push(`целей в плане: ${o.p.length}`);
    if (Number.isInteger(o.vp)) parts.push(`VIP ${o.vp}`);
    if (o.b || o.r) parts.push("бонусы стройки и исследований");
    return parts.join(", ");
  },
  apply(o) {
    store("shareBackup", this.collect());
    for (const [k, key] of Object.entries(this.KEYS)) {
      if (o[k] === undefined) localStorage.removeItem("gaider." + key); else store(key, o[k]);
    }
  },
  link(code) { return location.origin + location.pathname + "?city=" + code + "#calc-build"; },

  toast(text) {
    const t = document.createElement("div");
    t.className = "toast"; t.textContent = text;
    document.body.append(t);
    setTimeout(() => t.classList.add("out"), 2600);
    setTimeout(() => t.remove(), 3200);
  },

  // кнопки «Моего города»: share — поделиться, load — загрузить код, undo — вернуть свой город
  async action(what) {
    if (what === "share") {
      const o = this.collect();
      if (!o.c) { this.toast("Сначала укажите уровни зданий в «Моём городе»"); return; }
      await this.send(this.link(await this.encode(o)), "город");
    } else if (what === "load") {
      const code = prompt("Вставьте ссылку на город или код:");
      if (!code) return;
      await this.load(code);
    } else if (what === "undo") {
      const b = store("shareBackup");
      if (!b || !confirm("Вернуть город, который был до загрузки чужого?")) return;
      localStorage.removeItem("gaider.shareBackup");
      for (const [k, key] of Object.entries(this.KEYS)) {
        if (b[k] === undefined) localStorage.removeItem("gaider." + key); else store(key, b[k]);
      }
      location.reload();
    }
  },
  // отдать ссылку: на телефоне — меню «Поделиться», на компьютере — в буфер обмена
  async send(url, what) {
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) { await navigator.share({ title: `Мой ${what} — Гайдер Moonrise`, url }); return; }
      await navigator.clipboard.writeText(url);
      this.toast(`Ссылка на ${what} скопирована — отправьте её в чат`);
    } catch (e) {
      if (e && e.name === "AbortError") return;
      prompt(`Скопируйте ссылку на свой ${what}:`, url);
    }
  },
  async squad(S) { await this.send(`${location.origin}${location.pathname}?squad=${await this.encode({ v: 1, s: S })}#squad`, "отряд"); },

  async load(code, fromUrl) {
    let o;
    try { o = await this.decode(code); } catch (e) { alert("Не получилось прочитать код: " + e.message); return false; }
    if (o.s && DATA.squad) {                       // это отряд: покажем его окном на странице «Отряд»
      this.guest = SQ.norm(o.s);
      if (fromUrl) return true;
      if (location.hash !== "#squad") location.hash = "squad";
      if (PAGES.squad.inited) SQP.open("guest");
      return true;
    }
    if (!confirm(`Загрузить город из ${fromUrl ? "ссылки" : "кода"}?\n${this.describe(o)}.\n\nВаши уровни и план заменятся. Вернуть их можно кнопкой «Вернуть мой город».`)) return false;
    this.apply(o);
    if (!fromUrl) location.reload();
    return true;
  },
  // открыли ссылку с ?city= или ?squad= — предложить загрузить и убрать код из адреса
  async fromUrl() {
    const q = new URLSearchParams(location.search), squad = q.get("squad"), code = squad || q.get("city");
    if (!code) return;
    history.replaceState(null, "", location.pathname + (squad ? "#squad" : location.hash || "#calc-build"));
    await this.load("?city=" + code, true);
  },
};
