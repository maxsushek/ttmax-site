// Обкладинки статей блогу → public/blog/*-cover.svg
//
// ⚠️ ЧОМУ SVG, А НЕ CANVA. Обкладинка — це ФОН під заголовок: лого й текст малює
// ArticleCover.tsx поверх, із затемненням зліва направо. Тому композиція мусить бути
// порожня ліворуч і насичена праворуч, інакше заголовок ляже на деталі. У растрі,
// намальованому вручну, цю умову легко порушити при першій же правці, а перевіряти
// нікому. Генератор тримає однакове «хромо» (фон, сітка, затемнення) для всіх статей.
//
// ⚠️ ЖОДНИХ ЧИСЕЛ І ПІДПИСІВ усередині. Це декор, а не інфографіка: зашита в картинку
// цифра розійдеться з каталогом і залишиться непоміченою. Для даних є окремі схеми
// (див. gen-spin-speed-chart.md) — вони генеруються з products.ts.
//
// Кожен малюнок повторює логіку СВОЄЇ статті:
//   tenergy-dignics — три пари з ОДНАКОВИМ зсувом (головна теза статті);
//   novachok        — дві траєкторії з однієї точки: контрольована й та, що вилітає;
//   tovshchyna      — чотири розрізи різної товщини під стелею правил ITTF;
//   lypki-tenzorni  — два способи втримати мʼяч: прилипання і продавлювання;
//   versii          — одне джерело, три ОДНАКОВІ основи; підсвічено лише торець ручки.
//   mistse          — план кімнати зверху: стіл і три вкладені зони запасу; підсвічено
//                     «комфортну» зону й запас за торцем і збоку — те, що стаття вчить міряти.
//
// Запуск: node scripts/gen-blog-covers.mjs
import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "blog");

const W = 1400;
const H = 1050;
const ACCENT = "#E8FF47";
const DOT_RING = "#5A6879";
const DOT_CORE = "#9AA6B6";

/** Спільна «рама»: фон, сітка, затемнення ліворуч. Однакова в усіх обкладинках. */
function chrome() {
  const defs = `<defs>
<radialGradient id="bg" cx="20%" cy="10%" r="115%"><stop offset="0%" stop-color="#1B2735"/><stop offset="45%" stop-color="#0F131A"/><stop offset="100%" stop-color="#07090C"/></radialGradient>
<radialGradient id="halo"><stop offset="0%" stop-color="${ACCENT}" stop-opacity="0.42"/><stop offset="55%" stop-color="${ACCENT}" stop-opacity="0.10"/><stop offset="100%" stop-color="${ACCENT}" stop-opacity="0"/></radialGradient>
<linearGradient id="fade" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#07090C" stop-opacity="0.92"/><stop offset="30%" stop-color="#07090C" stop-opacity="0.55"/><stop offset="58%" stop-color="#07090C" stop-opacity="0.10"/><stop offset="100%" stop-color="#07090C" stop-opacity="0"/></linearGradient>
</defs>`;

  const grid = [];
  for (let x = 588; x <= 1218; x += 105) {
    grid.push(`<line x1="${x}" y1="147" x2="${x}" y2="924" stroke="#FFFFFF" stroke-opacity="0.05"/>`);
  }
  for (let y = 209; y <= 831; y += 155.5) {
    const yy = Math.round(y);
    grid.push(`<line x1="504" y1="${yy}" x2="1302" y2="${yy}" stroke="#FFFFFF" stroke-opacity="0.05"/>`);
  }
  return { defs, grid: grid.join("\n"), fade: `<rect width="${W}" height="${H}" fill="url(#fade)"/>` };
}

/**
 * ⚠️ БЕЗПЕЧНА ЗОНА: x 780–1330, y 200–850.
 *
 * Ліворуч від ~760 лягає заголовок (ArticleCover малює його поверх), тому там має бути
 * порожньо. По вертикалі картка обрізає приблизно по 75 px зверху й знизу: у неї
 * співвідношення ~1.56:1, а в SVG 1.33:1, і object-cover ріже саме висоту.
 * Перша версія цих обкладинок цього не врахувала — дуга «новачка» вийшла під заголовком,
 * а лінія столу опинилась на самому краю.
 */
const SAFE = { x0: 780, x1: 1330, y0: 200, y1: 850 };

/** Кулька-«модель»: тьмяне кільце + світле ядро. Той самий елемент, що в обкладинці Zyre. */
const dot = (cx, cy, r, op = 0.42) =>
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${DOT_RING}" fill-opacity="${op}"/>` +
  `<circle cx="${cx}" cy="${cy}" r="${Math.round(r * 0.4)}" fill="${DOT_CORE}" fill-opacity="0.75"/>`;

/** Акцентна кулька — те, на що дивиться стаття. */
const dotAccent = (cx, cy, r) =>
  `<circle cx="${cx}" cy="${cy}" r="${r + 14}" fill="none" stroke="${ACCENT}" stroke-opacity="0.28" stroke-width="1.6"/>` +
  `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${ACCENT}"/>`;

