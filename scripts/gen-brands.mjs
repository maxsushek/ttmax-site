// Генерує src/data/brandDirectoryData.ts — довідник брендів настільного тенісу (/brendy).
//
// Запуск: node scripts/gen-brands.mjs            — свіжі дані з бази обладнання ITTF + знімок
//         node scripts/gen-brands.mjs --offline  — лише зі знімка scripts/brands/ittf.json
//
// Два джерела:
// 1) База обладнання ITTF (https://equipment.ittf.com) — відкритий API, яким користується сам сайт
//    ITTF: зареєстровані бренди з юрособою-власником і схвалені позиції (накладки, мʼячі, столи,
//    сітки). Рахуємо позиції по брендах і зберігаємо компактний знімок з датою — scripts/brands/ittf.json.
// 2) scripts/brands/profiles.json — звірені вручну факти про найбільші бренди (країна, рік
//    заснування, місто, офіційний сайт, Wikidata/Вікіпедія) з посиланням на джерело КОЖНОГО факту.
//    ⚠️ Нічого «з памʼяті»: факт без джерела в profiles.json не потрапляє.
//
// Перевіряє: унікальність slug, обидві мови, що кожна назва ITTF з профілю є в знімку, джерела.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SNAPSHOT = join(ROOT, "scripts/brands/ittf.json");
const PROFILES = join(ROOT, "scripts/brands/profiles.json");
const OUT = join(ROOT, "src/data/brandDirectoryData.ts");
const API = "https://ittf-admin-api.azurewebsites.net/api/";
const offline = process.argv.includes("--offline");

async function getJson(path) {
  const r = await fetch(API + path, { headers: { "User-Agent": "ttmax-brand-directory/1.0" } });
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
  return r.json();
}

/** Усі активні позиції одного типу обладнання (той самий запит, що й таблиця на equipment.ittf.com). */
async function equipment(module) {
  const filter = encodeURIComponent(JSON.stringify([{ name: "IsActive", value: "1" }]));
  const [res] = await getJson(`Equipment_${module}/all_list?limit=9999&skip=0&custom_filter=${filter}`);
  if (!res || Number(res.Count) !== res.rows.length) throw new Error(`${module}: неповна відповідь`);
  return res.rows;
}

async function fetchSnapshot() {
  const [brands, coverings, balls, tables, nets] = await Promise.all([
    getJson("Brands"),
    equipment("RacketCoverings"),
    equipment("Balls"),
    equipment("Tables"),
    equipment("Nets"),
  ]);
  const org = new Map(brands.filter((b) => b.IsActive).map((b) => [b.BrandName.trim(), b.OrganizationName?.trim() ?? null]));
  const by = new Map();
  const row = (name) => {
    const k = name.trim();
    if (!by.has(k)) {
      by.set(k, { name: k, org: org.get(k) ?? null, coverings: 0, inverted: 0, pimplesOut: 0, longPimples: 0, anti: 0, colored: 0, balls: 0, tables: 0, nets: 0 });
    }
    return by.get(k);
  };
  for (const c of coverings) {
    const b = row(c.BrandName);
    b.coverings++;
    if (c.PimpleType === "In") b.inverted++;
    else if (c.PimpleType === "Out") b.pimplesOut++;
    else if (c.PimpleType === "Long") b.longPimples++;
    else if (c.PimpleType === "Anti") b.anti++;
    // Кольорові накладки (не лише червоний/чорний) ITTF дозволила з 2021 року.
    const colors = String(c.ColorsList ?? "").split(",").filter(Boolean);
    if (colors.some((x) => x !== "Red" && x !== "Black")) b.colored++;
  }
  for (const x of balls) row(x.BrandName).balls++;
  for (const x of tables) row(x.BrandName).tables++;
  for (const x of nets) row(x.BrandName).nets++;
  const list = [...by.values()].sort(
    (a, b) => b.coverings + b.balls + b.tables + b.nets - (a.coverings + a.balls + a.tables + a.nets) || a.name.localeCompare(b.name),
  );
  return {
    fetched: new Date().toISOString().slice(0, 10),
    source: "https://equipment.ittf.com/#/equipment/racket_coverings",
    registeredBrands: org.size,
    totals: { brands: list.length, coverings: coverings.length, balls: balls.length, tables: tables.length, nets: nets.length },
    brands: list,
  };
}

