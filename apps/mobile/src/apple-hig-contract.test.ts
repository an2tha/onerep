import { describe, expect, test } from "bun:test"

const PALETTE_CSS = await Bun.file(
  new URL("../../../packages/ui/src/styles/palette.css", import.meta.url)
).text()
const UI_CSS = await Bun.file(
  new URL("../../../packages/ui/src/index.css", import.meta.url)
).text()
const MOBILE_MODALS_CSS = await Bun.file(
  new URL("../../../packages/ui/src/styles/mobile-modals.css", import.meta.url)
).text()
const MOBILE_ACTIONS_CSS = await Bun.file(
  new URL("../../../packages/ui/src/styles/mobile-actions.css", import.meta.url)
).text()
const MOBILE_INDEX_CSS = await Bun.file(
  new URL("./styles/index.css", import.meta.url)
).text()
const PAGE_CHROME_CSS = await Bun.file(
  new URL("./components/page-chrome.css", import.meta.url)
).text()
const ENDURANCE_CSS = await Bun.file(
  new URL("./styles/endurance-workout.css", import.meta.url)
).text()
const MOBILE_SHEET_TSX = await Bun.file(
  new URL("../../../packages/ui/src/components/mobile-sheet.tsx", import.meta.url)
).text()
const INFO_PLIST = await Bun.file(
  new URL("../ios/App/App/Info.plist", import.meta.url)
).text()
const SWAP_SHEET_TSX = await Bun.file(
  new URL("./components/swap-exercise-sheet.tsx", import.meta.url)
).text()
const COACH_WIDGETS_TSX = await Bun.file(
  new URL(
    "../../../packages/ui/src/components/home/coach-dashboard-widgets.tsx",
    import.meta.url
  )
).text()

function relativeLuminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrastRatio(a: string, b: string): number {
  const l1 = relativeLuminance(a)
  const l2 = relativeLuminance(b)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

function extractToken(css: string, sectionMarker: string, token: string): string {
  const start = css.indexOf(sectionMarker)
  expect(start).toBeGreaterThanOrEqual(0)
  const slice = css.slice(start, start + 5000)
  const match = slice.match(new RegExp(`${token}:\\s*(#[0-9a-fA-F]{6})`))
  expect(match).not.toBeNull()
  return match![1]
}

describe("Apple HIG design contracts", () => {
  test("light and dark palette tokens meet WCAG AA contrast (>= 4.5:1)", () => {
    const lightPanel = extractToken(PALETTE_CSS, ":root {", "--surface-panel")
    const lightSecondary = extractToken(PALETTE_CSS, ":root {", "--secondary")
    const lightMutedFg = extractToken(PALETTE_CSS, ":root {", "--muted-foreground")
    const lightTrainingHero = extractToken(PALETTE_CSS, ":root {", "--accent-training-hero")
    const lightRetro = extractToken(PALETTE_CSS, ":root {", "--accent-retro")
    const lightSchedule = extractToken(PALETTE_CSS, ":root {", "--accent-schedule")

    expect(contrastRatio(lightMutedFg, lightPanel)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(lightMutedFg, lightSecondary)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(lightTrainingHero, lightPanel)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(lightRetro, lightPanel)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(lightSchedule, lightPanel)).toBeGreaterThanOrEqual(4.5)

    const darkPanel = extractToken(PALETTE_CSS, ".dark {", "--surface-panel")
    const darkElevated = extractToken(PALETTE_CSS, ".dark {", "--surface-elevated")
    const darkMutedFg = extractToken(PALETTE_CSS, ".dark {", "--muted-foreground")
    expect(contrastRatio(darkMutedFg, darkPanel)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(darkMutedFg, darkElevated)).toBeGreaterThanOrEqual(4.5)
  })

  test("supports Increase Contrast and Reduce Transparency across palette and glass surfaces", () => {
    expect(PALETTE_CSS).toContain("@media (prefers-contrast: more)")
    expect(PALETTE_CSS).toContain("@media (prefers-reduced-transparency: reduce)")
    expect(MOBILE_MODALS_CSS).toContain("@media (prefers-contrast: more)")
    expect(MOBILE_MODALS_CSS).toContain("@media (prefers-reduced-transparency: reduce)")
    expect(MOBILE_ACTIONS_CSS).toContain("@media (prefers-contrast: more)")
    expect(MOBILE_ACTIONS_CSS).toContain("@media (prefers-reduced-transparency: reduce)")
    expect(PAGE_CHROME_CSS).toContain("prefers-reduced-transparency: reduce")
    expect(PAGE_CHROME_CSS).toContain("prefers-contrast: more")
    expect(ENDURANCE_CSS).toContain("prefers-reduced-transparency: reduce")
  })

  test("enforces Liquid Glass two-layer discipline (functional layer only, not content containers)", () => {
    const secondaryRouteSurfaceRule = MOBILE_INDEX_CSS.match(
      /:is\(\.app-surface, \.app-rail-surface, \.mobile-surface, \.native-group\)\s*\{[\s\S]*?\}/
    )?.[0]
    expect(secondaryRouteSurfaceRule).toBeDefined()
    expect(secondaryRouteSurfaceRule).not.toContain("backdrop-filter")

    const progressGroupRule = UI_CSS.match(
      /\.progress-page \.native-group\s*\{[\s\S]*?\}/
    )?.[0]
    expect(progressGroupRule).toBeDefined()
    expect(progressGroupRule).not.toContain("backdrop-filter")

    // Functional chrome bars carry Liquid Glass with Safari prefix
    expect(UI_CSS).toContain("-webkit-backdrop-filter: blur(24px) saturate(1.4);")
    expect(PAGE_CHROME_CSS).toContain("-webkit-backdrop-filter: blur(24px) saturate(1.4);")
  })

  test("keeps mobile typography at or above the 11pt iOS minimum", () => {
    expect(UI_CSS).not.toContain("font-size: 0.58rem;")
    expect(ENDURANCE_CSS).not.toContain("font-size: 10px;")
  })

  test("sheet grabber supports tap/keyboard detent cycling for VoiceOver", () => {
    expect(MOBILE_SHEET_TSX).toContain("handleGrabberClick")
    expect(MOBILE_SHEET_TSX).toContain("onClick={handleGrabberClick}")
  })

  test("iOS Info.plist does not opt out of current system design with UIDesignRequiresCompatibility", () => {
    expect(INFO_PLIST).not.toContain("UIDesignRequiresCompatibility")
  })

  test("SwapExerciseSheet uses semantic adaptive tokens instead of hardcoded dark-only white text", () => {
    expect(SWAP_SHEET_TSX).not.toContain("text-white")
    expect(SWAP_SHEET_TSX).not.toContain("bg-[#090d15]")
    expect(SWAP_SHEET_TSX).toContain("text-foreground")
  })

  test("Coach dashboard widgets stay at or above the 11pt iOS minimum font size", () => {
    expect(COACH_WIDGETS_TSX).not.toMatch(/text-\[(8|9|10)px\]/)
  })
})
