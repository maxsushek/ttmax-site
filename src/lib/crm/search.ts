// Пошук у CRM без різниці між кирилицею й латиницею.
// ⚠️ НАВІЩО (15.12.2026): менеджер шукав «Корбел», а товар у заявці — «Butterfly Petr Korbel»:
// буквальне порівняння нічого не знаходило, і заявку вважали загубленою. Тепер обидва боки
// зводяться до одного «скелета» латиницею. Чиста функція — працює і в мини-застосунку, і на сервері.

const CYR: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  ґ: "g",
  д: "d",
  е: "e",
  ё: "e",
  є: "ie",
  ж: "zh",
  з: "z",
  и: "i",
  і: "i",
  ї: "i",
  й: "i",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "h",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "shch",
  ъ: "",
  ы: "i",
  ь: "",
  э: "e",
  ю: "iu",
  я: "ia",
};

/**
 * «Віскарія» і «Viscaria» → «viskaria», «Тенерджі» і «Tenergy» → «tenergi»,
 * «Болл» і «Boll» → «bol». Лише для порівняння, не для показу.
 */
export function searchKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/[ʼ'’`]/g, "")
    .replace(/[а-яёіїєґ]/g, (ch) => CYR[ch] ?? ch)
    .replace(/dzh/g, "g") // Тенерджі ↔ Tenergy
    .replace(/tch/g, "ch") // Овчаров ↔ Ovtcharov
    .replace(/ck/g, "k") // Чак ↔ Chack
    .replace(/c(?=[eiy])/g, "s") // Іннерфорс ↔ Innerforce
    .replace(/c(?!h)/g, "k") // Віскарія ↔ Viscaria, Дігнікс ↔ Dignics
    .replace(/q/g, "k")
    .replace(/x/g, "ks")
    .replace(/ph/g, "f")
    .replace(/w/g, "v")
    .replace(/[yj]/g, "i") // Глайзер ↔ Glayzer, Тосі ↔ Tosy
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/([a-z])\1+/g, "$1") // Болл ↔ Boll, «-ія» ↔ «-ia»
    .trim();
}

/** Чи є запит у тексті: буквально або за «скелетом». `q` — уже в нижньому регістрі. */
export function matchesQuery(text: string | null | undefined, q: string, qKey: string): boolean {
  if (!text) return false;
  const t = text.toLowerCase();
  return t.includes(q) || (qKey.length > 0 && searchKey(text).includes(qKey));
}
