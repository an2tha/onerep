import { expect, test } from "@playwright/test"

test.use({ hasTouch: true, isMobile: true })

for (const viewport of [
  { width: 375, height: 667 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
]) {
  test(`Today supports touch scrolling at ${viewport.width}x${viewport.height}`, async ({ page, context, browserName }) => {
    test.skip(browserName !== "chromium", "Touch gesture synthesis requires Chromium")
    await page.setViewportSize(viewport)
    await page.goto("/tests/visual/fixtures/sleep.html?surface=dashboard")
    await page.getByRole("button", { name: "Customize summary" }).tap()
    for (const name of ["Training", "Nutrition", "Check-in"])
      await page.getByLabel(name, { exact: true }).check()
    await page.getByRole("button", { name: "Save summary" }).tap()
    await expect(page.getByRole("status")).toContainText("saved")
    await page.getByRole("heading", { name: "Daily summary", exact: true }).scrollIntoViewIfNeeded()
    const session = await context.newCDPSession(page)
    const summary = await page.locator(".today-insights").boundingBox()
    const pageStart = await page.evaluate(() => scrollY)
    await session.send("Input.synthesizeScrollGesture", {
      x: viewport.width / 2,
      y: Math.min(viewport.height - 60, summary!.y + 200),
      yDistance: -180,
      gestureSourceType: "touch",
      speed: 500,
    })
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(pageStart + 50)

    const timeline = page.getByRole("region", { name: "Day timeline", exact: true })
    await timeline.scrollIntoViewIfNeeded()
    await expect(timeline).toBeInViewport()
    await expect.poll(() => timeline.evaluate(el => el.scrollTop)).toBeGreaterThan(0)
    const box = await timeline.boundingBox()
    const start = await timeline.evaluate(el => el.scrollTop)
    const pageBeforeTimelineSwipe = await page.evaluate(() => scrollY)
    await session.send("Input.synthesizeScrollGesture", {
      x: box!.x + 20,
      y: Math.max(30, box!.y + box!.height / 2 - 80),
      yDistance: 160,
      gestureSourceType: "touch",
      speed: 500,
    })
    await expect.poll(() => timeline.evaluate(el => el.scrollTop)).toBeLessThan(start - 100)
    expect(await page.evaluate(() => scrollY)).toBeCloseTo(pageBeforeTimelineSwipe, 0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await page.screenshot({ path: `/tmp/onerep-touch-scroll-${viewport.width}.png` })
    await session.detach()
  })
}
