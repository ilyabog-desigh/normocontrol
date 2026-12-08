"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { cloneProfile, sanitizeProfile } from "@/lib/check/profiles"
import type { Profile } from "@/lib/check/types"
import { downloadBlob } from "@/lib/download"
import { useProfiles } from "@/lib/use-profiles"

export function RequirementsEditor() {
  const { profiles, selected, setSelectedId, upsert, remove } = useProfiles()
  const [overrides, setOverrides] = useState<Record<string, Profile>>({})
  const draft = overrides[selected.id] ?? selected
  const [formError, setFormError] = useState<string | null>(null)
  const [savedNote, setSavedNote] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  function setDraft(next: Profile) {
    setOverrides((current) => ({ ...current, [selected.id]: next }))
  }

  const items = Object.fromEntries(profiles.map((profile) => [profile.id, profile.name]))

  function save() {
    const error = validate(draft)
    if (error) {
      setFormError(error)
      setSavedNote(null)
      return
    }
    if (draft.builtin) {
      const name = draft.name.trim() === selected.name.trim() ? `Копия — ${draft.name.trim()}` : draft.name.trim()
      upsert(cloneProfile({ ...draft, name }, name))
      setSavedNote("Встроенный профиль не изменён. Правки сохранены отдельным профилем.")
      return
    }
    upsert({ ...draft, builtin: false })
    setSavedNote("Профиль сохранён. Проверка на главной странице использует его, если он выбран.")
    setFormError(null)
  }

  function importFile(file: File) {
    const reader = new FileReader()
    reader.onload = () => {
      try {
        const parsed: unknown = JSON.parse(String(reader.result))
        const profile = sanitizeProfile(parsed)
        if (!profile) {
          setFormError("В файле нет профиля требований.")
          return
        }
        upsert(profile)
        setFormError(null)
        setSavedNote("Профиль загружен и выбран для проверки.")
      } catch {
        setFormError("Файл не разбирается как JSON.")
      }
    }
    reader.readAsText(file)
  }

  return (
    <main className="mx-auto grid max-w-6xl gap-6 px-4 py-8">
      <header className="max-w-3xl">
        <h1 className="font-heading text-3xl tracking-tight sm:text-4xl">Требования и техническое задание</h1>
        <p className="mt-3 text-base leading-7 text-muted-foreground">
          Критерий оформлен числом или переключателем, а не абзацем методички. Кафедра правит профиль здесь, студент
          проверяет работу по уже сохранённому профилю.
        </p>
      </header>

      <section className="grid gap-3 md:grid-cols-3">
        <Spec title="Назначение" text="Самопроверка DOCX до сдачи и короткий отчёт для нормоконтролёра." />
        <Spec title="Вход" text="Файл DOCX до 20 МБ. Профиль требований кафедры, встроенный или свой." />
        <Spec
          title="Выход"
          text="Оценка, замечания с абзацем и рекомендацией, список того, что уже совпало. Текст отчёта можно скачать."
        />
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Профиль</CardTitle>
          <CardDescription>
            Два встроенных профиля повторяют распространённые числа: А4, поля 30/15/20/20 мм, Times New Roman 14 пт,
            интервал 1,5, абзац 1,25 см. Перед защитой сверьте их с методичкой своей кафедры.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-2 sm:max-w-md">
            <Label htmlFor="editor-profile">Какой профиль править</Label>
            <Select
              items={items}
              value={selected.id}
              onValueChange={(value) => {
                if (value) setSelectedId(value)
              }}
            >
              <SelectTrigger id="editor-profile" className="w-full">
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
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Название" value={draft.name} onChange={(name) => setDraft({ ...draft, name })} />
            <Field
              label="Минуты ручной проверки, ориентир"
              type="number"
              value={String(draft.estimateMinutesManual)}
              onChange={(value) => setDraft({ ...draft, estimateMinutesManual: Number(value) })}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="profile-description">Пояснение для студента</Label>
            <Textarea
              id="profile-description"
              value={draft.description}
              onChange={(event) => setDraft({ ...draft, description: event.target.value })}
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Страница</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <NumberField label="Ширина, мм" value={draft.page.widthMm} onChange={(widthMm) => setDraft({ ...draft, page: { ...draft.page, widthMm } })} />
            <NumberField label="Высота, мм" value={draft.page.heightMm} onChange={(heightMm) => setDraft({ ...draft, page: { ...draft.page, heightMm } })} />
            <NumberField label="Левое поле" value={draft.page.marginLeftMm} onChange={(marginLeftMm) => setDraft({ ...draft, page: { ...draft.page, marginLeftMm } })} />
            <NumberField label="Правое поле" value={draft.page.marginRightMm} onChange={(marginRightMm) => setDraft({ ...draft, page: { ...draft.page, marginRightMm } })} />
            <NumberField label="Верхнее поле" value={draft.page.marginTopMm} onChange={(marginTopMm) => setDraft({ ...draft, page: { ...draft.page, marginTopMm } })} />
            <NumberField label="Нижнее поле" value={draft.page.marginBottomMm} onChange={(marginBottomMm) => setDraft({ ...draft, page: { ...draft.page, marginBottomMm } })} />
            <NumberField label="Допуск, мм" value={draft.page.toleranceMm} step={0.5} onChange={(toleranceMm) => setDraft({ ...draft, page: { ...draft.page, toleranceMm } })} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Основной текст</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div className="grid gap-2">
              <Label htmlFor="fonts">Шрифты, по одному в строке</Label>
              <Textarea
                id="fonts"
                value={draft.body.fonts.join("\n")}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    body: { ...draft.body, fonts: lines(event.target.value) },
                  })
                }
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <NumberField label="Кегль, пт" value={draft.body.fontSizePt} onChange={(fontSizePt) => setDraft({ ...draft, body: { ...draft.body, fontSizePt } })} />
              <NumberField label="Интервал" value={draft.body.lineSpacing} step={0.1} onChange={(lineSpacing) => setDraft({ ...draft, body: { ...draft.body, lineSpacing } })} />
              <NumberField label="Абзац, мм" value={draft.body.firstLineIndentMm} step={0.5} onChange={(firstLineIndentMm) => setDraft({ ...draft, body: { ...draft.body, firstLineIndentMm } })} />
              <div className="grid gap-2">
                <Label htmlFor="align">Выравнивание</Label>
                <Select
                  items={{ both: "По ширине", left: "По левому краю" }}
                  value={draft.body.alignment}
                  onValueChange={(value) => {
                    if (value === "both" || value === "left") {
                      setDraft({ ...draft, body: { ...draft.body, alignment: value } })
                    }
                  }}
                >
                  <SelectTrigger id="align" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="both">По ширине</SelectItem>
                    <SelectItem value="left">По левому краю</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <NumberField label="Интервал до, пт" value={draft.body.spacingBeforePt} onChange={(spacingBeforePt) => setDraft({ ...draft, body: { ...draft.body, spacingBeforePt } })} />
              <NumberField label="Интервал после, пт" value={draft.body.spacingAfterPt} onChange={(spacingAfterPt) => setDraft({ ...draft, body: { ...draft.body, spacingAfterPt } })} />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="table-sizes">Кегль в таблицах, через запятую</Label>
              <Input
                id="table-sizes"
                value={draft.tables.allowedFontSizesPt.join(", ")}
                onChange={(event) => {
                  const sizes = event.target.value
                    .split(/[,;\s]+/)
                    .map((item) => Number(item))
                    .filter((item) => Number.isFinite(item) && item > 0)
                  if (sizes.length > 0) setDraft({ ...draft, tables: { allowedFontSizesPt: sizes } })
                }}
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Заголовки, состав, набор</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3">
            <Toggle label="Требовать стиль заголовка" checked={draft.headings.requireStyles} onChange={(requireStyles) => setDraft({ ...draft, headings: { ...draft.headings, requireStyles } })} />
            <Toggle label="Запретить точку в конце заголовка" checked={draft.headings.forbidTrailingPeriod} onChange={(forbidTrailingPeriod) => setDraft({ ...draft, headings: { ...draft.headings, forbidTrailingPeriod } })} />
            <Toggle label="Заголовки полужирные" checked={draft.headings.bold} onChange={(bold) => setDraft({ ...draft, headings: { ...draft.headings, bold } })} />
            <Toggle label="Структурные заголовки прописными" checked={draft.headings.structuralUppercase} onChange={(structuralUppercase) => setDraft({ ...draft, headings: { ...draft.headings, structuralUppercase } })} />
            <Toggle label="Нужно содержание" checked={draft.structure.requireToc} onChange={(requireToc) => setDraft({ ...draft, structure: { ...draft.structure, requireToc } })} />
            <Toggle label="Нужны номера страниц" checked={draft.structure.requirePageNumbers} onChange={(requirePageNumbers) => setDraft({ ...draft, structure: { ...draft.structure, requirePageNumbers } })} />
            <Toggle label="Нужен список источников" checked={draft.structure.requireBibliography} onChange={(requireBibliography) => setDraft({ ...draft, structure: { ...draft.structure, requireBibliography } })} />
            <Toggle label="Нужны введение и заключение" checked={draft.structure.requireIntroduction && draft.structure.requireConclusion} onChange={(value) => setDraft({ ...draft, structure: { ...draft.structure, requireIntroduction: value, requireConclusion: value } })} />
            <Toggle label="Если список есть, в тексте нужны ссылки [1]" checked={draft.structure.requireCitations} onChange={(requireCitations) => setDraft({ ...draft, structure: { ...draft.structure, requireCitations } })} />
            <Toggle label="В подписи нужно длинное тире" checked={draft.captions.requireEmDash} onChange={(requireEmDash) => setDraft({ ...draft, captions: { requireEmDash } })} />
            <Toggle label="Двойные пробелы" checked={draft.hygiene.doubleSpaces} onChange={(doubleSpaces) => setDraft({ ...draft, hygiene: { ...draft.hygiene, doubleSpaces } })} />
            <Toggle label="Прямые кавычки" checked={draft.hygiene.straightQuotes} onChange={(straightQuotes) => setDraft({ ...draft, hygiene: { ...draft.hygiene, straightQuotes } })} />
            <Toggle label="Дефис вместо тире" checked={draft.hygiene.spacedHyphen} onChange={(spacedHyphen) => setDraft({ ...draft, hygiene: { ...draft.hygiene, spacedHyphen } })} />
            <Toggle label="Пустые абзацы подряд" checked={draft.hygiene.emptyParagraphs} onChange={(emptyParagraphs) => setDraft({ ...draft, hygiene: { ...draft.hygiene, emptyParagraphs } })} />
            <Toggle label="Списки, набранные вручную" checked={draft.hygiene.manualLists} onChange={(manualLists) => setDraft({ ...draft, hygiene: { ...draft.hygiene, manualLists } })} />
            <Toggle label="Пробел перед знаком препинания" checked={draft.hygiene.spaceBeforePunctuation} onChange={(spaceBeforePunctuation) => setDraft({ ...draft, hygiene: { ...draft.hygiene, spaceBeforePunctuation } })} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Как называются разделы</CardTitle>
            <CardDescription>По одному варианту в строке. Регистр не важен.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <div className="grid gap-2">
              <Label htmlFor="toc-titles">Заголовки содержания</Label>
              <Textarea
                id="toc-titles"
                value={draft.structure.tocTitles.join("\n")}
                onChange={(event) =>
                  setDraft({ ...draft, structure: { ...draft.structure, tocTitles: lines(event.target.value) } })
                }
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="bib-titles">Заголовки списка источников</Label>
              <Textarea
                id="bib-titles"
                value={draft.structure.bibliographyTitles.join("\n")}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    structure: { ...draft.structure, bibliographyTitles: lines(event.target.value) },
                  })
                }
              />
            </div>
            <div className="rounded-lg bg-muted px-3 py-3 text-sm leading-6 text-muted-foreground">
              Сервис не проверяет библиографическую запись целиком и не смотрит, уехал ли заголовок на последнюю
              строку страницы. Эти вещи остаются в чек-листе человека.
            </div>
          </CardContent>
        </Card>
      </div>

      {formError ? (
        <p className="text-sm text-destructive" role="alert">
          {formError}
        </p>
      ) : null}
      {savedNote ? (
        <p className="rounded-lg bg-primary/10 px-3 py-2 text-sm text-primary" role="status">
          {savedNote}
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={save}>
          {draft.builtin ? "Сохранить как новый профиль" : "Сохранить профиль"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            const copy = cloneProfile(selected)
            upsert(copy)
            setSavedNote("Сделана отдельная копия.")
          }}
        >
          Дублировать
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            downloadBlob(
              `${draft.name.replace(/\s+/g, "-").toLowerCase() || "profil"}.json`,
              new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" }),
            )
          }
        >
          Скачать JSON
        </Button>
        <Label className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-border bg-background px-2.5 text-sm font-medium">
          Загрузить JSON
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ""
              if (file) importFile(file)
            }}
          />
        </Label>
        {!draft.builtin ? (
          <Button type="button" variant="destructive" onClick={() => setConfirmDelete(true)}>
            Удалить
          </Button>
        ) : null}
      </div>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Удалить профиль?</DialogTitle>
            <DialogDescription>
              «{draft.name}» пропадёт из этого браузера. Встроенные профили останутся.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmDelete(false)}>
              Оставить
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                remove(draft.id)
                setConfirmDelete(false)
              }}
            >
              Удалить
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}