function wrap(body) {
  const c = chrome();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
${c.defs}
<rect width="${W}" height="${H}" fill="url(#bg)"/>
${c.grid}
${c.fade}
${body}
</svg>
`;
}

/* ─── 1. Tenergy → Dignics: три пари, зсув однаковий ─── */
function tenergyDignics() {
  const rows = [340, 525, 710];
  const xFrom = 830;
  const xTo = 1150; // ⚠️ зсув однаковий у всіх рядках — у цьому вся теза статті
  const b = [`<circle cx="${xTo}" cy="${rows[1]}" r="250" fill="url(#halo)"/>`];
  for (const y of rows) {
    b.push(
      `<line x1="${xFrom + 46}" y1="${y}" x2="${xTo - 52}" y2="${y}" stroke="${ACCENT}" stroke-opacity="0.22" stroke-width="1.6" stroke-dasharray="7 9"/>`,
      `<path d="M${xTo - 66} ${y - 9} L${xTo - 52} ${y} L${xTo - 66} ${y + 9}" fill="none" stroke="${ACCENT}" stroke-opacity="0.35" stroke-width="1.8"/>`,
      dot(xFrom, y, 32, 0.55),
      dotAccent(xTo, y, 28),
    );
  }
  return wrap(b.join("\n"));
}

/* ─── 2. Новачок: одна точка старту, дві траєкторії ─── */
function novachok() {
  const table = 790; // лінія столу — усередині безпечної зони, не на самому краю
  const edge = 1235; // правий край столу: повільна дуга падає ДО нього, швидка — за ним
  const x0 = 800;
  const y0 = 655;
  return wrap(
    [
      `<circle cx="1040" cy="470" r="230" fill="url(#halo)"/>`,
      // стіл і сітка — помітніші, ніж у першій версії: інакше не читалось, куди летить мʼяч
      `<line x1="760" y1="${table}" x2="${edge}" y2="${table}" stroke="#FFFFFF" stroke-opacity="0.26" stroke-width="3"/>`,
      `<line x1="1000" y1="${table}" x2="1000" y2="${table - 58}" stroke="#FFFFFF" stroke-opacity="0.26" stroke-width="3"/>`,
      // швидка пласка — проходить над столом і йде за його межу
      `<path d="M${x0} ${y0} Q 1010 ${y0 - 105} ${SAFE.x1 + 20} ${y0 + 45}" fill="none" stroke="${DOT_CORE}" stroke-opacity="0.45" stroke-width="2.6" stroke-dasharray="10 10"/>`,
      dot(SAFE.x1 + 20, y0 + 45, 18, 0.55),
      // контрольована дуга — лягає на стіл, не долітаючи до краю
      `<path d="M${x0} ${y0} Q 1005 ${y0 - 360} 1170 ${table - 16}" fill="none" stroke="${ACCENT}" stroke-opacity="0.6" stroke-width="3"/>`,
      dotAccent(1170, table - 16, 20),
      dot(x0, y0, 24, 0.55),
    ].join("\n"),
  );
}

/* ─── 3. Товщина: чотири розрізи під стелею правил ─── */
function tovshchyna() {
  const base = 800;
  const ceil = 500; // «стеля» 4 мм за правилами ITTF — сумарна товщина покриття
  const top = 52; // топшит однаковий, росте лише губка
  const stacks = [
    { x: 775, sponge: 120 },
    { x: 915, sponge: 158 },
    { x: 1055, sponge: 196 },
    { x: 1195, sponge: 248 - top }, // останній упирається в стелю — це і є MAX
  ];
  const w = 96;
  const b = [`<circle cx="1243" cy="${base - 150}" r="215" fill="url(#halo)"/>`];
  b.push(
    `<line x1="740" y1="${ceil}" x2="${SAFE.x1}" y2="${ceil}" stroke="${ACCENT}" stroke-opacity="0.3" stroke-width="1.8" stroke-dasharray="9 11"/>`,
    `<line x1="740" y1="${base}" x2="${SAFE.x1}" y2="${base}" stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="2"/>`,
  );
  stacks.forEach((s, i) => {
    const last = i === stacks.length - 1;
    const spongeY = base - s.sponge;
    const topY = spongeY - top;
    b.push(
      `<rect x="${s.x}" y="${spongeY}" width="${w}" height="${s.sponge}" rx="4" fill="${DOT_RING}" fill-opacity="${last ? 0.5 : 0.36}"/>`,
      `<rect x="${s.x}" y="${topY}" width="${w}" height="${top}" rx="4" fill="${last ? ACCENT : DOT_CORE}" fill-opacity="${last ? 0.85 : 0.5}"/>`,
    );
  });
  return wrap(b.join("\n"));
}

/* ─── 4. Липкі проти тензорних: два способи втримати мʼяч ─── */
function lypkiTenzorni() {
  const y = 600;
  const r = 44;
  const aX = 890; // панелі рознесені: у першій версії вони злипались в одну пляму
  const bX = 1200;
  const gap = 17; // просвіт під кулькою, у якому видно «нитки» прилипання
  return wrap(
    [
      // ⚠️ ореол ЗБОКУ від обох панелей. Коли він стояв за правою кулькою, акцентна
      // куля на акцентному світлі зливалась у пляму, і лінія прогину — головна деталь
      // правої панелі — була не видна взагалі.
      `<circle cx="1180" cy="360" r="200" fill="url(#halo)"/>`,
      // ⚠️ МʼЯЧ В ОБОХ ПАНЕЛЯХ ОДНАКОВИЙ — у цьому вся думка малюнка: тіло те саме,
      // різниться лише спосіб його втримати. Тому акцентом підсвічено не кульку,
      // а механізм: нитки прилипання ліворуч і прогин поверхні праворуч.
      // ЛІВОРУЧ: прилипання — поверхня пласка, мʼяч тримається зчепленням
      `<line x1="${aX - 118}" y1="${y}" x2="${aX + 118}" y2="${y}" stroke="${DOT_CORE}" stroke-opacity="0.55" stroke-width="3.5"/>`,
      ...[-24, -8, 8, 24].map(
        (dx) =>
          `<line x1="${aX + dx}" y1="${y - gap}" x2="${aX + dx}" y2="${y}" stroke="${ACCENT}" stroke-opacity="0.75" stroke-width="2.6"/>`,
      ),
      dot(aX, y - gap - r, r, 0.6),
      // ПРАВОРУЧ: продавлювання — поверхня прогинається, мʼяч тоне в лунці
      `<path d="M${bX - 128} ${y} Q ${bX - 74} ${y} ${bX - 52} ${y + 22} Q ${bX} ${y + 74} ${bX + 52} ${y + 22} Q ${bX + 74} ${y} ${bX + 128} ${y}" fill="none" stroke="${ACCENT}" stroke-opacity="0.85" stroke-width="4"/>`,
      dot(bX, y + 16, r, 0.6),
    ].join("\n"),
  );
}

/* ─── 5. Версії основ: один завод — три ринки ─── */
function versii() {
  // ⚠️ ТРИ СИЛУЕТИ ОДНАКОВІ — у цьому теза статті: японські моделі для всіх ринків
  // сходять з однієї лінії. Акцентом підсвічено лише ТОРЕЦЬ РУЧКИ, бо відмінності
  // (маркування, номер, тиснення J.T.T.A.A.) живуть саме там, а не в самій основі.
  const src = { x: 820, y: 525 };
  const xs = [1010, 1140, 1270];
  const headY = 425;
  const rx = 54;
  const ry = 64;
  const hw = 24; // ширина ручки
  const hTop = headY + ry - 8;
  const hLen = 112;
  const b = [`<circle cx="1140" cy="${headY}" r="235" fill="url(#halo)"/>`];
  for (const x of xs) {
    b.push(
      `<path d="M${src.x + 26} ${src.y} C ${src.x + 120} ${src.y} ${x - 150} ${headY} ${x - rx - 8} ${headY}" fill="none" stroke="${DOT_CORE}" stroke-opacity="0.32" stroke-width="1.8" stroke-dasharray="7 9"/>`,
    );
  }
  for (const x of xs) {
    const endY = hTop + hLen;
    b.push(
      `<ellipse cx="${x}" cy="${headY}" rx="${rx}" ry="${ry}" fill="${DOT_RING}" fill-opacity="0.42" stroke="${DOT_CORE}" stroke-opacity="0.45" stroke-width="1.6"/>`,
      `<rect x="${x - hw / 2}" y="${hTop}" width="${hw}" height="${hLen}" rx="5" fill="${DOT_CORE}" fill-opacity="0.42"/>`,
      `<rect x="${x - hw / 2}" y="${endY - 16}" width="${hw}" height="16" rx="4" fill="${ACCENT}"/>`,
      `<circle cx="${x}" cy="${endY - 8}" r="26" fill="none" stroke="${ACCENT}" stroke-opacity="0.28" stroke-width="1.6"/>`,
    );
  }
  b.push(dot(src.x, src.y, 26, 0.6));
  return wrap(b.join("\n"));
}

/* ─── 6. Місце під стіл: план зверху, стіл і зони запасу ─── */
function mistse() {
  // ⚠️ ПРОПОРЦІЇ ЧЕСНІ (67 px на метр): зони 8×4, 5,5×3 і 4,5×2,5 м навколо столу
  // 2,74×1,525 м — як на схемі в статті. Але БЕЗ ЧИСЕЛ: це фон, цифри живуть у схемі
  // (gen-room-space-diagram.mjs) і в таблиці статті.
  const cx = 1055;
  const cy = 525;
  const k = 67;
  const rect = (l, w, attrs) =>
    `<rect x="${(cx - (l * k) / 2).toFixed(1)}" y="${(cy - (w * k) / 2).toFixed(1)}" width="${(l * k).toFixed(1)}" height="${(w * k).toFixed(1)}" ${attrs}/>`;
  const tw = 2.74 * k;
  const th = 1.525 * k;
  const comfortEnd = cx + (5.5 * k) / 2;
  const comfortSide = cy + (3 * k) / 2;
  return wrap(
    [
      `<circle cx="${cx}" cy="${cy}" r="260" fill="url(#halo)"/>`,
      rect(8, 4, `fill="none" stroke="${DOT_CORE}" stroke-opacity="0.35" stroke-width="2" stroke-dasharray="10 9"`),
      rect(4.5, 2.5, `fill="none" stroke="${DOT_CORE}" stroke-opacity="0.45" stroke-width="1.8" stroke-dasharray="4 7"`),
      rect(5.5, 3, `fill="none" stroke="${ACCENT}" stroke-opacity="0.85" stroke-width="3"`),
      rect(2.74, 1.525, `rx="3" fill="${DOT_RING}" fill-opacity="0.55" stroke="#FFFFFF" stroke-opacity="0.55" stroke-width="2"`),
      `<line x1="${cx - tw / 2}" y1="${cy}" x2="${cx + tw / 2}" y2="${cy}" stroke="#FFFFFF" stroke-opacity="0.3" stroke-width="1.4"/>`,
      `<line x1="${cx}" y1="${cy - th / 2 - 10}" x2="${cx}" y2="${cy + th / 2 + 10}" stroke="#FFFFFF" stroke-opacity="0.75" stroke-width="3"/>`,
      // запас за торцем і збоку — механізм, якого стосується стаття
      `<line x1="${cx + tw / 2 + 6}" y1="${cy - 22}" x2="${comfortEnd - 6}" y2="${cy - 22}" stroke="${ACCENT}" stroke-opacity="0.8" stroke-width="2.2"/>`,
      `<line x1="${cx + 60}" y1="${cy + th / 2 + 6}" x2="${cx + 60}" y2="${comfortSide - 6}" stroke="${ACCENT}" stroke-opacity="0.8" stroke-width="2.2"/>`,
      dotAccent(cx + tw / 2 - 30, cy - th / 4, 9),
    ].join("\n"),
  );
}

/* ─── 7. Інвентар профі: вітрина ракеток, більшість — на ALC ─── */
function profi() {
  // ⚠️ ВІТРИНА 4×2: стаття — енциклопедія сетапів гравців. Акцентний обідок у більшості
  // ракеток — головний висновок (переважна більшість чинних гравців Butterfly грає на ALC);
  // дві тьмяні — меншість на ZLC і спецзамовленнях. Пропорція образна, БЕЗ ЧИСЕЛ.
  const xs = [850, 1000, 1150, 1290];
  const ys = [360, 640];
  const rx = 48;
  const ry = 58;
  const hw = 20;
  const hLen = 88;
  const dim = new Set(["1-0", "3-1"]); // які дві ракетки «не ALC»
  const b = [`<circle cx="1070" cy="500" r="290" fill="url(#halo)"/>`];
  ys.forEach((y, row) => {
    b.push(`<line x1="790" y1="${y + ry + hLen + 14}" x2="${SAFE.x1 + 10}" y2="${y + ry + hLen + 14}" stroke="#FFFFFF" stroke-opacity="0.12" stroke-width="2"/>`);
    xs.forEach((x, col) => {
      const off = dim.has(`${col}-${row}`);
      b.push(
        `<rect x="${x - hw / 2}" y="${y + ry - 8}" width="${hw}" height="${hLen}" rx="5" fill="${DOT_CORE}" fill-opacity="0.4"/>`,
        `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${DOT_RING}" fill-opacity="${off ? 0.35 : 0.5}"/>`,
        `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="none" stroke="${off ? DOT_CORE : ACCENT}" stroke-opacity="${off ? 0.35 : 0.8}" stroke-width="${off ? 1.6 : 3}"/>`,
      );
    });
  });
  return wrap(b.join("\n"));
}

