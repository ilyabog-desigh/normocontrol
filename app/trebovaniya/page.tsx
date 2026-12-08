import type { Metadata } from "next"
import { RequirementsEditor } from "@/components/requirements-editor"

export const metadata: Metadata = {
  title: "Требования — Нормоконтроль",
  description: "Профиль требований кафедры и техническое задание на проверку оформления ВКР.",
}

export default function RequirementsPage() {
  return <RequirementsEditor />
}