function Spec({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-xl bg-card px-4 py-4 ring-1 ring-foreground/10">
      <h2 className="font-heading text-lg">{title}</h2>
      <p className="mt-1 text-sm leading-6 text-muted-foreground">{text}</p>
    </div>
  )
}

function Field({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string
  value: string
  onChange: (value: string) => void
  type?: string
}) {
  const id = label
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type={type} value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  )
}

function NumberField({
  label,
  value,
  onChange,
  step = 1,
}: {
  label: string
  value: number
  onChange: (value: number) => void
  step?: number
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={label}>{label}</Label>
      <Input
        id={label}
        type="number"
        step={step}
        value={Number.isFinite(value) ? value : 0}
        onChange={(event) => {
          const next = Number(event.target.value)
          if (Number.isFinite(next)) onChange(next)
        }}
      />
    </div>
  )
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span>{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  )
}

function lines(value: string): string[] {
  return value
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean)
}

function validate(profile: Profile): string | null {
  if (!profile.name.trim()) return "У профиля должно быть название."
  if (profile.body.fonts.length === 0) return "Укажите хотя бы один шрифт."
  if (profile.body.fontSizePt < 8 || profile.body.fontSizePt > 28) return "Кегль выглядит неправдоподобно."
  if (profile.body.lineSpacing < 0.8 || profile.body.lineSpacing > 3) return "Интервал должен быть между 0,8 и 3."
  if (profile.page.marginLeftMm < 0 || profile.page.marginRightMm < 0) return "Поля не могут быть отрицательными."
  if (profile.structure.requireToc && profile.structure.tocTitles.length === 0) return "Добавьте хотя бы один заголовок содержания."
  if (profile.structure.requireBibliography && profile.structure.bibliographyTitles.length === 0) {
    return "Добавьте хотя бы один заголовок списка источников."
  }
  return null
}
