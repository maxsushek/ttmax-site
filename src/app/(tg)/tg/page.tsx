// /tg — мини-застосунок CRM у Telegram. Сторінка — статична оболонка без даних:
// заявки вантажить клієнт через /api/tg/* із підписом Telegram. Див. components/tg-app/MiniApp.tsx.
import { MiniApp } from "@/components/tg-app/MiniApp";

export default function TgPage() {
  return <MiniApp />;
}
