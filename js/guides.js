/* Гайды: список из data/guides.json и рендер Markdown в «журнальную» страницу:
   обложка с главной иконкой → «Коротко» (чек-лист) → разделы карточками. Внутри раздела:
   пункты с жирным началом → плитки с крупной иконкой, нумерованный список → шаги,
   цитата → совет / предупреждение / сноска об источнике, длинная таблица → свёрнута до 8 строк.
   Разметка для авторов — в guides/README.md. */
"use strict";

function mdInline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/(^|[^*])\*([^*]+)\*/g, "$1<i>$2</i>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|#[\w-]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
}

/* Игровые иконки: data/icons.json (build_icons.py) — шаблоны терминов. Иконка ставится перед первым
   упоминанием термина в каждом блоке (абзац, пункт, ячейка, подзаголовок); внутри <code> и ссылок — нет. */
let GAME_ICONS = null;
function iconRx() {
  if (GAME_ICONS !== null) return GAME_ICONS;
  const T = (DATA.icons && DATA.icons.terms) || [];
  if (!T.length) return (GAME_ICONS = false);
  const L = "А-Яа-яЁёA-Za-z0-9";
  try {
    GAME_ICONS = { T, rx: new RegExp(`(?<![${L}])(?:${T.map(t => `(${t.re})`).join("|")})(?![${L}])`, "gu") };
  } catch (e) { console.warn("icons.json:", e); GAME_ICONS = false; }
  return GAME_ICONS;
}
const termAt = (I, g) => I.T[g.findIndex((x, j) => j < I.T.length && x !== undefined)];

function gameImg(t, cls) {
  return `<img class="gic${t.hero ? " hface" : ""}${cls ? " " + cls : ""}" src="${t.src}" alt="" title="${esc(t.t)}" loading="lazy">`;
}

function iconize(html, used) {
  const I = iconRx();
  if (!I) return html;
  used = used || new Set();
  let skip = 0;
  return html.split(/(<[^>]+>)/).map(part => {
    if (part.startsWith("<")) {
      if (/^<(code|a)[\s>]/.test(part)) skip++;
      else if (/^<\/(code|a)>/.test(part)) skip = Math.max(0, skip - 1);
      return part;
    }
    if (skip || !part) return part;
    return part.replace(I.rx, (m, ...g) => {
      const t = termAt(I, g);
      if (!t || used.has(t.k)) return m;
      used.add(t.k);
      return `<span class="gw">${gameImg(t)}${m}</span>`;
    });
  }).join("");
}

/* первая иконка блока → отдельно (для плитки или значка раздела), в тексте остаётся само слово */
function pullIcon(html) {
  const m = html.match(/<span class="gw">(<img [^>]+>)([^<]*)<\/span>/);
  return m ? [m[1].replace('class="gic', 'class="gic big'), html.replace(m[0], m[2])] : [null, html];
}

