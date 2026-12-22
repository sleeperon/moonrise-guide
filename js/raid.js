/* «Рейд»: сколько бойцов войдёт, сколько слать каждому и хватит ли этого на цель.
   Места в рейде — Зал Войны (data/squad.json → rally) плюс бонусы отряда; марш лидера идёт сверх них (как в отчётах клана).
   Сила рейда — та же оценка, что на страницах «Отряд» и «Монстры и лесенка». Настройки — gaider.raid. */
"use strict";

CALC_TABS.push(["raid", "Рейд", "horseshoe", "Сколько войск слать каждому", undefined, "Битва за Сумеречный Град"]);

const RAID = {
  // сколько слать каждому, чтобы заполнить free мест: у кого марш меньше общей доли, шлёт весь
  share(free, men) {
    const sum = men.reduce((a, b) => a + b, 0);
    if (sum <= free) return { even: Math.max(0, ...men), send: men.slice(), sum, miss: free - sum };
    const order = men.map((m, i) => [m, i]).sort((a, b) => a[0] - b[0]), send = men.map(() => 0);
    let left = free, even = 0;
    order.forEach(([m, i], k) => { const part = Math.floor(left / (order.length - k)); send[i] = Math.min(m, part); left -= send[i]; even = Math.max(even, send[i]); });
    return { even, send, sum: free - left, miss: 0 };
  },
  // «250 180 320» или «250000, 180000» → числа юнитов; число меньше 5000 — тысячи
  parse(s) {
    return String(s || "").split(/[^\d.]+/).map(Number).filter(x => x > 0).map(x => Math.round(x < 5000 ? x * 1000 : x)).slice(0, 60);
  },
};
const RAID_LIKE = [[1.3, "сильнее на треть"], [1, "такие же, как у вас"], [.75, "слабее на четверть"], [.5, "вдвое слабее"], [.3, "втрое слабее"]];

