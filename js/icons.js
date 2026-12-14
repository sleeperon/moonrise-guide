/* Собственный набор иконок (SVG-спрайт). Рисованные с нуля, не из игры.
   Использование: icon("food") → <svg class="ic"><use href="#i-food"></use></svg> */
"use strict";

const ICONS = {
  // ресурсы (двухцветные: заливка через --ic-fill)
  food: '<path d="M12 7c-4.4 0-7 2.9-7 6.6C5 17.6 8.1 21 12 21s7-3.4 7-7.4C19 9.9 16.4 7 12 7z" class="f"/><path d="M12 7c0-1.8.8-3.2 2.4-4M9.5 4.5C10.6 5 11.5 6 12 7c.9-1 2.4-1.6 4-1.4" />',
  wood: '<rect x="3" y="8" width="15" height="9" rx="4.5" class="f"/><ellipse cx="18" cy="12.5" rx="3" ry="4.5"/><path d="M17.2 12.5a.8 1.2 0 1 0 1.6 0a.8 1.2 0 1 0-1.6 0M7 11h5M6 14.5h7"/>',
  steel: '<path d="M4 16l3-7h10l3 7z" class="f"/><path d="M4 16h16v3H4zM7 9l1.5-3h7L17 9"/>',
  fuel: '<path d="M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11z" class="f"/><path d="M9.5 15a2.5 2.5 0 0 0 2.5 2.5"/>',
  // показатели
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  bolt: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6z" class="f"/>',
  star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.9l-5.3 2.7 1-5.8L3.5 9.7l5.9-.9z" class="f"/>',
  // калькуляторы
  hammer: '<path d="M14.5 4.5l5 5-2 2-5-5zM12.5 6.5l-9 9 3 3 9-9"/><path d="M14.5 4.5l1-1 5 5-1 1" />',
  flask: '<path d="M9 3h6M10 3v6L4.8 18.2A1.9 1.9 0 0 0 6.5 21h11a1.9 1.9 0 0 0 1.7-2.8L14 9V3"/><path d="M7 15h10l2.2 3.2A1.9 1.9 0 0 1 17.5 21h-11a1.9 1.9 0 0 1-1.7-2.8z" class="f"/>',
  helmet: '<path d="M4 15a8 8 0 0 1 16 0v3H4z" class="f"/><path d="M12 7v8M8 18v-3h8v3M4 18h16"/>',
  heal: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>',
  hourglass: '<path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9"/><path d="M9 19c.6-1.8 3-2.4 3-4 0 1.6 2.4 2.2 3 4z" class="f"/>',
  scales: '<path d="M12 4v16M8 20h8M5 7h14"/><path d="M5 7l-3 6a3 3 0 0 0 6 0zM19 7l-3 6a3 3 0 0 0 6 0z" class="f"/>',
  // справочник
  crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5z" class="f"/><path d="M5 21h14"/>',
  gem: '<path d="M6 3h12l3 6-9 12L3 9z" class="f"/><path d="M3 9h18M9 3l3 6 3-6M12 9v12"/>',
  castle: '<path d="M4 21V9h3v2h2V9h2v2h2V9h2v2h2V9h3v12z" class="f"/><path d="M10 21v-4a2 2 0 0 1 4 0v4M12 3v4M12 3h3l-1 1.2L15 5.5h-3"/>',
  banner: '<path d="M6 21V3M6 4h12l-3 4.5L18 13H6" class="f"/>',
  // гайды
  book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" class="f"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5M8 7h8M8 10.5h6"/>',
  sprout: '<path d="M12 21v-9"/><path d="M12 12c0-4 3-7 8-7 0 5-3.5 7-8 7zM12 14c0-3.3-2.5-5.5-7-5.5 0 4 2.8 5.5 7 5.5z" class="f"/>',
  tower: '<path d="M7 21V10l-1-5h3v2h2V5h2v2h2V5h3l-1 5v11z" class="f"/><path d="M10 21v-4h4v4M12 2l2 3h-4z"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/><rect x="7" y="13" width="4" height="4" rx="1" class="f"/>',
  swords: '<path d="M4 4l10 10M4 4h4l10 10M4 4v4l10 10M14 18l-2 2M18 14l2-2M20 20l-3-3"/><path d="M20 4L10 14M20 4h-4l-3 3M20 4v4l-3 3M10 14l2 2-2 2-4-4 2-2zM6 18l-2 2" />',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" class="f"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  back: '<path d="M14.5 5l-7 7 7 7"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  down: '<path d="M6 9.5l6 6 6-6"/>',
  check: '<circle cx="12" cy="12" r="9" class="f"/><path d="M8 12.3l2.8 2.7L16.2 9.5"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.2"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z" class="f"/>',
  warn: '<path d="M12 3.5l9.5 16.5h-19z" class="f"/><path d="M12 10v4.5M12 17.2v.2"/>',
  spark: '<path d="M12 3l1.9 6.1L20 11l-6.1 1.9L12 19l-1.9-6.1L4 11l6.1-1.9z" class="f"/>',
  // рода войск
  shield: '<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.9-7.5-9.5V6z" class="f"/><path d="M12 7v10M8 11h8"/>',
  horseshoe: '<path d="M6.5 20V11a5.5 5.5 0 0 1 11 0v9" stroke-width="3.4"/><path d="M4.5 20.5h4M15.5 20.5h4"/><circle cx="6.5" cy="12" r=".6" fill="#0d0f22" stroke="none"/><circle cx="17.5" cy="12" r=".6" fill="#0d0f22" stroke="none"/><circle cx="7.6" cy="8" r=".6" fill="#0d0f22" stroke="none"/><circle cx="16.4" cy="8" r=".6" fill="#0d0f22" stroke="none"/>',
  bow: '<path d="M6 3c7 2 11 8 11 15M6 3v0c-.7 6 3.8 13.4 11 15" class="f"/><path d="M6 3l11 15M4 16l9-9M13 7l1.5-2.5M13 7l2.5-1.5"/>',
  wheel: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.2" class="f"/><path d="M12 3.5v6.3M12 14.2v6.3M3.5 12h6.3M14.2 12h6.3M6 6l4.4 4.4M13.6 13.6L18 18M18 6l-4.4 4.4M10.4 13.6L6 18"/>',
  rook: '<path d="M6 21h12M7 18h10l-1.5-7h-7zM6 4h3v2h2V4h2v2h2V4h3v4l-2 3H8L6 8z" class="f"/>',
};

const ICON_MAP = {
  // ресурсы по ключам данных
  res: { food: "food", wood: "wood", steel: "steel", fuel: "fuel" },
  troop: { "Пехота": "shield", "Наездники": "horseshoe", "Стрелки": "bow", "Транспорт": "wheel", "Особые": "rook" },
  heroClass: { "Пехота": "shield", "Наездник": "horseshoe", "Стрелок": "bow", "Развитие": "sprout" },
  section: { "Новичкам": "sprout", "Развитие": "tower", "События": "calendar", "Война": "swords", "Режимы": "rook", "Общее": "book" },
};

function icon(name, cls) {
  return `<svg class="ic ${cls || ""}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

(function mountSprite() {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true">'
    + Object.entries(ICONS).map(([k, v]) =>
      `<symbol id="i-${k}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${v}</symbol>`).join("")
    + "</svg>";
  document.body.insertAdjacentHTML("afterbegin", svg);
})();