/* какие термины встречаются в тексте и сколько раз */
function termStats(text) {
  const I = iconRx();
  if (!I) return [];
  const cnt = new Map();
  for (const mm of String(text).replace(/`[^`]*`/g, " ").matchAll(I.rx)) {
    const t = termAt(I, mm.slice(1));
    if (!t) continue;
    const c = cnt.get(t.k) || { t, n: 0, first: mm.index };
    c.n++;
    cnt.set(t.k, c);
  }
  return [...cnt.values()];
}

/* главная иконка гайда: <!-- icon: Название --> → термин из заголовка → самый частый термин текста */
function guideIcon(g) {
  if (g._ic !== undefined) return g._ic;
  const I = iconRx();
  let t = null;
  if (I) {
    const meta = (g.md.match(/^<!--\s*icon:\s*(.+?)\s*-->/m) || [])[1];
    if (meta) t = I.T.find(x => norm(x.t) === norm(meta)) || (termStats(meta)[0] || {}).t || null;
    if (!t) t = (termStats(g.title).sort((a, b) => a.first - b.first)[0] || {}).t || null;
    if (!t) t = (termStats(g.md).sort((a, b) => b.n - a.n)[0] || {}).t || null;
  }
  return (g._ic = t);
}

/* ---------- разбор Markdown на блоки ---------- */
function mdBlocks(md) {
  const lines = md.replace(/\r/g, "").split("\n");
  const out = [];
  let i = 0;
  const cells = r => r.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim());
  while (i < lines.length) {
    const ln = lines[i];
    if (!ln.trim() || /^\s*<!--.*-->\s*$/.test(ln)) { i++; continue; }
    let m;
    if ((m = ln.match(/^(#{1,4})\s+(.*)$/))) { out.push({ k: "h", lv: m[1].length, s: m[2] }); i++; continue; }
    if (/^\s*\|/.test(ln)) {
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(lines[i++]);
      out.push({ k: "table", head: cells(rows[0]), body: rows.slice(1).filter(r => !/^\s*\|?\s*:?-{2,}/.test(r)).map(cells) });
      continue;
    }
    if (/^\s*>/.test(ln)) {
      const q = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ""));
      out.push({ k: "quote", s: q.join(" ").trim() });
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(ln)) {
      const ordered = /^\s*\d+\./.test(ln);
      const itemRe = ordered ? /^\s*\d+\.\s+/ : /^\s*[-*]\s+/;
      const items = [];
      while (i < lines.length && itemRe.test(lines[i])) {
        let item = lines[i++].replace(/^\s*([-*]|\d+\.)\s+/, "");
        // строка с отступом сразу под пунктом — продолжение этого пункта (перенос длинного текста)
        while (i < lines.length && /^\s+\S/.test(lines[i]) && !/^\s*([-*]|\d+\.)\s+|^\s*[|>]/.test(lines[i])) item += " " + lines[i++].trim();
        items.push(item);
      }
      out.push({ k: "list", ordered, items });
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\s*\||\s*>|\s*([-*]|\d+\.)\s|\s*<!--)/.test(lines[i])) para.push(lines[i++]);
    out.push({ k: "p", s: para.join(" ") });
  }
  return out;
}

/* ---------- блоки → HTML ---------- */
const BOLD_LEAD = /^\*\*([^*]+)\*\*\s*[:—–-]?\s*/;
const KEY_SEC = /^(коротко|главное|кратко|вкратце|самое главное|итог)/i;

function tilesHtml(items) {
  const avg = items.reduce((s, x) => s + x.length, 0) / items.length;
  return `<div class="tiles${avg > 190 ? " one" : ""}">` + items.map(x => {
    const m = x.match(BOLD_LEAD);
    const head = m ? m[1].replace(/[.:]\s*$/, "") : "";
    // «**Военный Дух** — ходит в марше» → заголовок плитки + «Ходит в марше»
    const rest = m ? x.slice(m[0].length).replace(/^[а-яёa-z]/, c => c.toUpperCase()) : x;
    const used = new Set();
    let h = iconize(mdInline(head), used), r = iconize(mdInline(rest), used), ic;
    [ic, h] = pullIcon(h);
    if (!ic) [ic, r] = pullIcon(r);
    return `<div class="tl"><span class="tl-ic${ic ? "" : " none"}">${ic || icon("spark")}</span>
      <div class="tl-b">${head ? `<b class="tl-h">${h}</b>` : ""}${r ? `<span class="tl-t">${r}</span>` : ""}</div></div>`;
  }).join("") + "</div>";
}

function listHtml(b, key) {
  if (b.ordered)
    return `<ol class="steps">${b.items.map((x, i) => `<li><span class="sn">${i + 1}</span><div>${iconize(mdInline(x))}</div></li>`).join("")}</ol>`;
  if (key) return `<ul class="checks">${b.items.map(x => `<li>${icon("check")}<div>${iconize(mdInline(x))}</div></li>`).join("")}</ul>`;
  if (b.items.length >= 2 && b.items.filter(x => BOLD_LEAD.test(x)).length / b.items.length >= 0.6) return tilesHtml(b.items);
  return `<ul class="dots">${b.items.map(x => `<li>${iconize(mdInline(x))}</li>`).join("")}</ul>`;
}

function quoteHtml(s) {
  let kind = "info", m;
  if ((m = s.match(/^\[!(tip|warn|info|src)\]\s*/i))) { kind = m[1].toLowerCase(); s = s.slice(m[0].length); }
  else if (/^(по опыту|по правилам|по таблицам|по текстам|по ролик|по данным|по цифрам|пересказ|источник|данные|сверено)/i.test(s)) kind = "src";
  else if (/^\**(важно|внимание|осторожно)/i.test(s)) kind = "warn";
  else if (/^\**(совет|мой совет|лайфхак)/i.test(s)) kind = "tip";
  if (kind === "src") return `<p class="src">${icon("info")}<span>${mdInline(s)}</span></p>`;
  return `<div class="callout ${kind}">${icon({ tip: "bulb", warn: "warn", info: "bulb" }[kind])}<div>${iconize(mdInline(s))}</div></div>`;
}

function tableHtml(b) {
  const n = b.body.length, clip = n > 10;
  return `<div class="tbl-wrap${clip ? " clip" : ""}"><table><thead><tr>${b.head.map(c => `<th>${iconize(mdInline(c))}</th>`).join("")}</tr></thead><tbody>`
    + b.body.map(r => `<tr>${r.map(c => `<td>${iconize(mdInline(c))}</td>`).join("")}</tr>`).join("")
    + `</tbody></table></div>${clip ? `<button type="button" class="btn s more-rows">${icon("down")}Показать всю таблицу (${n})</button>` : ""}`;
}

function blockHtml(b, key) {
  if (b.k === "h") return `<h3>${iconize(mdInline(b.s))}</h3>`;
  if (b.k === "p") return `<p>${iconize(mdInline(b.s))}</p>`;
  if (b.k === "quote") return quoteHtml(b.s);
  if (b.k === "table") return tableHtml(b);
  return listHtml(b, key);
}

/* весь гайд: { title, lead, pre, secs:[{title, html, key, badge}] } */
function guideParts(g) {
  const blocks = mdBlocks(g.md);
  const pre = [], secs = [];
  let title = g.title, cur = null;
  for (const b of blocks) {
    if (b.k === "h" && b.lv === 1) { title = b.s; continue; }
    if (b.k === "h" && b.lv === 2) { cur = { title: b.s, blocks: [] }; secs.push(cur); continue; }
    (cur ? cur.blocks : pre).push(b);
  }
  const li = pre.findIndex(b => b.k === "p");
  const lead = li >= 0 ? pre.splice(li, 1)[0].s : "";
  secs.forEach(s => { s.key = KEY_SEC.test(s.title); });
  secs.sort((a, b) => b.key - a.key);  // «Коротко» — всегда первым, даже если в тексте он в конце
  let n = 0;
  secs.forEach(s => {
    let [ic, h] = pullIcon(iconize(mdInline(s.title)));
    s.head = h;
    s.badge = s.key ? icon("star") : ic || `<b>${++n}</b>`;
    if (!s.key && ic) n++;
    s.html = s.blocks.map(b => blockHtml(b, s.key)).join("\n");
  });
  return { title, lead, pre: pre.map(b => blockHtml(b, false)).join("\n"), secs };
}

/* Совместимость: простой рендер Markdown одним куском (используют подсказки других страниц). */
function mdRender(md) {
  return mdBlocks(md).map(b => b.k === "h" ? `<h${Math.min(b.lv, 3)}>${iconize(mdInline(b.s))}</h${Math.min(b.lv, 3)}>` : blockHtml(b, false)).join("\n");
}

/* Открыть гайд из другой страницы (кнопка «Гайд» в событиях): slug гайда и, если есть, раздел. */
let GUIDE_OPEN = null, GUIDE_PENDING = null;
function gotoGuide(slug, sec) {
  if (GUIDE_OPEN) { location.hash = "guides"; setTimeout(() => GUIDE_OPEN(slug, sec), 60); }
  else { GUIDE_PENDING = { slug, sec }; location.hash = "guides"; }
}

const plainText = md => md.replace(/<!--.*?-->/g, "").replace(/[*`_]|\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\s+/g, " ");

