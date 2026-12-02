// src/lib/promo/period.ts
// Строк дії промокоду: в адмінці — календарні дати за Києвом, у БД — моменти часу (timestamptz).
// «Діє з 01.12» = з 00:00 1 грудня за Києвом; «діє до 31.12 включно» = ends_at о 00:00 1 січня.

const KYIV = "Europe/Kyiv";
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Рядок «РРРР-ММ-ДД» з реальною датою (30.02 не пройде: Date сам переносить її на березень). */
export function isYmd(s: string): boolean {
  if (!YMD_RE.test(s)) return false;
  const t = Date.parse(`${s}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s;
}

/** Зсув Києва від UTC у годинах на початку цієї доби (+2 взимку, +3 влітку). */
function kyivOffsetHours(ymd: string): number {
  // 00:00 UTC — це 02:00 або 03:00 за Києвом, ще до переведення годинника (о 03:00 / 04:00),
  // тож зсув той самий, що й опівночі.
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: KYIV,
    timeZoneName: "shortOffset",
  }).formatToParts(new Date(`${ymd}T00:00:00Z`));
  const name = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT+2";
  const m = /GMT([+-]\d{1,2})/.exec(name);
  return m ? Number(m[1]) : 2;
}

/** 00:00 за Києвом цього дня → ISO (UTC). */
export function kyivDayStartIso(ymd: string): string {
  return new Date(Date.parse(`${ymd}T00:00:00Z`) - kyivOffsetHours(ymd) * 3_600_000).toISOString();
}

/** Наступний календарний день. */
export function nextYmd(ymd: string): string {
  return new Date(Date.parse(`${ymd}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

/** Календарна дата за Києвом для моменту часу. */
export function kyivYmd(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: KYIV,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

/** Для форми: «діє до (включно)» — день перед ends_at. */
export function endsAtToInclusiveYmd(iso: string): string {
  return kyivYmd(new Date(Date.parse(iso) - 1).toISOString());
}