/* ─── 8. Зняті з виробництва основи: вітрина з порожніми місцями ─── */
function znyati() {
  // ⚠️ ТА САМА ВІТРИНА 4×2, ЩО Й У «ІНВЕНТАРІ ПРОФІ», АЛЕ МОДЕЛЕЙ УЖЕ НЕМАЄ: більшість місць —
  // пунктирні контури (моделі зникли з лінійки), дві — тьмяні силуети, які ще трапляються в
  // продажу, і одна акцентна — рідкісний екземпляр, заради якого стаття й читається. БЕЗ ЧИСЕЛ.
  const xs = [850, 1000, 1150, 1290];
  const ys = [360, 640];
  const rx = 48;
  const ry = 58;
  const hw = 20;
  const hLen = 88;
  const ghost = new Set(["0-1", "3-0"]); // ще трапляються в магазинах
  const rare = "2-1"; // акцент
  const b = [`<circle cx="1150" cy="640" r="250" fill="url(#halo)"/>`];
  ys.forEach((y, row) => {
    b.push(`<line x1="790" y1="${y + ry + hLen + 14}" x2="${SAFE.x1 + 10}" y2="${y + ry + hLen + 14}" stroke="#FFFFFF" stroke-opacity="0.12" stroke-width="2"/>`);
    xs.forEach((x, col) => {
      const key = `${col}-${row}`;
      if (key === rare) {
        b.push(
          `<rect x="${x - hw / 2}" y="${y + ry - 8}" width="${hw}" height="${hLen}" rx="5" fill="${DOT_CORE}" fill-opacity="0.55"/>`,
          `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${DOT_RING}" fill-opacity="0.6"/>`,
          `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="none" stroke="${ACCENT}" stroke-opacity="0.95" stroke-width="3.2"/>`,
          `<ellipse cx="${x}" cy="${y}" rx="${rx + 16}" ry="${ry + 16}" fill="none" stroke="${ACCENT}" stroke-opacity="0.25" stroke-width="1.6"/>`,
        );
      } else if (ghost.has(key)) {
        b.push(
          `<rect x="${x - hw / 2}" y="${y + ry - 8}" width="${hw}" height="${hLen}" rx="5" fill="${DOT_CORE}" fill-opacity="0.22"/>`,
          `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${DOT_RING}" fill-opacity="0.28" stroke="${DOT_CORE}" stroke-opacity="0.3" stroke-width="1.6"/>`,
        );
      } else {
        b.push(
          `<rect x="${x - hw / 2}" y="${y + ry - 8}" width="${hw}" height="${hLen}" rx="5" fill="none" stroke="${DOT_CORE}" stroke-opacity="0.28" stroke-width="1.4" stroke-dasharray="5 7"/>`,
          `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="none" stroke="${DOT_CORE}" stroke-opacity="0.32" stroke-width="1.6" stroke-dasharray="7 9"/>`,
        );
      }
    });
  });
  return wrap(b.join("\n"));
}

