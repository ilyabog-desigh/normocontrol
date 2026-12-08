import type { Metadata } from "next"
import { Literata, Source_Sans_3 } from "next/font/google"
import { Suspense, type ReactNode } from "react"
import { SiteHeader } from "@/components/site-header"
import "./globals.css"

const sans = Source_Sans_3({
  subsets: ["latin", "cyrillic"],
  variable: "--font-source",
  display: "swap",
})

const serif = Literata({
  subsets: ["latin", "cyrillic"],
  variable: "--font-literata",
  display: "swap",
})

export const metadata: Metadata = {
  title: "Нормоконтроль — проверка оформления ВКР",
  description:
    "Онлайн-проверка DOCX выпускной квалификационной работы на соответствие профилю требований кафедры. Файл остаётся в браузере.",
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" className={`${sans.variable} ${serif.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <Suspense fallback={<div className="h-14 border-b border-border" />}>
          <SiteHeader />
        </Suspense>
        <div className="flex-1">{children}</div>
        <footer className="no-print border-t border-border px-4 py-4 text-center text-sm text-muted-foreground">
          Проверка стилей DOCX. Не ищет заимствования и не заменяет решение нормоконтролёра.
        </footer>
      </body>
    </html>
  )
}
