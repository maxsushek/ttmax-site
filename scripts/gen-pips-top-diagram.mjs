// Схема «шипи й анти у світовому топі: жінки топ-100 і чоловіки топ-200» для статті khto-hraye-shypamy
// → public/blog/shypy-top-{ua,ru}.svg
//
// Дані: хто й чим грає — добірка Instagram-спільноти tabletennislounge (грудень 2026), місця — рейтинг
// ITTF/WTT, тиждень 52 2026 року (21.12.2026). Чоловіки після 100-го місця — tabletennis-reference.com,
// що дублює той самий рейтинг. Ті самі імена — у таблицях статті в blog.ts: міняєш тут — міняй і там.
//
// Запуск: node scripts/gen-pips-top-diagram.mjs
import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "blog");

// [місце, прізвище, типи]. fs — короткі на форхенді, bs — короткі на бекхенді,
// bl — довгі (і «середні») на бекхенді, ba — анти на бекхенді.
const WOMEN = [
  [9, "Sato", ["bl"]], [11, "Hashimoto", ["bl"]], [12, "Winter", ["ba"]], [16, "Han Ying", ["bs"]],
  [28, "Kihara", ["bs"]], [35, "Ito", ["bs"]], [36, "Yuan", ["fs"]], [37, "Peng", ["fs", "ba"]],
  [41, "Liu", ["bs"]], [44, "Zhang Mo", ["fs"]], [45, "Zhu Sibing", ["bs"]], [48, "He Zhuojia", ["bl"]],
  [60, "Shan", ["fs"]], [62, "Batra", ["bl"]], [65, "Akula", ["bl"]], [67, "Jee", ["bl"]],
  [69, "Yang Xiaoxin", ["bl"]], [70, "Fu Yu", ["fs"]], [80, "Ghorpade", ["bl"]], [89, "Zarif", ["fs"]],
  [90, "Ho", ["fs"]], [93, "Kaneyoshi", ["fs", "bl"]], [94, "Ojio", ["fs"]], [95, "Sasao", ["bs"]],
  [97, "Das", ["fs"]], [100, "Bhowmick", ["bl"]],
];
const MEN = [
  [41, "Li Tianyang", ["bs"]], [68, "Kang", ["bl"]], [86, "Chen Junsong", ["bs"]], [87, "Wang Yang", ["bs"]],
  [105, "Karlsson", ["fs"]], [116, "Mladenovic", ["ba"]], [134, "Sun Yang", ["bs"]], [143, "Mutti", ["bs"]],
  [147, "Gionis", ["bl"]], [167, "Chua", ["bl"]], [170, "Batix", ["bl"]], [200, "Abbasi", ["bl"]],
];

const BG = "#0E1117";
const CARD = "#161B22";
const GRID = "#212832";
const MUTED = "#8A93A0";
const TEXT = "#F2F4F7";
const ACCENT = "#E8FF47";
const RUBBER = "#D9532B";
const FONT = "Oswald,'Arial Narrow',Arial,sans-serif";

const T = {
  ua: {
    title: "ШИПИ Й АНТИ У СВІТОВОМУ ТОПІ",
    sub: ["Кожна клітинка — місце в рейтингу.", "Кольорова — гравець із шипами або анти."],
    women: "Жінки, місця 1–100",
    men: "Чоловіки, місця 1–100",
    menNote: (n) => `Ще ${n} чоловіків — на місцях 101–200`,
    of: (n) => `${n} зі 100`,
    best: "найвище місце",
    source: "Дані: tabletennislounge; рейтинг ITTF, тиждень 52 (21.12.2026)",
  },
  ru: {
    title: "ШИПЫ И АНТИ В МИРОВОМ ТОПЕ",
    sub: ["Каждая клетка — место в рейтинге.", "Цветная — игрок с шипами или анти."],
    women: "Женщины, места 1–100",
    men: "Мужчины, места 1–100",
    menNote: (n) => `Ещё ${n} мужчин — на местах 101–200`,
    of: (n) => `${n} из 100`,
    best: "высшее место",
    source: "Данные: tabletennislounge; рейтинг ITTF, неделя 52 (21.12.2026)",
  },
};

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const W = 620; // дуже вузьке полотно: на телефоні схема ≈330 px, номери в клітинках мають читатись
const COLS = 20;
const GAP = 4;
const X0 = 40;
const CELL = (W - 2 * X0 - (COLS - 1) * GAP) / COLS;
const PANEL = 104 + 5 * (CELL + GAP);