/* ─── 9. Apolonia ZLC: розріз основи, карбон біля ядра, дві різні накладки ─── */
function apolonia() {
  // ⚠️ ТЕЗА СТАТТІ — INNER-ZLC: два акцентні шари карбону стоять БІЛЯ ЯДРА, а не під
  // поверхнею, і результат залежить від накладок. Тому зверху — товста щільна губка
  // (твердий форхенд), знизу — тонша й «пухка» в крапку (мʼякий бекхенд). Мʼяч торкається
  // саме форхенду. Товщини шарів образні, БЕЗ ЧИСЕЛ.
  const x0 = 810;
  const x1 = 1300;
  const w = x1 - x0;
  const layers = [
    { h: 10, kind: "top" }, // топшит форхенду
    { h: 70, kind: "hard" }, // тверда губка
    { h: 30, kind: "wood" },
    { h: 30, kind: "wood" },
    { h: 8, kind: "carbon" },
    { h: 70, kind: "core" },
    { h: 8, kind: "carbon" },
    { h: 30, kind: "wood" },
    { h: 30, kind: "wood" },
    { h: 52, kind: "soft" }, // мʼяка губка бекхенду
    { h: 10, kind: "top" },
  ];
  let y = 410; // нижче, ніж в інших: угорі праворуч ArticleCover малює логотип
  const b = [`<circle cx="1055" cy="${y + 175}" r="260" fill="url(#halo)"/>`];
  for (const l of layers) {
    const r = (fill, op, extra = "") =>
      `<rect x="${x0}" y="${y}" width="${w}" height="${l.h}" fill="${fill}" fill-opacity="${op}" ${extra}/>`;
    if (l.kind === "top") b.push(r("#FFFFFF", 0.16));
    else if (l.kind === "hard") b.push(r(DOT_RING, 0.7, `stroke="${DOT_CORE}" stroke-opacity="0.35" stroke-width="1.4"`));
    else if (l.kind === "wood") b.push(r(DOT_CORE, 0.2, `stroke="#FFFFFF" stroke-opacity="0.08" stroke-width="1"`));
    else if (l.kind === "core") b.push(r(DOT_CORE, 0.3, `stroke="#FFFFFF" stroke-opacity="0.08" stroke-width="1"`));
    else if (l.kind === "carbon") b.push(r(ACCENT, 0.95));
    else if (l.kind === "soft") {
      b.push(r(DOT_RING, 0.3, `stroke="${DOT_CORE}" stroke-opacity="0.3" stroke-width="1.4" stroke-dasharray="6 8"`));
      for (let cx = x0 + 22; cx < x1 - 10; cx += 34) {
        for (let cy = y + 14; cy < y + l.h - 6; cy += 22) {
          b.push(`<circle cx="${cx + ((cy - y) % 44 === 14 ? 0 : 17)}" cy="${cy}" r="3.2" fill="${DOT_CORE}" fill-opacity="0.35"/>`);
        }
      }
    }
    y += l.h;
  }
  // мʼяч на форхенді й дуга вильоту — вища, ніж «плаский» outer-виліт (тьмяний пунктир)
  const bx = 960;
  const by = 410 - 24;
  b.push(
    `<path d="M${bx} ${by} Q 1110 ${by - 130} 1250 ${by - 20}" fill="none" stroke="${ACCENT}" stroke-opacity="0.65" stroke-width="3"/>`,
    `<path d="M${bx} ${by} Q 1110 ${by - 55} 1250 ${by - 4}" fill="none" stroke="${DOT_CORE}" stroke-opacity="0.35" stroke-width="2.2" stroke-dasharray="9 10"/>`,
    dotAccent(bx, by, 18),
  );
  return wrap(b.join("\n"));
}

/** Стрілка обертання навколо мʼяча: дуга з наконечником; dir = 1 — за годинниковою, -1 — проти. */
function spinArrow(cx, cy, r, dir, color, op = 0.8) {
  const a0 = dir > 0 ? -150 : -30;
  const a1 = dir > 0 ? 60 : 240;
  const pt = (a) => [cx + r * Math.cos((a * Math.PI) / 180), cy + r * Math.sin((a * Math.PI) / 180)];
  const [x0, y0] = pt(a0);
  const [x1, y1] = pt(a1);
  const t = ((a1 + 90 * dir) * Math.PI) / 180; // дотична в кінці
  const hx = Math.cos(t) * 12;
  const hy = Math.sin(t) * 12;
  return (
    `<path d="M${x0.toFixed(1)} ${y0.toFixed(1)} A ${r} ${r} 0 1 ${dir > 0 ? 1 : 0} ${x1.toFixed(1)} ${y1.toFixed(1)}" fill="none" stroke="${color}" stroke-opacity="${op}" stroke-width="2.6"/>` +
    `<path d="M${(x1 - hx - hy * 0.6).toFixed(1)} ${(y1 - hy + hx * 0.6).toFixed(1)} L${x1.toFixed(1)} ${y1.toFixed(1)} L${(x1 - hx + hy * 0.6).toFixed(1)} ${(y1 - hy - hx * 0.6).toFixed(1)}" fill="none" stroke="${color}" stroke-opacity="${op}" stroke-width="2.6"/>`
  );
}

/* ─── 10. Проти шипів: довгі шипи «віддають» ваше ж обертання ─── */
function shypy() {
  // ⚠️ ТЕЗА СТАТТІ: довгі шипи майже не створюють свого обертання, а зберігають чуже. Тому
  // мʼяч, що прилетів із верхнім (тьмяна стрілка), повертається з нижнім (акцентна) — напрям
  // обертання відносно польоту «перевертається». Знизу — ряд високих тонких шипів. БЕЗ ЧИСЕЛ.
  const base = 760;
  const b = [`<circle cx="1060" cy="520" r="260" fill="url(#halo)"/>`];
  b.push(`<rect x="840" y="${base}" width="440" height="22" rx="4" fill="${DOT_RING}" fill-opacity="0.6"/>`);
  for (let x = 856; x <= 1266; x += 22) {
    b.push(`<rect x="${x}" y="${base - 74}" width="8" height="76" rx="3" fill="${DOT_CORE}" fill-opacity="0.55"/>`);
  }
  // приліт: зверху ліворуч униз до шипів
  b.push(`<path d="M830 420 Q 960 470 1040 ${base - 96}" fill="none" stroke="${DOT_CORE}" stroke-opacity="0.45" stroke-width="2.4" stroke-dasharray="9 10"/>`);
  b.push(dot(830, 420, 26, 0.55), spinArrow(830, 420, 44, 1, DOT_CORE, 0.6));
  // відліт: від шипів угору праворуч
  b.push(`<path d="M1060 ${base - 96} Q 1150 480 ${SAFE.x1 - 40} 410" fill="none" stroke="${ACCENT}" stroke-opacity="0.65" stroke-width="3"/>`);
  b.push(dotAccent(SAFE.x1 - 40, 410, 24), spinArrow(SAFE.x1 - 40, 410, 50, -1, ACCENT, 0.85));
  return wrap(b.join("\n"));
}