const snap = offline ? JSON.parse(readFileSync(SNAPSHOT, "utf8")) : await fetchSnapshot();
if (!offline) {
  mkdirSync(dirname(SNAPSHOT), { recursive: true });
  writeFileSync(SNAPSHOT, JSON.stringify(snap, null, 1) + "\n");
}

const { profiles } = JSON.parse(readFileSync(PROFILES, "utf8"));
const names = new Set(snap.brands.map((b) => b.name));
const errors = [];
const seen = new Set();
for (const p of profiles) {
  const w = p.slug ?? "?";
  if (!/^[a-z0-9-]+$/.test(p.slug ?? "")) errors.push(`${w}: поганий slug`);
  if (seen.has(p.slug)) errors.push(`${w}: дубль slug`);
  seen.add(p.slug);
  if (!p.name) errors.push(`${w}: немає name`);
  if (!p.ittf?.length) errors.push(`${w}: немає ittf (назви бренду в базі ITTF)`);
  for (const n of p.ittf ?? []) if (!names.has(n)) errors.push(`${w}: «${n}» немає в знімку ITTF`);
  for (const l of ["ua", "ru"]) {
    if (!p.country?.[l]) errors.push(`${w}: немає country.${l}`);
    if (p.city && !p.city[l]) errors.push(`${w}: немає city.${l}`);
  }
  if (!/^[A-Z]{2}$/.test(p.country?.code ?? "")) errors.push(`${w}: country.code — ISO 3166-1 alpha-2`);
  if (p.founded != null && !(Number.isInteger(p.founded) && p.founded > 1850 && p.founded <= 2026)) errors.push(`${w}: дивний founded`);
  // Кожен факт — зі своїм джерелом.
  for (const f of ["country", "founded", "city"]) {
    if (p[f] != null && !/^https:\/\//.test(p.sources?.[f] ?? "")) errors.push(`${w}: немає джерела для ${f}`);
  }
  if (p.url && !/^https:\/\//.test(p.url)) errors.push(`${w}: url має бути https`);
  for (const s of p.sameAs ?? []) if (!/^https:\/\//.test(s)) errors.push(`${w}: sameAs ${s}`);
}
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}

const header = `// АВТОГЕНЕРОВАНО scripts/gen-brands.mjs — не правити руками.
// Дані ITTF — scripts/brands/ittf.json (знімок ${snap.fetched}), профілі — scripts/brands/profiles.json.
import type { BrandProfile, IttfBrand } from "@/data/brandDirectory";
`;
const body = [
  header,
  `export const ITTF_FETCHED = ${JSON.stringify(snap.fetched)};`,
  `export const ITTF_SOURCE = ${JSON.stringify(snap.source)};`,
  `export const ITTF_REGISTERED_BRANDS = ${snap.registeredBrands};`,
  `export const ITTF_TOTALS = ${JSON.stringify(snap.totals)};`,
  "",
  `export const ITTF_BRANDS: IttfBrand[] = ${JSON.stringify(snap.brands, null, 1)};`,
  "",
  `export const BRAND_PROFILES: BrandProfile[] = ${JSON.stringify(profiles, null, 2)};`,
  "",
].join("\n");
writeFileSync(OUT, body);
console.log(
  `OK: ${snap.totals.brands} брендів (${snap.totals.coverings} накладок, ${snap.totals.balls} мʼячів, ${snap.totals.tables} столів, ${snap.totals.nets} сіток), профілів ${profiles.length} → ${OUT.replace(ROOT + "/", "")}`,
);
