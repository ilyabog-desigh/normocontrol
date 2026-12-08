import type { Metadata } from "next"
import { CheckerApp } from "@/components/checker-app"

export const metadata: Metadata = {
  title: "Проверка — Нормоконтроль",
  description: "Загрузите DOCX выпускной работы и получите отчёт по профилю требований кафедры.",
}

export default function HomePage() {
  return <CheckerApp />
}
