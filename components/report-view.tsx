"use client"

import { useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { reportToText } from "@/lib/check/report-text"
import { readiness } from "@/lib/check/score"
import type { CheckResult, Issue, Severity } from "@/lib/check/types"
import { formatMm } from "@/lib/check/units"
import { downloadBlob } from "@/lib/download"
import { cn } from "cn"

const severityLabel: Record<Severity, string> = {
  error: "Ошибка",
  warning: "Предупреждение",
  note: "Заметка",
}

export function ReportView({ result }: { result: CheckResult }) {
  const [filter, setFilter] = useState<"all" | Severity>("all")
  const errors = result.issues.filter((issue) => issue.severity === "error")
  const warnings = result.issues.filter((issue) => issue.severity === "warning")
  const notes = result.issues.filter((issue) => issue.severity === "note")
  const visible = filter === "all" ? result.issues : result.issues.filter((issue) => issue.severity === filter)
  const label = readiness(result.issues, result.score)
  const margins = result.summary.marginsMm

  return (
    <div className="grid gap-4">
      <Card>
        <CardContent className="flex flex-col gap-4 pt-(--card-spacing) sm:flex-row sm:items-start">
          <div className="shrink-0">
            <p
              className={cn(
                "font-heading text-6xl leading-none tabular-nums",
                result.score === 100 ? "text-primary" : result.score >= 70 ? "text-foreground" : "text-destructive",
              )}
            >
              {result.score}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">из 100</p>
          </div>
          <div className="grid gap-3">
            <div>
              <h2 className="font-heading text-2xl leading-tight">{label}</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {result.fileName} · профиль «{result.profile.name}»
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-sm">
              <Count label="Ошибки" value={errors.length} />
              <Count label="Предупреждения" value={warnings.length} />
              <Count label="Заметки" value={notes.length} />
            </div>
            <p className="text-sm leading-6 text-muted-foreground">
              Проход занял {result.durationMs < 1000 ? "меньше секунды" : `${(result.durationMs / 1000).toFixed(1)} с`}.
              В профиле ручная проверка оценена примерно в {result.profile.estimateMinutesManual} мин: это ориентир
              кафедры, не замер этого файла. Сотруднику остаются спорные места, а не весь чек-лист.
            </p>
            <div className="no-print flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  downloadBlob(
                    "normokontrol-otchet.txt",
                    new Blob([reportToText(result)], { type: "text/plain;charset=utf-8" }),
                  )
                }
              >
                Скачать отчёт
              </Button>
              <Button type="button" variant="outline" onClick={() => window.print()}>
                Печать
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-3 sm:grid-cols-3">
        <Fact
          title="Поля, мм"
          text={
            margins
              ? `левое ${formatMm(margins.left)}, правое ${formatMm(margins.right)}, верхнее ${formatMm(margins.top)}, нижнее ${formatMm(margins.bottom)}`
              : "не прочитаны"
          }
        />
        <Fact
          title="Шрифты"
          text={
            result.summary.fonts.length > 0
              ? result.summary.fonts
                  .slice(0, 3)
                  .map((font) => `${font.name} ${Math.round(font.share * 100)}%`)
                  .join(", ")
              : "не определены"
          }
        />
        <Fact
          title="Объём"
          text={`${result.summary.wordCount} слов, ${result.summary.paragraphCount} абзацев`}
        />
      </div>

      <Card size="sm">
        <CardHeader>
          <CardTitle>Состав, который сервис увидел</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2">
          <StructureItem label="Титульный лист" ok={result.structure.titleDetected} hint="по эвристике" />
          <StructureItem label="Содержание" ok={result.structure.hasToc} />
          <StructureItem label="Введение" ok={result.structure.hasIntroduction} />
          <StructureItem label="Заключение" ok={result.structure.hasConclusion} />
          <StructureItem
            label="Список источников"
            ok={Boolean(result.structure.bibliographyHeading)}
            hint={
              result.structure.bibliographyHeading
                ? `${result.structure.bibliographyCount} записей, ссылок в тексте ${result.structure.citationCount}`
                : undefined
            }
          />
          <StructureItem
            label="Рисунки и таблицы"
            ok={result.structure.drawingCount + result.structure.tableCount > 0}
            hint={`рисунков ${result.structure.drawingCount}, таблиц ${result.structure.tableCount}`}
          />
        </CardContent>
      </Card>

      <Tabs value={filter} onValueChange={(value) => setFilter(value as "all" | Severity)}>
        <TabsList className="no-print flex h-auto w-full flex-wrap">
          <TabsTrigger value="all">Все {result.issues.length}</TabsTrigger>
          <TabsTrigger value="error">Ошибки {errors.length}</TabsTrigger>
          <TabsTrigger value="warning">Предупреждения {warnings.length}</TabsTrigger>
          <TabsTrigger value="note">Заметки {notes.length}</TabsTrigger>
        </TabsList>
        <TabsContent value={filter} className="grid gap-3">
          {visible.length === 0 ? (
            <p className="rounded-xl bg-card px-4 py-6 text-sm text-muted-foreground ring-1 ring-foreground/10">
              В этой группе замечаний нет.
            </p>
          ) : (
            visible.map((issue) => <IssueCard key={`${issue.ruleId}-${issue.title}`} issue={issue} />)
          )}
        </TabsContent>
      </Tabs>

      <details className="rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10" open={result.issues.length === 0}>
        <summary className="cursor-pointer text-sm font-medium">Что совпало с профилем ({result.passed.length})</summary>
        <ul className="mt-3 grid gap-1 text-sm text-muted-foreground sm:grid-cols-2">
          {result.passed.map((item) => (
            <li key={item.ruleId}>{item.title}</li>
          ))}
        </ul>
      </details>
    </div>
  )
}