/* ─── 11. Мʼячі: тренувальні й змагальний ─── */
function myachi() {
  // ⚠️ ТЕЗА СТАТТІ: однакові на вигляд мʼячі різні за класом. Два тьмяні (тренувальні) і один
  // акцентний із трьома зірочками під ним (змагальний 3★) + рівна дуга відскоку. Зірки — фігури, НЕ цифри.
  const y = 560;
  const star = (cx, cy, r) => {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI / 5) * i - Math.PI / 2;
      const rr = i % 2 ? r * 0.45 : r;
      pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`);
    }
    return `<polygon points="${pts.join(" ")}" fill="${ACCENT}"/>`;
  };
  const b = [`<circle cx="1180" cy="${y - 40}" r="250" fill="url(#halo)"/>`];
  b.push(`<line x1="800" y1="${y + 120}" x2="${SAFE.x1}" y2="${y + 120}" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="3"/>`);
  b.push(dot(880, y, 46, 0.5), dot(1020, y, 46, 0.5));
  b.push(`<path d="M1180 ${y + 60} Q 1230 ${y - 230} 1290 ${y + 110}" fill="none" stroke="${ACCENT}" stroke-opacity="0.35" stroke-width="2.4" stroke-dasharray="8 9"/>`);
  b.push(dotAccent(1180, y, 50));
  b.push(star(1144, y + 90, 13), star(1180, y + 90, 13), star(1216, y + 90, 13));
  return wrap(b.join("\n"));
}

/* ─── 12. Прийом подачі: прочитати обертання — підібрати кут ракетки ─── */
function pryimaty() {
  // ⚠️ ТЕЗА СТАТТІ: спершу читаємо обертання (три мʼячі з різними стрілками: нижнє, бокове,
  // верхнє), потім відповідаємо кутом ракетки. Акцент — мʼяч, який «прочитали», і відповідний
  // нахил ракетки праворуч. БЕЗ ЧИСЕЛ.
  const b = [`<circle cx="1120" cy="520" r="260" fill="url(#halo)"/>`];
  const balls = [
    { x: 860, y: 330, dir: -1 },
    { x: 860, y: 520, dir: 1 },
    { x: 860, y: 710, dir: -1, accent: true },
  ];
  for (const k of balls) {
    if (k.accent) b.push(dotAccent(k.x, k.y, 24), spinArrow(k.x, k.y, 44, k.dir, ACCENT, 0.9));
    else b.push(dot(k.x, k.y, 24, 0.5), spinArrow(k.x, k.y, 44, k.dir, DOT_CORE, 0.5));
  }
  // лінія «прочитали → відповіли»
  b.push(`<path d="M910 710 Q 1040 640 1150 560" fill="none" stroke="${ACCENT}" stroke-opacity="0.55" stroke-width="2.6" stroke-dasharray="9 9"/>`);
  // ракетка під кутом: лопать + ручка
  b.push(
    `<g transform="rotate(-28 1200 520)">` +
      `<ellipse cx="1200" cy="480" rx="62" ry="74" fill="${DOT_RING}" fill-opacity="0.6" stroke="${ACCENT}" stroke-opacity="0.9" stroke-width="3"/>` +
      `<rect x="1188" y="548" width="24" height="96" rx="6" fill="${DOT_CORE}" fill-opacity="0.5"/>` +
      `</g>`,
  );
  return wrap(b.join("\n"));
}

/* ─── 13. Таблиця накладок: рядки таблиці-«смужки» різної довжини ─── */
function tablytsiaNakladok() {
  // ⚠️ ТЕЗА СТАТТІ: усі моделі в одній таблиці, кожна — рядок із «шкалою». Довжини смужок —
  // декор (не дані), щоб не зашивати в картинку числа, які розійдуться з каталогом.
  // Акцентний рядок — той, що найдовший: «знайти свою модель у таблиці».
  const b = [`<circle cx="1120" cy="520" r="270" fill="url(#halo)"/>`];
  const lens = [0.62, 0.78, 0.55, 1, 0.7, 0.46, 0.84, 0.6];
  const x0 = 860;
  const full = SAFE.x1 - 40 - x0;
  lens.forEach((k, i) => {
    const y = 270 + i * 72;
    const accent = k === 1;
    b.push(
      accent ? dotAccent(810, y, 14) : dot(810, y, 14, 0.5),
      `<rect x="${x0}" y="${y - 9}" width="${full}" height="18" rx="9" fill="#FFFFFF" fill-opacity="0.05"/>`,
      `<rect x="${x0}" y="${y - 9}" width="${Math.round(full * k)}" height="18" rx="9" fill="${accent ? ACCENT : DOT_RING}" fill-opacity="${accent ? 0.9 : 0.55}"/>`,
    );
  });
  return wrap(b.join("\n"));
}

/* ─── 14. Таблиця основ: розрізи основ — шари дерева й волокна ─── */
function tablytsiaOsnov() {
  // ⚠️ ТЕЗА СТАТТІ: основи відрізняються складом шарів (дерево, волокно ззовні чи біля ядра)
  // і товщиною. Пʼять «торців» поруч; волокно — тонкі світлі шари, в акцентній — підсвічене.
  const b = [`<circle cx="1110" cy="540" r="270" fill="url(#halo)"/>`];
  const blades = [
    { x: 800, layers: ["w", "w", "w", "w", "w"] },
    { x: 905, layers: ["w", "f", "w", "w", "w", "f", "w"] },
    { x: 1010, layers: ["w", "w", "f", "w", "f", "w", "w"], accent: true },
    { x: 1115, layers: ["w", "f", "w", "f", "w"] },
    { x: 1220, layers: ["w", "w", "w", "w", "w", "w", "w"] },
  ];
  const w = 70;
  blades.forEach((bl) => {
    let y = 300;
    for (const l of bl.layers) {
      const h = l === "f" ? 14 : 58;
      const fill = l === "f" ? (bl.accent ? ACCENT : DOT_CORE) : DOT_RING;
      const op = l === "f" ? (bl.accent ? 0.95 : 0.6) : bl.accent ? 0.6 : 0.38;
      b.push(`<rect x="${bl.x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${fill}" fill-opacity="${op}"/>`);
      y += h + 6;
    }
  });
  return wrap(b.join("\n"));
}

/* ─── 15. Подарунок тенісисту: коробка зі стрічкою, мʼяч і ракетка ─── */
function podarunok() {
  const b = [`<circle cx="1080" cy="560" r="280" fill="url(#halo)"/>`];
  const bx = 900;
  const by = 520;
  const bw = 300;
  const bh = 250;
  b.push(
    // коробка й кришка
    `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="10" fill="${DOT_RING}" fill-opacity="0.55"/>`,
    `<rect x="${bx - 18}" y="${by - 56}" width="${bw + 36}" height="62" rx="10" fill="${DOT_RING}" fill-opacity="0.75"/>`,
    // стрічка
    `<rect x="${bx + bw / 2 - 18}" y="${by - 56}" width="36" height="${bh + 56}" fill="${ACCENT}" fill-opacity="0.9"/>`,
    // бант
    `<path d="M${bx + bw / 2} ${by - 56} C ${bx + bw / 2 - 90} ${by - 150}, ${bx + bw / 2 - 120} ${by - 40}, ${bx + bw / 2} ${by - 56} Z" fill="none" stroke="${ACCENT}" stroke-width="5" stroke-opacity="0.9"/>`,
    `<path d="M${bx + bw / 2} ${by - 56} C ${bx + bw / 2 + 90} ${by - 150}, ${bx + bw / 2 + 120} ${by - 40}, ${bx + bw / 2} ${by - 56} Z" fill="none" stroke="${ACCENT}" stroke-width="5" stroke-opacity="0.9"/>`,
  );
  // ракетка, що спирається на коробку, і мʼяч
  b.push(
    `<g transform="rotate(24 1250 470)">` +
      `<ellipse cx="1250" cy="430" rx="58" ry="70" fill="${DOT_RING}" fill-opacity="0.7" stroke="${DOT_CORE}" stroke-opacity="0.6" stroke-width="2"/>` +
      `<rect x="1239" y="494" width="22" height="90" rx="6" fill="${DOT_CORE}" fill-opacity="0.5"/>` +
      `</g>`,
    dotAccent(840, 400, 26),
  );
  return wrap(b.join("\n"));
}

/* ─── 16. Dignics 05 чи 09C: дві дуги з однієї точки ─── */
function dignics0509() {
  // ⚠️ ТЕЗА СТАТТІ: 05 — швидша й пласкіша траєкторія, 09C — вища дуга й більше обертання.
  // Акцент — висока дуга (09C) зі стрілкою обертання; пласка — тьмяна. БЕЗ ЧИСЕЛ.
  const table = 780;
  const x0 = 810;
  const y0 = 650;
  return wrap(
    [
      `<circle cx="1120" cy="470" r="250" fill="url(#halo)"/>`,
      `<line x1="770" y1="${table}" x2="${SAFE.x1}" y2="${table}" stroke="#FFFFFF" stroke-opacity="0.24" stroke-width="3"/>`,
      `<line x1="1010" y1="${table}" x2="1010" y2="${table - 56}" stroke="#FFFFFF" stroke-opacity="0.24" stroke-width="3"/>`,
      `<path d="M${x0} ${y0} Q 1060 ${y0 - 150} 1280 ${table - 14}" fill="none" stroke="${DOT_CORE}" stroke-opacity="0.45" stroke-width="2.6" stroke-dasharray="10 10"/>`,
      dot(1280, table - 14, 18, 0.55),
      `<path d="M${x0} ${y0} Q 990 ${y0 - 430} 1140 ${table - 16}" fill="none" stroke="${ACCENT}" stroke-opacity="0.65" stroke-width="3"/>`,
      dotAccent(1140, table - 16, 20),
      spinArrow(1140, table - 16, 42, -1, ACCENT, 0.85),
      dot(x0, y0, 24, 0.55),
    ].join("\n"),
  );
}

/* ─── 17. Три ALC-основи: однакові цифри, різні ручки ─── */
function alcTrio() {
  // ⚠️ ТЕЗА СТАТТІ: три основи з ОДНАКОВИМИ реакцією й вібрацією — спільна рівна лінія через
  // усі три лопаті; відрізняються деталі (ручка). Акцент — середня. БЕЗ ЧИСЕЛ.
  const b = [`<circle cx="1060" cy="520" r="270" fill="url(#halo)"/>`];
  const xs = [850, 1060, 1270];
  const handles = [
    (x) => `<path d="M${x - 13} 610 L${x - 18} 720 Q ${x} 734 ${x + 18} 720 L${x + 13} 610 Z"`, // FL — розширюється донизу
    (x) => `<rect x="${x - 13}" y="610" width="26" height="112" rx="6"`, // ST — пряма
    (x) => `<path d="M${x - 13} 610 Q ${x - 22} 665 ${x - 14} 720 L${x + 14} 720 Q ${x + 22} 665 ${x + 13} 610 Z"`, // AN — опукла
  ];
  xs.forEach((x, i) => {
    const accent = i === 1;
    b.push(
      `<ellipse cx="${x}" cy="510" rx="78" ry="96" fill="${DOT_RING}" fill-opacity="${accent ? 0.65 : 0.45}"${accent ? ` stroke="${ACCENT}" stroke-opacity="0.9" stroke-width="3"` : ""}/>`,
      `${handles[i](x)} fill="${accent ? ACCENT : DOT_CORE}" fill-opacity="${accent ? 0.85 : 0.5}"/>`,
    );
  });
  b.push(`<line x1="760" y1="470" x2="${SAFE.x1}" y2="470" stroke="${ACCENT}" stroke-opacity="0.45" stroke-width="2" stroke-dasharray="9 9"/>`);
  return wrap(b.join("\n"));
}

/* ─── 18. Удари: траєкторія замаху ракетки, що «зачісує» мʼяч ─── */
function udary() {
  // ⚠️ ТЕЗА СТАТТІ: удар = рух ракетки (дуга замаху знизу вгору-вперед) + контакт, що задає
  // обертання. Пунктир — дуга замаху з трьома «кадрами» ракетки; акцент — мʼяч у точці
  // контакту зі стрілкою верхнього обертання. БЕЗ ЧИСЕЛ.
  const b = [`<circle cx="1080" cy="500" r="260" fill="url(#halo)"/>`];
  b.push(`<path d="M820 760 Q 980 700 1080 520 Q 1150 380 1290 300" fill="none" stroke="${DOT_CORE}" stroke-opacity="0.4" stroke-width="2.4" stroke-dasharray="10 10"/>`);
  const frames = [
    { x: 860, y: 735, r: -60, op: 0.3 },
    { x: 990, y: 640, r: -40, op: 0.45 },
    { x: 1200, y: 360, r: -15, op: 0.35 },
  ];
  for (const f of frames) {
    b.push(
      `<g transform="rotate(${f.r} ${f.x} ${f.y})">` +
        `<ellipse cx="${f.x}" cy="${f.y}" rx="34" ry="44" fill="${DOT_RING}" fill-opacity="${f.op + 0.2}"/>` +
        `<rect x="${f.x - 7}" y="${f.y + 40}" width="14" height="52" rx="4" fill="${DOT_CORE}" fill-opacity="${f.op}"/>` +
        `</g>`,
    );
  }
  b.push(dotAccent(1095, 500, 26), spinArrow(1095, 500, 50, -1, ACCENT, 0.9));
  return wrap(b.join("\n"));
}

/* ─── Хто грає шипами: серед рядів гладких ракеток кілька — шипові ─── */
function khtoShypamy() {
  // ⚠️ ТЕЗА СТАТТІ: у світовому топі шиповики — меншість, але помітна. Сітка однакових
  // ракеток; акцентні (з точками-шипами) — ті, хто грає не як усі. БЕЗ ЧИСЕЛ.
  const special = new Set(["0-2", "1-0", "2-3", "3-1"]);
  const b = [`<circle cx="1055" cy="520" r="290" fill="url(#halo)"/>`];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const x = 850 + col * 136;
      const y = 270 + row * 158;
      const on = special.has(`${row}-${col}`);
      b.push(`<rect x="${x - 7}" y="${y + 44}" width="14" height="46" rx="4" fill="${DOT_CORE}" fill-opacity="${on ? 0.7 : 0.28}"/>`);
      if (!on) {
        b.push(`<ellipse cx="${x}" cy="${y}" rx="40" ry="50" fill="${DOT_RING}" fill-opacity="0.32"/>`);
        continue;
      }
      b.push(`<ellipse cx="${x}" cy="${y}" rx="40" ry="50" fill="${ACCENT}" fill-opacity="0.12" stroke="${ACCENT}" stroke-opacity="0.9" stroke-width="3"/>`);
      for (let py = y - 36; py <= y + 36; py += 12) {
        for (let px = x - 24; px <= x + 24; px += 12) {
          // лише точки, що повністю всередині овалу лопаті
          if (((px - x) / 34) ** 2 + ((py - y) / 43) ** 2 > 1) continue;
          b.push(`<circle cx="${px}" cy="${py}" r="3.4" fill="${ACCENT}" fill-opacity="0.9"/>`);
        }
      }
    }
  }
  return wrap(b.join("\n"));
}

/* ─── 19. Як грати шипами: ракетка з шипами й «переворот» ─── */
function hratyShypamy() {
  // ⚠️ ТЕЗА СТАТТІ: шипи — інструмент власника: одна сторона гладка, друга — шипи, і гравець
  // перевертає ракетку. Лопать: ліва половина — шипи (точки), права — гладка; навколо —
  // кругова стрілка перевороту. Акцент — шипова сторона. БЕЗ ЧИСЕЛ.
  const cx = 1060;
  const cy = 500;
  const b = [`<circle cx="${cx}" cy="${cy}" r="270" fill="url(#halo)"/>`];
  b.push(`<ellipse cx="${cx}" cy="${cy}" rx="120" ry="150" fill="${DOT_RING}" fill-opacity="0.55"/>`);
  b.push(`<clipPath id="half"><rect x="${cx - 120}" y="${cy - 150}" width="120" height="300"/></clipPath>`);
  const dots = [];
  for (let y = cy - 140; y <= cy + 140; y += 22) {
    for (let x = cx - 116; x <= cx - 6; x += 22) {
      // лише точки, що повністю всередині овалу лопаті
      if (((x - cx) / 108) ** 2 + ((y - cy) / 138) ** 2 > 1) continue;
      dots.push(`<circle cx="${x}" cy="${y}" r="5.5" fill="${ACCENT}" fill-opacity="0.85"/>`);
    }
  }
  b.push(`<g clip-path="url(#half)"><ellipse cx="${cx}" cy="${cy}" rx="120" ry="150" fill="${DOT_RING}" fill-opacity="0.2"/>${dots.join("")}</g>`);
  b.push(`<ellipse cx="${cx}" cy="${cy}" rx="120" ry="150" fill="none" stroke="${ACCENT}" stroke-opacity="0.8" stroke-width="3"/>`);
  b.push(`<rect x="${cx - 18}" y="${cy + 146}" width="36" height="120" rx="8" fill="${DOT_CORE}" fill-opacity="0.55"/>`);
  // кругова стрілка перевороту
  b.push(`<path d="M ${cx - 200} ${cy - 40} A 210 210 0 0 1 ${cx + 190} ${cy - 90}" fill="none" stroke="${ACCENT}" stroke-opacity="0.55" stroke-width="3" stroke-dasharray="10 9"/>`);
  b.push(`<path d="M ${cx + 172} ${cy - 112} L ${cx + 192} ${cy - 88} L ${cx + 162} ${cy - 80}" fill="none" stroke="${ACCENT}" stroke-opacity="0.7" stroke-width="3"/>`);
  return wrap(b.join("\n"));
}

/* ─── Рейтинг ФНТУ: рейтинг іде за внесками матчів, вага лише росте ─── */
function reityng() {
  // ⚠️ ТЕЗА СТАТТІ: після кожного матчу рейтинг (лінія) змінюється на внесок — перемоги
  // піднімають, поразка опускає, — а вага (стовпчики) після турніру тільки зростає.
  // Акцент — лінія рейтингу й перемоги; поразка й вага — тьмяні. БЕЗ ЧИСЕЛ.
  const xs = [820, 900, 980, 1060, 1140, 1220, 1300];
  const ys = [700, 640, 585, 612, 520, 455, 360];
  const kind = ["start", "win", "win", "loss", "win", "win", "win"];
  const bars = [20, 34, 48, 58, 72, 86, 100]; // вага накопичується: кожен стовпчик вищий
  const base = 820;
  const b = [`<circle cx="${xs[6]}" cy="${ys[6]}" r="230" fill="url(#halo)"/>`];
  xs.forEach((x, i) => {
    b.push(`<rect x="${x - 13}" y="${base - bars[i]}" width="26" height="${bars[i]}" rx="4" fill="${DOT_RING}" fill-opacity="0.45"/>`);
  });
  b.push(`<line x1="${xs[0] - 30}" y1="${base}" x2="${SAFE.x1}" y2="${base}" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="2"/>`);
  b.push(`<polyline points="${xs.map((x, i) => `${x},${ys[i]}`).join(" ")}" fill="none" stroke="${ACCENT}" stroke-opacity="0.6" stroke-width="3" stroke-linejoin="round"/>`);
  xs.forEach((x, i) => {
    if (i === xs.length - 1) b.push(dotAccent(x, ys[i], 22));
    else if (kind[i] === "win") b.push(`<circle cx="${x}" cy="${ys[i]}" r="11" fill="${ACCENT}" fill-opacity="0.85"/>`);
    else b.push(dot(x, ys[i], 15, 0.6));
  });
  return wrap(b.join("\n"));
}

/* ─── 21. Rozena чи Tenergy 05: той самий темп, різна дуга ─── */
function rozenaTenergy() {
  // ⚠️ ТЕЗА СТАТТІ: у Rozena і Tenergy 05 однакова швидкість — обидві дуги приземляються в ту саму
  // точку, але Tenergy 05 (акцент, з обертанням) іде вище. Tenergy 05 FX — нижча й коротша
  // пунктирна дуга: мʼякша й повільніша. БЕЗ ЧИСЕЛ.
  const table = 780;
  const x0 = 820;
  const y0 = 640;
  const land = 1250;
  return wrap(
    [
      `<circle cx="1080" cy="470" r="250" fill="url(#halo)"/>`,
      `<line x1="770" y1="${table}" x2="${SAFE.x1}" y2="${table}" stroke="#FFFFFF" stroke-opacity="0.24" stroke-width="3"/>`,
      `<line x1="1030" y1="${table}" x2="1030" y2="${table - 56}" stroke="#FFFFFF" stroke-opacity="0.24" stroke-width="3"/>`,
      `<path d="M${x0} ${y0} Q 1010 ${y0 - 170} 1150 ${table - 14}" fill="none" stroke="${DOT_CORE}" stroke-opacity="0.4" stroke-width="2.4" stroke-dasharray="9 10"/>`,
      dot(1150, table - 14, 16, 0.5),
      `<path d="M${x0} ${y0} Q 1040 ${y0 - 330} ${land} ${table - 16}" fill="none" stroke="${DOT_CORE}" stroke-opacity="0.6" stroke-width="2.6"/>`,
      `<path d="M${x0} ${y0} Q 1030 ${y0 - 470} ${land} ${table - 16}" fill="none" stroke="${ACCENT}" stroke-opacity="0.7" stroke-width="3"/>`,
      dotAccent(land, table - 16, 20),
      spinArrow(land, table - 16, 42, -1, ACCENT, 0.85),
      dot(x0, y0, 24, 0.55),
    ].join("\n"),
  );
}

/* ─── 22. ALC чи Super ALC: та сама основа, щільніше волокно — вищий відскок ─── */
function alcSuperAlc() {
  // ⚠️ ТЕЗА СТАТТІ: конструкція однакова (дерево + 2 шари волокна), але в Super ALC волокна
  // більше — щільніше плетіння (акцентне, часта штриховка) і вищий відскок мʼяча (дуга вища).
  // Ліворуч ALC (тьмяне, рідка штриховка), праворуч Super ALC. Усе нижче y≈400: угорі праворуч
  // ArticleCover малює логотип. БЕЗ ЧИСЕЛ.
  const w = 170;
  const top = 620;
  const layers = ["w", "f", "w", "core", "w", "f", "w"];
  const blades = [
    { x: 830, accent: false, step: 18 },
    { x: 1110, accent: true, step: 7 },
  ];
  const b = [`<circle cx="1080" cy="590" r="270" fill="url(#halo)"/>`];
  for (const bl of blades) {
    let y = top;
    for (const l of layers) {
      const h = l === "f" ? 16 : l === "core" ? 56 : 28;
      if (l === "f") {
        const fill = bl.accent ? ACCENT : DOT_CORE;
        b.push(`<rect x="${bl.x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${fill}" fill-opacity="${bl.accent ? 0.9 : 0.5}"/>`);
        // штриховка плетіння: у Super ALC — удвічі-втричі частіша
        for (let x = bl.x + 4; x < bl.x + w - 4; x += bl.step) {
          b.push(
            `<line x1="${x}" y1="${y + h}" x2="${x + 8}" y2="${y}" stroke="${bl.accent ? "#0B0E13" : "#FFFFFF"}" stroke-opacity="${bl.accent ? 0.38 : 0.22}" stroke-width="1.6"/>`,
          );
        }
      } else {
        b.push(
          `<rect x="${bl.x}" y="${y}" width="${w}" height="${h}" rx="2" fill="${DOT_RING}" fill-opacity="${bl.accent ? 0.6 : 0.38}" stroke="#FFFFFF" stroke-opacity="0.06" stroke-width="1"/>`,
        );
      }
      y += h + 4;
    }
  }
  // однаковий політ до основи (пунктир), різний відскок: Super ALC — вища дуга
  const hitL = 915;
  const hitR = 1195;
  const hy = top - 18;
  b.push(
    `<path d="M${hitL - 70} ${hy - 150} L ${hitL} ${hy}" stroke="${DOT_CORE}" stroke-opacity="0.35" stroke-width="2.2" stroke-dasharray="9 10"/>`,
    `<path d="M${hitR - 70} ${hy - 150} L ${hitR} ${hy}" stroke="${DOT_CORE}" stroke-opacity="0.35" stroke-width="2.2" stroke-dasharray="9 10"/>`,
    `<path d="M${hitL} ${hy} Q ${hitL + 45} ${hy - 190} ${hitL + 95} ${hy - 110}" fill="none" stroke="${DOT_CORE}" stroke-opacity="0.55" stroke-width="2.6"/>`,
    dot(hitL + 95, hy - 110, 16, 0.5),
    `<path d="M${hitR} ${hy} Q ${hitR + 50} ${hy - 330} ${hitR + 105} ${hy - 190}" fill="none" stroke="${ACCENT}" stroke-opacity="0.75" stroke-width="3"/>`,
    dotAccent(hitR + 105, hy - 190, 20),
  );
  return wrap(b.join("\n"));
}

