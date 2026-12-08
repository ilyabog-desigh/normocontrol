import { evaluate } from "./evaluate"
import { parseDocx } from "./parse-docx"
import { scoreIssues } from "./score"
import type { CheckResult, Profile } from "./types"
import { twipToMm } from "./units"

export async function checkDocx(data: ArrayBuffer, fileName: string, profile: Profile): Promise<CheckResult> {
  const started = performance.now()
  const model = await parseDocx(data, fileName)
  const evaluated = evaluate(model, profile)
  const main = model.sections.reduce<(typeof model.sections)[number] | undefined>((best, section) => {
    if (!best || section.paragraphCount >= best.paragraphCount) return section
    return best
  }, undefined)
  const totalChars = model.stats.fonts.reduce((sum, font) => sum + font.chars, 0)
  return {
    fileName,
    profile,
    issues: evaluated.issues,
    passed: evaluated.passed,
    score: scoreIssues(evaluated.issues),
    durationMs: Math.max(1, Math.round(performance.now() - started)),
    structure: evaluated.structure,
    summary: {
      marginsMm: main?.margins
        ? {
            top: twipToMm(main.margins.top),
            right: twipToMm(main.margins.right),
            bottom: twipToMm(main.margins.bottom),
            left: twipToMm(main.margins.left),
          }
        : undefined,
      pageMm:
        main?.widthTwip && main.heightTwip
          ? { width: twipToMm(main.widthTwip), height: twipToMm(main.heightTwip) }
          : undefined,
      wordCount: model.stats.wordCount,
      paragraphCount: model.paragraphs.length,
      fonts: model.stats.fonts.map((font) => ({
        ...font,
        share: totalChars === 0 ? 0 : font.chars / totalChars,
      })),
    },
  }
}