function Count({ label, value }: { label: string; value: number }) {
  return (
    <span className="rounded-full bg-muted px-2.5 py-1">
      {label} <span className="tabular-nums">{value}</span>
    </span>
  )
}

function Fact({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10">
      <p className="text-xs text-muted-foreground">{title}</p>
      <p className="mt-1 text-sm leading-5">{text}</p>
    </div>
  )
}

function StructureItem({ label, ok, hint }: { label: string; ok: boolean; hint?: string }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <div>
        <p>{label}</p>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      </div>
      <Badge variant={ok ? "secondary" : "outline"}>{ok ? "есть" : "нет"}</Badge>
    </div>
  )
}

function IssueCard({ issue }: { issue: Issue }) {
  return (
    <article className="rounded-xl bg-card px-4 py-4 ring-1 ring-foreground/10">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={issue.severity === "error" ? "destructive" : issue.severity === "warning" ? "outline" : "secondary"}>
          {severityLabel[issue.severity]}
        </Badge>
        {issue.count > 1 ? <span className="text-xs text-muted-foreground">{issue.count} мест</span> : null}
      </div>
      <h3 className="mt-2 font-heading text-lg leading-snug">{issue.title}</h3>
      <p className="mt-1 text-sm leading-6">{issue.detail}</p>
      {issue.expected || issue.actual ? (
        <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          {issue.expected ? (
            <p className="rounded-lg bg-muted px-3 py-2">
              <span className="text-muted-foreground">Ожидалось. </span>
              {issue.expected}
            </p>
          ) : null}
          {issue.actual ? (
            <p className="rounded-lg bg-muted px-3 py-2">
              <span className="text-muted-foreground">В файле. </span>
              {issue.actual}
            </p>
          ) : null}
        </div>
      ) : null}
      <p className="mt-3 text-sm leading-6">
        <span className="text-muted-foreground">Что сделать. </span>
        {issue.recommendation}
      </p>
      {issue.examples.length > 0 ? (
        <ul className="mt-3 grid gap-2">
          {issue.examples.map((example) => (
            <li key={`${example.paragraph}-${example.excerpt}`} className="border-l-2 border-primary/40 pl-3 text-sm">
              <span className="text-muted-foreground">Абзац {example.paragraph}. </span>
              {example.excerpt}
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  )
}