const FILES = {
  "khto-hraye-shypamy-cover.svg": khtoShypamy(),
  "alc-chy-super-alc-cover.svg": alcSuperAlc(),
  "rozena-chy-tenergy-05-cover.svg": rozenaTenergy(),
  "reityng-fntu-cover.svg": reityng(),
  "udary-v-nastilnomu-tenisi-cover.svg": udary(),
  "yak-hraty-shypamy-cover.svg": hratyShypamy(),
  "dignics-05-chy-09c-cover.svg": dignics0509(),
  "viscaria-timo-boll-alc-fan-zhendong-alc-cover.svg": alcTrio(),
  "tablytsia-nakladok-butterfly-cover.svg": tablytsiaNakladok(),
  "tablytsia-osnov-butterfly-cover.svg": tablytsiaOsnov(),
  "shcho-podaruvaty-tenisystu-cover.svg": podarunok(),
  "yak-hraty-proty-shypiv-cover.svg": shypy(),
  "yaki-myachi-vybraty-cover.svg": myachi(),
  "yak-pryimaty-podachu-cover.svg": pryimaty(),
  "apolonia-cover.svg": apolonia(),
  "znyati-cover.svg": znyati(),
  "inventar-profi-cover.svg": profi(),
  "tenergy-dignics-cover.svg": tenergyDignics(),
  "novachok-cover.svg": novachok(),
  "tovshchyna-cover.svg": tovshchyna(),
  "lypki-tenzorni-cover.svg": lypkiTenzorni(),
  "versii-cover.svg": versii(),
  "mistse-cover.svg": mistse(),
};

for (const [name, svg] of Object.entries(FILES)) {
  writeFileSync(join(OUT, name), svg);
  console.log(`  ${name.padEnd(30)} ${(svg.length / 1024).toFixed(1)} kb`);
}