function panel(y, label, list, color, t, note) {
  const top = list.filter(([r]) => r <= 100);
  const taken = new Set(top.map(([r]) => r));
  const b = [];
  const h = PANEL + (note ? 34 : 0);
  b.push(`<rect x="20" y="${y}" width="${W - 40}" height="${h}" rx="12" fill="${CARD}" stroke="${GRID}"/>`);
  b.push(`<text x="${X0}" y="${y + 38}" fill="${TEXT}" font-size="24" font-weight="700">${esc(label)}</text>`);
  b.push(`<text x="${X0}" y="${y + 66}" fill="${MUTED}" font-size="18">${esc(t.best)}: ${Math.min(...taken)}</text>`);
  b.push(`<text x="${W - X0}" y="${y + 54}" fill="${color}" font-size="36" font-weight="700" text-anchor="end">${esc(t.of(top.length))}</text>`);
  for (let i = 0; i < 100; i++) {
    const on = taken.has(i + 1);
    const cx = X0 + (i % COLS) * (CELL + GAP);
    const cy = y + 86 + Math.floor(i / COLS) * (CELL + GAP);
    b.push(`<rect x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" width="${CELL.toFixed(1)}" height="${CELL.toFixed(1)}" rx="4" fill="${on ? color : GRID}"/>`);
    if (on) {
      b.push(`<text x="${(cx + CELL / 2).toFixed(1)}" y="${(cy + CELL / 2 + 5).toFixed(1)}" fill="${BG}" font-size="14.5" font-weight="700" text-anchor="middle">${i + 1}</text>`);
    }
  }
  if (note) b.push(`<text x="${X0}" y="${(y + h - 18).toFixed(1)}" fill="${MUTED}" font-size="18">${esc(note)}</text>`);
  return { out: b.join("\n"), h };
}

function svg(lang) {
  const t = T[lang];
  const women = panel(132, t.women, WOMEN, ACCENT, t);
  const y2 = 132 + women.h + 16;
  const men = panel(y2, t.men, MEN, RUBBER, t, t.menNote(MEN.filter(([r]) => r > 100).length));
  const H = Math.round(y2 + men.h + 50);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="${FONT}">
<rect width="${W}" height="${H}" fill="${BG}"/>
<text x="20" y="46" fill="${TEXT}" font-size="30" font-weight="700" letter-spacing="1">${esc(t.title)}</text>
${t.sub.map((s, i) => `<text x="20" y="${80 + i * 26}" fill="${MUTED}" font-size="19">${esc(s)}</text>`).join("\n")}
${women.out}
${men.out}
<text x="20" y="${H - 18}" fill="${MUTED}" font-size="14">${esc(t.source)}</text>
<text x="${W - 20}" y="${H - 18}" fill="#39424E" font-size="14" text-anchor="end">ttmax.com.ua</text>
</svg>
`;
}

for (const [name, list] of [["жінки", WOMEN], ["чоловіки", MEN]]) {
  const c = {};
  for (const [, , types] of list) for (const k of types) c[k] = (c[k] ?? 0) + 1;
  console.log(`  ${name}: ${list.length}, топ-100 — ${list.filter(([r]) => r <= 100).length}, топ-20 — ${list.filter(([r]) => r <= 20).length}`, c);
}
for (const lang of ["ua", "ru"]) {
  const out = svg(lang);
  writeFileSync(join(OUT, `shypy-top-${lang}.svg`), out);
  console.log(`  shypy-top-${lang}.svg ${(out.length / 1024).toFixed(1)} kb`);
}
