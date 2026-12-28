// src/lib/crm/managers.ts — хто веде заявки: значення leads.assigned_to.
// Нового менеджера додати сюди — він зʼявиться у виборі «Відповідальний» у картці клієнта.
// Файл імпортує і сервер, і клієнт.
export const MANAGERS = ["Артем", "Макс"] as const;
export type Manager = (typeof MANAGERS)[number];
