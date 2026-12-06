import { describe, expect, test } from "bun:test"
import { deepLinkToPath } from "../deep-links"

describe("deepLinkToPath", () => {
  test("maps the widget destinations", () => {
    expect(deepLinkToPath("onerep://today")).toBe("/")
    expect(deepLinkToPath("onerep://workouts")).toBe("/workouts")
    expect(deepLinkToPath("onerep://nutrition")).toBe("/nutrition")
    expect(deepLinkToPath("onerep://camera")).toBe("/camera")
    expect(deepLinkToPath("onerep:/camera")).toBe("/camera")
  })

  test("hands off to the dated workout logger, coach and progress", () => {
    expect(deepLinkToPath("onerep://workouts?logPast=2026-11-09")).toBe(
      "/workouts?logPast=2026-11-09"
    )
    expect(deepLinkToPath("onerep://coach")).toBe("/coach")
    expect(deepLinkToPath("onerep://progress")).toBe("/progress")
  })

  test("preserves the query string the live status actions rely on", () => {
    expect(deepLinkToPath("onerep://workout?slot=2&liveAction=complete")).toBe(
      "/workout/active?slot=2&liveAction=complete"
    )
    expect(deepLinkToPath("onerep://workout?slot=1&liveAction=skipRest")).toBe(
      "/workout/active?slot=1&liveAction=skipRest"
    )
  })

  test("leaves the auth callback to auth-redirects", () => {
    expect(deepLinkToPath("onerep://auth?code=abc")).toBeNull()
  })

  test("ignores foreign schemes and unknown hosts", () => {
    expect(deepLinkToPath("https://app.onerep.life/workout")).toBeNull()
    expect(deepLinkToPath("onerep://not-a-route")).toBeNull()
    expect(deepLinkToPath("not a url")).toBeNull()
  })

  test("handles the single-slash form some platforms deliver", () => {
    expect(deepLinkToPath("onerep:/nutrition")).toBe("/nutrition")
  })

  test("routes a diary invite link to the accept page", () => {
    expect(deepLinkToPath("onerep://shared/accept?token=abc")).toBe(
      "/shared/accept?token=abc"
    )
    expect(deepLinkToPath("onerep:/shared/accept?token=abc")).toBe(
      "/shared/accept?token=abc"
    )
    expect(deepLinkToPath("onerep://shared")).toBe("/shared")
  })

  test("subpaths on ordinary hosts are ignored rather than forwarded", () => {
    expect(deepLinkToPath("onerep://workout/extra")).toBe("/workout/active")
  })
})
