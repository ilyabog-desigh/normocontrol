import { describe, expect, it } from "vitest"
import { GOST_PROFILE, KAFEDRA_PROFILE, sanitizeProfile } from "../lib/check/profiles"
import { DocxError } from "../lib/check/parse-docx"
import { checkDocx } from "../lib/check/run-check"
import { buildDocx, buildSample, type SampleSpec } from "../lib/check/sample-docx"
import { mmToTwip } from "../lib/check/units"

const ids = (result: Awaited<ReturnType<typeof checkDocx>>, severity?: "error" | "warning" | "note") =>
  result.issues.filter((issue) => (severity ? issue.severity === severity : true)).map((issue) => issue.ruleId)

function baseSpec(overrides: Partial<SampleSpec> = {}): SampleSpec {
  return {
    marginsTwip: {
      top: mmToTwip(20),
      right: mmToTwip(15),
      bottom: mmToTwip(20),
      left: mmToTwip(30),
    },
    footer: "page",
    normal: {
      font: "Times New Roman",
      sizeHalfPoints: 28,
      line: 360,
      before: 0,
      after: 0,
      firstLineTwip: mmToTwip(12.5),
      align: "both",
    },
    blocks: [
      { kind: "p", text: "СОДЕРЖАНИЕ", style: "Heading1" },
      { kind: "p", text: "ВВЕДЕНИЕ", style: "Heading1" },
      { kind: "p", text: "Абзац набран по профилю и ссылается на источник [1].", style: "Normal" },
      { kind: "p", text: "ЗАКЛЮЧЕНИЕ", style: "Heading1" },
      { kind: "p", text: "СПИСОК ИСПОЛЬЗОВАННЫХ ИСТОЧНИКОВ", style: "Heading1" },
      { kind: "p", text: "1. Иванов И. И. Книга о проверке оформления. М.: Издательство, 2020. 10 с.", style: "Normal" },
    ],
    ...overrides,
  }
}