PAGES.guides = {
  init() {
    const body = $("#guidesBody");
    const G = DATA.guides;
    if (!G.length) {
      body.innerHTML = `<div class="card md">
        <h2>Гайды скоро появятся</h2>
        <p class="hint">Для редакторов сайта: положите файлы <code>.md</code> в папку <code>guides/</code>
          (подпапка = раздел, первая строка <code>#&nbsp;Заголовок</code>) и запустите <code>python build_data.py</code>.
          Подробности — в <code>guides/README.md</code>.</p>
      </div>`;
      return;
    }
    // высота липкой шапки — для липкого оглавления и прокрутки к разделам
    const setHdr = () => { const h = $(".top"); if (h) document.documentElement.style.setProperty("--hdr", h.offsetHeight + "px"); };
    setHdr();
    window.addEventListener("resize", setHdr);
    const secOf = g => g.section || "Общее";
    const sections = {};
    G.forEach((g, i) => { (sections[secOf(g)] = sections[secOf(g)] || []).push(i); });
    const secIcon = s => ICON_MAP.section[s] || "book";
    // обложки разделов (свой арт, img/art-cat-*.jpg)
    const SEC_ART = { "Новичкам": "newbie", "Развитие": "dev", "События": "events", "Война": "war", "Режимы": "modes" };
    const secArt = s => (SEC_ART[s] ? `img/art-cat-${SEC_ART[s]}.jpg` : "");
    const secThumb = s => (secArt(s) ? `<img class="cthumb" src="${secArt(s)}" alt="" loading="lazy">` : icon(secIcon(s)));
    // аннотация: первый абзац после заголовка, без разметки
    const excerpt = md => plainText(md.replace(/\r/g, "").split(/\n\s*\n/).map(p => p.trim())
      .find(p => p && !/^(#|\||>|[-*]\s|\d+\.|<!--)/.test(p)) || "");
    const minutes = md => Math.max(1, Math.round(plainText(md).split(/\s+/).length / 170));
    const nSecs = md => (md.match(/^## /gm) || []).length;
    const gIcon = (g, cls) => { const t = guideIcon(g); return t ? gameImg(t, cls) : icon(secIcon(secOf(g))); };
    let filter = store("guideSec") || "";
    if (filter && !sections[filter]) filter = "";

    function card(i) {
      const g = G[i], t = guideIcon(g);
      return `<button type="button" class="gcard" data-i="${i}">
        ${t ? `<img class="gbg" src="${t.src}" alt="" loading="lazy">` : icon(secIcon(secOf(g)), "gi")}
        <span class="gch">${gIcon(g)}</span>
        <span class="gt">${esc(g.title)}</span>
        <span class="ge">${esc(excerpt(g.md))}</span>
        <span class="gm">${icon("clock")}${minutes(g.md)} мин<span class="dot"></span>${nSecs(g.md)} разд.</span></button>`;
    }

    function index(q) {
      q = norm(q || "").trim();
      const blocks = Object.entries(sections).filter(([s]) => !filter || s === filter).map(([s, idx]) => {
        const list = idx.filter(i => !q || norm(G[i].title + " " + G[i].md).includes(q));
        if (!list.length) return "";
        return `<section class="gsec"><h2 class="gsec-h${secArt(s) ? " art" : ""}">${secArt(s) ? `<img class="sec-art" src="${secArt(s)}" alt="" loading="lazy">` : ""}<span class="badge">${icon(secIcon(s))}</span>${esc(s)}
          <small>${list.length}</small></h2><div class="gcards">${list.map(card).join("")}</div></section>`;
      }).join("");
      $("#gList").innerHTML = blocks || `<p class="empty">Ничего не найдено</p>`;
    }

    function showIndex() {
      const chips = [["", "Все", "book", G.length], ...Object.keys(sections).map(s => [s, s, secIcon(s), sections[s].length])];
      body.innerHTML = `<div class="gtools"><input type="search" id="gQ" placeholder="Поиск по гайдам: обсидиан, яшма, ускорения…"></div>
        <div class="gfilter" role="tablist">${chips.map(([v, l, ic, n]) =>
          `<button type="button" role="tab" data-sec="${esc(v)}" aria-selected="${v === filter}">${v ? secThumb(v) : icon(ic)}${esc(l)}<small>${n}</small></button>`).join("")}</div>
        <div id="gList"></div>`;
      $("#gQ").oninput = e => index(e.target.value);
      $(".gfilter").onclick = e => {
        const b = e.target.closest("[data-sec]");
        if (!b) return;
        filter = b.dataset.sec;
        store("guideSec", filter);
        $$(".gfilter button").forEach(x => x.setAttribute("aria-selected", x === b));
        index($("#gQ").value);
      };
      $("#gList").onclick = e => { const b = e.target.closest("[data-i]"); if (b) open(+b.dataset.i); };
      index("");
    }

    let spy = null;
    function open(i) {
      const g = G[i], s = secOf(g), P = guideParts(g);
      store("guide", g.slug);
      const keyIcons = termStats(g.md).filter(x => x.n >= 2 && (!guideIcon(g) || x.t.k !== guideIcon(g).k))
        .sort((a, b) => b.n - a.n).slice(0, 6);
      const secBtn = (x, j) => `<button type="button" data-s="${j}"><span class="ob">${x.badge}</span><span>${x.head}</span></button>`;
      const prev = G[i - 1], next = G[i + 1];
      const pn = (j, dir) => G[j] ? `<button type="button" class="pn-b ${dir}" data-i="${j}">
          <span class="pn-l">${dir === "prev" ? `${icon("back")}Назад` : `Дальше${icon("arrow")}`}</span>
          <span class="pn-t">${gIcon(G[j])}${esc(G[j].title)}</span></button>` : "<span></span>";
      body.innerHTML = `<div class="gtools"><button class="btn" id="gBack">${icon("back")}Все гайды</button>
          <span class="eyebrow">${icon(secIcon(s))}${esc(s)}</span></div>
        <div class="reader">
          <article class="guide md">
            <header class="ghero">${secArt(s) ? `<img class="gh-art" src="${secArt(s)}" alt="">` : ""}
              <div class="gh-ic">${gIcon(g, "big")}</div>
              <div class="gh-b">
                <h1>${mdInline(P.title)}</h1>
                ${P.lead ? `<p class="gh-lead">${iconize(mdInline(P.lead))}</p>` : ""}
                <div class="gh-meta"><span>${icon("clock")}${minutes(g.md)} мин чтения</span><span>${icon("book")}${P.secs.length} разделов</span></div>
              </div>
              ${keyIcons.length ? `<div class="kicons"><span class="kl">В гайде</span>${keyIcons.map(x =>
                `<span class="kc">${gameImg(x.t)}${esc(x.t.t)}</span>`).join("")}</div>` : ""}
            </header>
            ${P.secs.length > 2 ? `<nav class="otoc-m" aria-label="Разделы гайда">${P.secs.map(secBtn).join("")}</nav>` : ""}
            ${P.pre ? `<section class="gs">${P.pre}</section>` : ""}
            ${P.secs.map((x, j) => `<section class="gs${x.key ? " key" : ""}" id="gs-${j}">
              <h2><span class="sb">${x.badge}</span><span>${x.head}</span></h2>${x.html}</section>`).join("\n")}
            <nav class="pn">${pn(i - 1, "prev")}${pn(i + 1, "next")}</nav>
          </article>
          <aside class="gside">
            ${P.secs.length > 1 ? `<div class="card otoc"><div class="sec">На странице</div><nav id="gOtoc">${P.secs.map(secBtn).join("")}</nav></div>` : ""}
            <div class="card toc"><div class="sec">${icon(secIcon(s))}${esc(s)}</div>
              <div id="gToc">${sections[s].map(j => `<button type="button" data-i="${j}" aria-current="${j === i}">${gIcon(G[j])}<span>${esc(G[j].title)}</span></button>`).join("")}</div>
            </div>
          </aside>
        </div>`;
      $("#gBack").onclick = showIndex;
      const goGuide = e => { const b = e.target.closest("[data-i]"); if (b) open(+b.dataset.i); };
      $("#gToc").onclick = goGuide;
      $(".pn").onclick = goGuide;
      const goSec = e => {
        const b = e.target.closest("[data-s]");
        if (b) $("#gs-" + b.dataset.s).scrollIntoView({ behavior: "smooth", block: "start" });
      };
      $$(".otoc-m, #gOtoc").forEach(n => { n.onclick = goSec; });
      $(".guide").addEventListener("click", e => {
        const b = e.target.closest(".more-rows");
        if (!b) return;
        b.previousElementSibling.classList.remove("clip");
        b.remove();
      });
      // подсветка текущего раздела в оглавлении
      if (spy) spy.disconnect();
      if ("IntersectionObserver" in window && P.secs.length > 1) {
        spy = new IntersectionObserver(es => {
          es.filter(e => e.isIntersecting).forEach(e => {
            const j = e.target.id.slice(3);
            $$("#gOtoc [data-s], .otoc-m [data-s]").forEach(b => b.setAttribute("aria-current", b.dataset.s === j));
          });
        }, { rootMargin: "-20% 0px -70% 0px" });
        $$(".gs[id]").forEach(n => spy.observe(n));
      }
      $("#page-guides").scrollIntoView({ behavior: "smooth", block: "start" });
    }

    GUIDE_OPEN = (slug, sec) => {
      const i = G.findIndex(g => g.slug === slug);
      if (i < 0) return;
      open(i);
      if (!sec) return;
      const want = norm(sec);
      const h = $$(".guide .gs[id] > h2").find(x => norm(x.textContent).includes(want) || want.includes(norm(x.textContent).trim()));
      if (h) setTimeout(() => h.parentElement.scrollIntoView({ behavior: "smooth", block: "start" }), 450);
    };
    showIndex();
    if (GUIDE_PENDING) { const p = GUIDE_PENDING; GUIDE_PENDING = null; setTimeout(() => GUIDE_OPEN(p.slug, p.sec), 60); }
  },
};