CALC_VIEWS.raid = body => {
  if (!DATA.squad) { body.innerHTML = `<div class="card"><h2>Рейд</h2><p class="hint">Нет данных об отряде.</p></div>`; return; }
  const D = SQ.D(), cur = store("squad"), R = SQ.calc(SQ.norm(cur || SQP.first())), S = R.S;
  const st = Object.assign({ from: cur ? "squad" : "hall", hall: S.hall || 25, plus: 0, size: 0, lead: 0, mode: "even", men: 8, avg: 0, list: "", like: 1, aim: "castle", foe: 0, foeK: 1, lv: 0 }, store("raid") || {});
  if (st.from === "squad" && !cur) st.from = "hall";
  const quill = (D.mon && D.mon.quill) || [], cal = +((store("hunt") || {}).cal) || 1;

  body.innerHTML = `<div id="rdRoot"><div class="grid2">
    <div class="card stack" id="rdIn"></div>
    <div class="card stack" id="rdOut"></div></div></div>`;
  const root = $("#rdRoot"), num = (k, l, ph, unit) => `<label class="fl">${l}<input type="number" inputmode="numeric" min="0" data-r="${k}" value="${+st[k] || ""}" placeholder="${ph}">${unit ? `<small class="mutedc">${unit}</small>` : ""}</label>`;
  const size = () => (st.from === "squad" ? R.rally : st.from === "hall" ? (D.rally[st.hall - 1] || 0) + (+st.plus || 0) : +st.size || 0);
  const lead = () => +st.lead || R.march;

  function inputs() {
    $("#rdIn").innerHTML = `<h2>${icon("banner")}Размер рейда</h2>
      <label class="fl">Откуда взять<select data-r="from">${sqOpts([...(cur ? [["squad", "из «Моего отряда»"]] : []), ["hall", "по Залу Войны"], ["hand", "знаю точно"]], st.from)}</select></label>
      ${st.from === "hall" ? `<div class="se-2"><label class="fl">Зал Войны<select data-r="hall">${sqOpts(D.rally.map((v, i) => [i + 1, `${i + 1}-й`]), +st.hall)}</select></label>${num("plus", "Бонусы к рейду", "0")}</div>` : st.from === "hand" ? num("size", "Мест в рейде", fmt(R.rally)) : ""}
      ${num("lead", "Марш лидера", fmt(R.march))}
      <h2>${icon("helmet")}Участники</h2>
      <label class="fl">Марши участников<select data-r="mode">${sqOpts([["even", "примерно одинаковые"], ["list", "у всех разные"]], st.mode)}</select></label>
      ${st.mode === "even" ? `<div class="se-2">${num("men", "Сколько человек", "8")}${num("avg", "Марш каждого", fmt(R.march))}</div>`
        : `<label class="fl">Марши, тысяч юнитов<input type="text" inputmode="numeric" data-r="list" value="${esc(st.list)}" placeholder="250 180 320 150"></label>`}
      <label class="fl">Их войска<select data-r="like">${sqOpts(RAID_LIKE, +st.like)}</select></label>
      <details class="opt" ${st.o ? "open" : ""}><summary>Хватит ли сил на цель</summary><div class="stack">
      <label class="fl">Кого бьём<select data-r="aim">${sqOpts([["castle", "крепость или объект"], ...(quill.length ? [["quill", "Квиллу"]] : [])], st.aim)}</select></label>
      ${st.aim === "castle" ? `<div class="se-2">${num("foe", "Юнитов у врага", "из разведки")}<label class="fl">Его войска<select data-r="foeK">${sqOpts([[2, "вдвое сильнее ваших"], [1.5, "в 1,5 раза сильнее"], [1.2, "чуть сильнее"], [1, "равны вашим"], [.75, "слабее на четверть"], [.5, "вдвое слабее"]], +st.foeK)}</select></label></div>`
        : `<label class="fl">Уровень Квиллы<select data-r="lv">${sqOpts(quill.map(m => [m[0], `${m[0]}-й`]), +st.lv || quill[0][0])}</select></label>`}</div></details>`;
  }

  root.addEventListener("toggle", e => { if (e.target.matches(".opt")) { st.o = e.target.open ? 1 : 0; store("raid", st); } }, true);

  function out() {
    store("raid", st);
    const free = size(), L = lead(), avg = +st.avg || R.march, men = st.mode === "even" ? Array(Math.min(60, +st.men || 0)).fill(avg) : RAID.parse(st.list);
    const P = RAID.share(free, men), all = L + P.sum, need = P.miss > 0 && avg ? Math.ceil(P.miss / avg) : 0, full = free ? P.sum / free : 0;
    const troop = S.t, tn = SQ_T[troop], top = P.send.filter(x => x === P.even).length;
    // сила: бойцы участников с поправкой на их войска
    const eff = L + P.sum * (+st.like || 1);
    let aim = "", k = 0;
    if (st.aim === "castle" && +st.foe > 0) {
      const foe = +st.foe * (+st.foeK || 1); k = eff / foe;
      const lost = k > 1 ? 1 - Math.sqrt(1 - 1 / (k * k)) : 1, want = Math.ceil(Math.max(0, foe * 1.2 - L) / (+st.like || 1));
      aim = k >= 1.05 ? `<p class="sq-tip">${icon("check")}<span>Рейд сильнее <b>в ${sqTimes(k)}</b>. Выбьет примерно ${Math.round(lost * 100)}% ваших бойцов.</span></p>`
        : `<p class="sq-tip">${icon("warn")}<span>${k >= .95 ? "Силы почти равны — исход случайный." : `Враг сильнее в ${sqTimes(1 / k)}.`} С запасом хватит, если участники пришлют ${fmt(want)}${want > free ? ` — но мест только ${fmt(free)}: нужны войска сильнее или второй рейд` : ""}.</span></p>`;
    } else if (st.aim === "quill" && quill.length) {
      const m = quill.find(x => x[0] === +st.lv) || quill[0], per = r => HUNT.ratio(R, r, true) * cal * eff / (R.total || 1), best = quill.filter(x => per(x) >= HUNT_WIN).pop();
      k = per(m);
      aim = `<p class="sq-tip">${icon(k >= HUNT_WIN ? "check" : "warn")}<span>${k >= HUNT_WIN ? `Квилла ${m[0]}-го уровня — по силам, запас <b>в ${sqTimes(k)}</b>.` : `Квилла ${m[0]}-го уровня пока сильнее.`} ${best ? `Такой рейд потянет до <b>${best[0]}-го</b> уровня.` : "Начните с уровней ниже или позовите больше людей."}</span></p>`;
    }
    const next = st.from !== "hand" && D.rally[S.hall] && st.from === "squad" ? [S.hall + 1, D.rally[S.hall] - D.rally[S.hall - 1]] : st.from === "hall" && D.rally[st.hall] ? [+st.hall + 1, D.rally[st.hall] - D.rally[st.hall - 1]] : null;
    const line = P.sum ? `Рейд на ${fmt(all)}: лидер ${fmt(L)}, ${men.length} чел. ${top === men.length ? `по ${fmt(P.even)}` : `до ${fmt(P.even)}, у кого меньше — полный марш`}. ${tn[0].toUpperCase() + tn.slice(1)} старшего тира, без Транспорта.` : "";
    $("#rdOut").innerHTML = `<div class="ohead"><div class="otile">${tImg("Зал Войны") || icon("banner")}</div><div><h2>${free ? `Рейд на ${fmtShort(L + free)}` : "Рейд"}</h2><div class="olv"><span class="mutedc">лидер ${fmtShort(L)} + ${fmtShort(free)} мест</span></div></div></div>
      ${free ? `<div class="stats">${stat("Слать каждому", men.length ? (P.miss ? "весь марш" : `по ${fmt(P.even)}`) : "—", men.length ? `${men.length} ${plural(men.length, "участник", "участника", "участников")}` : "впишите участников", "big", "helmet", "c-gold")}${stat("Соберётся", fmtShort(all), `рейд заполнен на ${Math.round(full * 100)}%`, "", "banner", full >= .999 ? "c-ok" : "c-accent")}</div>
        <span class="sq-sb rd-b"><i class="${full >= .999 ? "ok" : ""}" style="width:${Math.max(2, Math.min(100, full * 100)).toFixed(0)}%"></i></span>
        ${P.miss && men.length ? `<p class="sq-tip">${icon("bulb")}<span>Пустует ${fmt(P.miss)} мест: позовите ещё ${need} ${plural(need, "человека", "человек", "человек")} с маршем ${fmtShort(avg)}.</span></p>` : ""}
        ${st.mode === "list" && men.length ? `<div class="tw-c"><h3>Кто сколько шлёт</h3>${men.map((m, i) => `<div class="tw-b rd-r"><span>${i + 1}-й</span><span class="sq-sb"><i class="${P.send[i] === m ? "ok" : ""}" style="width:${Math.max(2, P.send[i] / Math.max(...men) * 100).toFixed(0)}%"></i></span><em>${fmt(P.send[i])}</em></div>`).join("")}</div>` : ""}
        ${aim || (st.aim === "castle" ? `<p class="sq-tip">${icon("bulb")}<span>Впишите число юнитов врага из разведки — сайт прикинет, хватит ли рейда.</span></p>` : "")}
        ${line ? `<div class="tw-c"><h3>Сообщение для чата</h3><p class="rd-t" id="rdText">${esc(line)}</p><div class="row"><button type="button" class="btn s" data-rcopy>${icon("down")}Скопировать</button></div></div>` : ""}
        <div class="tw-c"><h3>Кого ставить</h3>
          <div class="wk-r"><span class="sci">${sqTroopImg(troop)}</span><b>Один род войск — как у лидера</b><em>${esc(tn)}</em></div>
          <div class="wk-r"><span class="sci">${pic("power", "ch") || icon("star")}</span><b>Старший тир<small>слабые гибнут первыми и тянут рейд вниз</small></b><em></em></div>
          <div class="wk-r"><span class="sci">${tImg("Квилла") || icon("moon")}</span><b>На Квилл — лесенку тиров<small>так меньше раненых</small></b><em><button type="button" class="btn ghost s" data-rgo="hunt">Лесенка</button></em></div></div>
        ${next ? `<p class="sq-tip">${icon("arrow")}<span>Зал Войны ${next[0]}-го уровня добавит <b>${fmt(next[1])}</b> мест.</span></p>` : ""}
        <div class="row"><button type="button" class="btn ghost s" data-rgo="squad">${cur ? "Мой отряд" : "Собрать отряд"}</button></div>`
        : `<p class="sq-tip">${icon("bulb")}<span>Впишите размер рейда слева.</span></p>`}
      <p class="hint">Места по Залу Войны — из таблиц игры. Точный размер видно в игре: гайд «Марш, рейд и статы». Исход боя — оценка: формулу игра не показывает. Подкрепления и ловушки врага не учтены.</p>`;
  }

  const set = t => { const k = t.dataset.r; if (!k) return; st[k] = ["from", "mode", "aim", "list"].includes(k) ? t.value : Math.max(0, +t.value || 0); };
  root.oninput = e => { if (e.target.tagName === "INPUT") { set(e.target); clearTimeout(root._t); root._t = setTimeout(out, 150); } };
  root.onchange = e => { if (e.target.tagName === "SELECT") { set(e.target); if (["from", "mode", "aim"].includes(e.target.dataset.r)) inputs(); out(); } };
  root.onclick = e => {
    const c = e.target.closest("[data-rcopy]"), g = e.target.closest("[data-rgo]");
    if (c) navigator.clipboard.writeText($("#rdText").textContent).then(() => { c.textContent = "Скопировано"; }, () => { c.textContent = "Не вышло — выделите текст"; });
    else if (g) { if (g.dataset.rgo === "squad") searchGoPage("squad"); else searchCalc(g.dataset.rgo); }
  };
  inputs(); out();
};