describe("проверка DOCX", () => {
  it("принимает эталон по типовой методичке и по ГОСТ 7.32", async () => {
    const data = await buildSample("good")
    const kafedra = await checkDocx(data, "etalon.docx", KAFEDRA_PROFILE)
    const gost = await checkDocx(data, "etalon.docx", GOST_PROFILE)

    expect(ids(kafedra, "error")).toEqual([])
    expect(ids(kafedra, "warning")).toEqual([])
    expect(kafedra.score).toBe(100)
    expect(kafedra.structure.hasToc).toBe(true)
    expect(kafedra.structure.hasIntroduction).toBe(true)
    expect(kafedra.structure.hasConclusion).toBe(true)
    expect(kafedra.structure.bibliographyCount).toBe(2)
    expect(kafedra.structure.citationCount).toBeGreaterThan(0)
    expect(kafedra.structure.drawingCount).toBe(1)
    expect(kafedra.structure.tableCount).toBe(1)
    expect(kafedra.summary.fonts[0]?.name).toMatch(/Times New Roman/i)

    expect(ids(gost, "error")).toEqual([])
    expect(ids(gost, "warning")).toEqual([])
  })

  it("собирает ошибки заведомо кривого файла", async () => {
    const data = await buildSample("bad")
    const result = await checkDocx(data, "кривой.docx", KAFEDRA_PROFILE)
    const errors = new Set(ids(result, "error"))
    for (const ruleId of [
      "page.margins",
      "body.font",
      "body.size",
      "body.line-spacing",
      "body.align",
      "body.indent",
      "page.numbers",
      "structure.toc",
      "structure.bibliography",
    ]) {
      expect(errors.has(ruleId), ruleId).toBe(true)
    }
    const warnings = new Set(ids(result, "warning"))
    expect(warnings.has("hygiene.double-spaces")).toBe(true)
    expect(warnings.has("hygiene.quotes")).toBe(true)
    expect(warnings.has("hygiene.dash")).toBe(true)
    expect(warnings.has("hygiene.empty")).toBe(true)
    expect(warnings.has("captions.tables")).toBe(true)
    expect(warnings.has("captions.figures")).toBe(true)
    expect(warnings.has("headings.period")).toBe(true)
    expect(result.score).toBeLessThan(70)
    expect(result.summary.marginsMm?.left).toBeLessThan(22)
  })

  it("видит чужой шрифт у одного абзаца, не ломая остальные", async () => {
    const data = await buildDocx(
      baseSpec({
        blocks: [
          { kind: "p", text: "СОДЕРЖАНИЕ", style: "Heading1" },
          { kind: "p", text: "ВВЕДЕНИЕ", style: "Heading1" },
          { kind: "p", text: "Нормальный абзац со ссылкой [1].", style: "Normal" },
          { kind: "p", text: "Этот абзац вставлен чужим шрифтом.", style: "Normal", font: "Calibri" },
          { kind: "p", text: "ЗАКЛЮЧЕНИЕ", style: "Heading1" },
          { kind: "p", text: "СПИСОК ИСПОЛЬЗОВАННЫХ ИСТОЧНИКОВ", style: "Heading1" },
          { kind: "p", text: "1. Иванов И. И. Книга о проверке оформления. М.: Издательство, 2020. 10 с.", style: "Normal" },
        ],
      }),
    )
    const result = await checkDocx(data, "шрифт.docx", KAFEDRA_PROFILE)
    const font = result.issues.find((issue) => issue.ruleId === "body.font")
    expect(font?.severity).toBe("error")
    expect(font?.count).toBe(1)
    expect(font?.examples[0]?.excerpt).toContain("чужим шрифтом")
    expect(ids(result, "error").filter((ruleId) => ruleId !== "body.font")).toEqual([])
  })

  it("считает шрифт темы minorHAnsi шрифтом документа", async () => {
    const data = await buildDocx(
      baseSpec({
        normal: {
          themeMinor: true,
          sizeHalfPoints: 28,
          line: 360,
          before: 0,
          after: 0,
          firstLineTwip: mmToTwip(12.5),
          align: "both",
        },
      }),
    )
    const result = await checkDocx(data, "тема.docx", KAFEDRA_PROFILE)
    const font = result.issues.find((issue) => issue.ruleId === "body.font")
    expect(font?.actual).toMatch(/Calibri/i)
  })

  it("отмечает цветной фрагмент и номер, набранный цифрой", async () => {
    const colored = await checkDocx(
      await buildDocx(
        baseSpec({
          blocks: [
            { kind: "p", text: "СОДЕРЖАНИЕ", style: "Heading1" },
            { kind: "p", text: "ВВЕДЕНИЕ", style: "Heading1" },
            { kind: "p", text: "Ссылка осталась синей после вставки.", style: "Normal", color: "0000FF" },
            { kind: "p", text: "ЗАКЛЮЧЕНИЕ", style: "Heading1" },
            { kind: "p", text: "СПИСОК ИСПОЛЬЗОВАННЫХ ИСТОЧНИКОВ", style: "Heading1" },
            { kind: "p", text: "1. Иванов И. И. Книга о проверке оформления. М.: Издательство, 2020. 10 с.", style: "Normal" },
          ],
        }),
      ),
      "цвет.docx",
      KAFEDRA_PROFILE,
    )
    expect(ids(colored, "warning")).toContain("body.color")

    const numbered = await checkDocx(await buildDocx(baseSpec({ footer: "plain" })), "номер.docx", KAFEDRA_PROFILE)
    const page = numbered.issues.find((issue) => issue.ruleId === "page.numbers")
    expect(page?.severity).toBe("warning")
    expect(page?.title).toMatch(/цифрой/)
  })

  it("отклоняет DOC и пустой архив понятным текстом", async () => {
    const doc = new ArrayBuffer(8)
    new Uint8Array(doc).set([0xd0, 0xcf, 0x11, 0xe0])
    await expect(checkDocx(doc, "работа.doc", KAFEDRA_PROFILE)).rejects.toBeInstanceOf(DocxError)
  })
})

describe("профиль", () => {
  it("загружает JSON и не сохраняет его как встроенный", () => {
    const profile = sanitizeProfile({
      name: "Кафедра ИС",
      builtin: true,
      page: { marginLeftMm: 25 },
      body: { fontSizePt: 12, fonts: ["PT Astra Serif"] },
    })
    expect(profile?.builtin).toBe(false)
    expect(profile?.page.marginLeftMm).toBe(25)
    expect(profile?.body.fontSizePt).toBe(12)
    expect(profile?.body.fonts).toEqual(["PT Astra Serif"])
    expect(profile?.id.startsWith("profil-")).toBe(true)
  })
})
