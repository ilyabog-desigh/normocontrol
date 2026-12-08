"use client"

import Link from "next/link"
import { useCallback, useRef, useState } from "react"
import { ReportView } from "@/components/report-view"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { checkDocx } from "@/lib/check/run-check"
import { buildSample } from "@/lib/check/sample-docx"
import type { CheckResult, Profile } from "@/lib/check/types"
import { downloadBlob } from "@/lib/download"
import { useProfiles } from "@/lib/use-profiles"
import { cn } from "cn"

export function CheckerApp() {
  const { profiles, selected, setSelectedId } = useProfiles()
  const fileRef = useRef<{ buffer: ArrayBuffer; name: string } | null>(null)
  const runId = useRef(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const [fileLabel, setFileLabel] = useState<string | null>(null)
  const [phase, setPhase] = useState<"idle" | "checking" | "error">("idle")
  const [message, setMessage] = useState<string | null>(null)
  const [result, setResult] = useState<CheckResult | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const runCheck = useCallback(async (buffer: ArrayBuffer, name: string, profile: Profile) => {
    const id = ++runId.current
    setPhase("checking")
    setMessage(null)
    await new Promise((resolve) => setTimeout(resolve, 30))
    try {
      const next = await checkDocx(buffer.slice(0), name, profile)
      if (id !== runId.current) return
      setResult(next)
      setPhase("idle")
    } catch (error) {
      if (id !== runId.current) return
      setResult(null)
      setPhase("error")
      setMessage(error instanceof Error ? error.message : "Не удалось прочитать файл.")
    }
  }, [])

  async function takeFile(file: File) {
    const name = file.name || "dokument.docx"
    if (!name.toLowerCase().endsWith(".docx")) {
      setPhase("error")
      setResult(null)
      setMessage("Нужен файл DOCX. Старый DOC и PDF сервис не разбирает: в них нет стилей Word.")
      return
    }
    const buffer = await file.arrayBuffer()
    fileRef.current = { buffer, name }
    setFileLabel(name)
    await runCheck(buffer, name, selected)
  }

  async function takeSample(kind: "good" | "bad") {
    const buffer = await buildSample(kind)
    const name = kind === "good" ? "etalon-vkr.docx" : "primer-s-zamechaniyami.docx"
    fileRef.current = { buffer, name }
    setFileLabel(name)
    await runCheck(buffer, name, selected)
  }

  async function downloadSample(kind: "good" | "bad") {
    const buffer = await buildSample(kind)
    const name = kind === "good" ? "etalon-vkr.docx" : "primer-s-zamechaniyami.docx"
    downloadBlob(
      name,
      new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }),
    )
  }

  const items = Object.fromEntries(profiles.map((profile) => [profile.id, profile.name]))

  return (
    <main className="mx-auto grid max-w-6xl gap-6 px-4 py-8">
      <header className="max-w-3xl">
        <h1 className="font-heading text-3xl tracking-tight sm:text-4xl">Проверка оформления ВКР</h1>
        <p className="mt-3 text-base leading-7 text-muted-foreground">
          Загрузите DOCX. Сервис сверит поля, шрифт, интервал, абзац, подписи и состав разделов с профилем кафедры.
          Файл остаётся в этой вкладке и никуда не отправляется.
        </p>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <section className="no-print grid gap-4 lg:sticky lg:top-20">
          <div className="grid gap-2">
            <label className="text-sm font-medium" htmlFor="profile">
              Профиль требований
            </label>
            <Select
              items={items}
              value={selected.id}
              onValueChange={(value) => {
                if (!value) return
                setSelectedId(value)
                const file = fileRef.current
                const profile = profiles.find((item) => item.id === value)
                if (file && profile) void runCheck(file.buffer, file.name, profile)
              }}
            >
              <SelectTrigger id="profile" className="w-full max-w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {profiles.map((profile) => (
                  <SelectItem key={profile.id} value={profile.id}>
                    {profile.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-sm leading-6 text-muted-foreground">{selected.description}</p>
            <Link href="/trebovaniya" className="text-sm underline underline-offset-4">
              Настроить или загрузить свой профиль
            </Link>
          </div>

          <div
            className={cn(
              "grid gap-3 rounded-xl border border-dashed border-border bg-card px-4 py-5 text-center",
              dragOver && "border-primary bg-accent",
            )}
            onDragOver={(event) => {
              event.preventDefault()
              setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => {
              event.preventDefault()
              setDragOver(false)
              const file = event.dataTransfer.files[0]
              if (file) void takeFile(file)
            }}
          >
            <p className="text-sm leading-6">Перетащите DOCX сюда или выберите файл с компьютера.</p>
            <div>
              <Button type="button" onClick={() => inputRef.current?.click()} disabled={phase === "checking"}>
                Выбрать DOCX
              </Button>
              <input
                ref={inputRef}
                type="file"
                accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                className="sr-only"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ""
                  if (file) void takeFile(file)
                }}
              />
            </div>
            {fileLabel ? <p className="text-xs text-muted-foreground">{fileLabel}</p> : null}
          </div>

          <div className="grid gap-2">
            <p className="text-sm font-medium">Контрольные файлы</p>
            <div className="grid gap-2">
              <Button
                type="button"
                variant="outline"
                className="h-auto w-full whitespace-normal py-2"
                disabled={phase === "checking"}
                onClick={() => void takeSample("bad")}
              >
                Пример с замечаниями
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-auto w-full whitespace-normal py-2"
                disabled={phase === "checking"}
                onClick={() => void takeSample("good")}
              >
                Эталон без замечаний
              </Button>
            </div>
            <div className="flex gap-3 text-xs text-muted-foreground">
              <button type="button" className="underline underline-offset-4" onClick={() => void downloadSample("bad")}>
                Скачать пример
              </button>
              <button type="button" className="underline underline-offset-4" onClick={() => void downloadSample("good")}>
                Скачать эталон
              </button>
            </div>
          </div>
        </section>

        <section className="min-w-0">
          {phase === "checking" ? (
            <p className="rounded-xl bg-card px-4 py-8 text-sm ring-1 ring-foreground/10">Разбираю стили и абзацы…</p>
          ) : null}
          {phase === "error" && message ? (
            <p className="rounded-xl bg-card px-4 py-6 text-sm leading-6 ring-1 ring-destructive/40" role="alert">
              {message}
            </p>
          ) : null}
          {phase !== "checking" && result ? <ReportView result={result} /> : null}
          {phase === "idle" && !result ? (
            <div className="grid gap-3 rounded-xl bg-card px-5 py-6 ring-1 ring-foreground/10">
              <h2 className="font-heading text-xl">Пока отчёта нет</h2>
              <p className="text-sm leading-6 text-muted-foreground">
                Откройте свою работу или пример с замечаниями. На примере видно, как выглядят поля, чужой шрифт,
                пропущенное содержание и подпись к таблице.
              </p>
              <ul className="grid gap-2 text-sm leading-6">
                <li>Страница: А4, поля, номер в колонтитуле.</li>
                <li>Текст: шрифт, кегль, интервал 1,5, абзац, выравнивание.</li>
                <li>Состав: содержание, введение, заключение, список источников, подписи.</li>
              </ul>
            </div>
          ) : null}
        </section>
      </div>
    </main>
  )
}
