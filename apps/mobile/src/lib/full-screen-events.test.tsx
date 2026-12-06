import {
  afterAll,
  afterEach,
  beforeEach,
  expect,
  mock,
  setSystemTime,
  test,
} from "bun:test"
import { Window } from "happy-dom"
import {
  act,
  useEffect,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react"
import { getFunctionName } from "convex/server"
import { MemoryRouter } from "react-router"
import {
  MOMENT_IDS,
  type MomentFoodLog,
  type MomentWorkoutLog,
} from "@repo/models/moments"

const browser = new Window({ url: "http://localhost" })
const globals = {
  window: browser,
  document: browser.document,
  navigator: browser.navigator,
  HTMLElement: browser.HTMLElement,
  localStorage: browser.localStorage,
  IS_REACT_ACT_ENVIRONMENT: true,
}
const originalGlobals = new Map(
  Object.keys(globals).map((key) => [
    key,
    Object.getOwnPropertyDescriptor(globalThis, key),
  ])
)
for (const [key, value] of Object.entries(globals)) {
  Object.defineProperty(globalThis, key, { value, configurable: true })
}
// Exercise the launch timer without making every regression wait 3.5 seconds.
const schedule = browser.setTimeout.bind(browser)
browser.setTimeout = ((callback, delay, ...args) =>
  schedule(
    callback,
    delay === 3500 ? 0 : delay,
    ...args
  )) as typeof browser.setTimeout

type RecordEntry = {
  eventId: string
  key: string
  outcome: "shown" | "dismissed" | "resolved"
  shownAt: number
  updatedAt: number
}
let records: RecordEntry[] = []
let foodLogs: MomentFoodLog[] = []
let workoutLogs: MomentWorkoutLog[] = []
let authenticated = true
const record = mock(
  async (entry: Pick<RecordEntry, "eventId" | "key" | "outcome">) => {
    records = [
      ...records.filter(
        (item) => item.eventId !== entry.eventId || item.key !== entry.key
      ),
      { ...entry, shownAt: Date.now(), updatedAt: Date.now() },
    ]
  }
)
const originalConvex = { ...(await import("convex/react")) }
mock.module("convex/react", () => ({
  ...originalConvex,
  useConvexAuth: () => ({ isAuthenticated: authenticated }),
  useMutation: () => record,
  useQuery: (fn: Parameters<typeof getFunctionName>[0], args: unknown) => {
    if (args === "skip") return undefined
    switch (getFunctionName(fn)) {
      case "users/moments:listRecent":
        return records
      case "recovery:get":
        return { active: null, episodes: [] }
      case "restart:get":
        return { plan: null, nudgeDue: false }
      case "logs/foodLogs:getRecent":
        return foodLogs
      case "logs/workouts:getHistory":
        return workoutLogs
      case "logs/restDays:listSince":
      case "bodyProgress:list":
      case "users/weeklyTargets:listRecent":
        return []
      case "users/users:getEffectiveGoals":
        return { effective: { calories: 2000, protein: 150 } }
      case "users/users:getPreferences":
        return { weightUnit: "kg" }
      case "ai/coachReviews:latest":
        return null
      default:
        throw new Error(`Unexpected query: ${getFunctionName(fn)}`)
    }
  },
}))

const originalCheckIn = {
  ...(await import("@/components/moments/check-in-moment")),
}
const originalReport = {
  ...(await import("@/components/moments/weekly-report-moment")),
}
mock.module("@/components/moments/check-in-moment", () => ({
  CheckInMoment: ({
    variant,
    idleDates,
    onClose,
  }: ComponentProps<typeof originalCheckIn.CheckInMoment>) => (
    <div role="dialog" data-idle-dates={idleDates?.join(",")}>
      {variant}
      <button onClick={() => onClose("dismissed")}>Close</button>
    </div>
  ),
}))
mock.module("@/components/moments/weekly-report-moment", () => ({
  WeeklyReportMoment: ({
    report,
    onClose,
  }: ComponentProps<typeof originalReport.WeeklyReportMoment>) => (
    <div role="dialog">
      {report.weekKey}
      <button onClick={() => onClose("resolved")}>Done</button>
    </div>
  ),
}))
const {
  FullScreenEventProvider,
  useFullScreenEvent,
  useSuppressFullScreenEvents,
  useMomentPreview,
} = await import("./full-screen-events")
const { AppMoments } = await import("@/components/moments/app-moments")
const { createRoot } = await import("react-dom/client")
const roots: ReturnType<typeof createRoot>[] = []

beforeEach(() => {
  setSystemTime(new Date("2026-04-15T21:00:00"))
  records = []
  foodLogs = []
  workoutLogs = []
  authenticated = true
  record.mockClear()
})
afterEach(async () => {
  for (const root of roots.splice(0)) await act(async () => root.unmount())
  browser.document.body.innerHTML = ""
  setSystemTime()
})
afterAll(() => {
  mock.module("convex/react", () => originalConvex)
  mock.module("@/components/moments/check-in-moment", () => originalCheckIn)
  mock.module("@/components/moments/weekly-report-moment", () => originalReport)
  for (const [key, descriptor] of originalGlobals) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor)
    else Reflect.deleteProperty(globalThis, key)
  }
})

async function mount(children: ReactNode) {
  const container = document.createElement("div")
  document.body.append(container)
  const root = createRoot(container)
  roots.push(root)
  const render = async (content = children) => {
    await act(async () =>
      root.render(
        <MemoryRouter>
          <FullScreenEventProvider>{content}</FullScreenEventProvider>
        </MemoryRouter>
      )
    )
  }
  await render()
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5))
  })
  return { container, render }
}

function Event({
  id = "test",
  eventKey = "today",
  priority = 0,
}: {
  id?: string
  eventKey?: string | null
  priority?: number
}) {
  const event = useFullScreenEvent({ id, key: eventKey, priority })
  return event.active ? (
    <button onClick={() => event.close()}>{id}</button>
  ) : null
}

test("a shown write and a cleared trigger keep the screen open until explicit dismissal", async () => {
  const view = await mount(<Event />)
  expect(view.container.textContent).toBe("test")
  expect(record).toHaveBeenCalledWith({
    eventId: "test",
    key: "today",
    outcome: "shown",
  })
  await view.render(<Event eventKey={null} />)
  expect(view.container.textContent).toBe("test")
  await act(async () => view.container.querySelector("button")!.click())
  expect(view.container.textContent).toBe("")
  expect(record).toHaveBeenLastCalledWith({
    eventId: "test",
    key: "today",
    outcome: "dismissed",
  })
  await view.render(<Event />)
  expect(view.container.textContent).toBe("")
})

test("late higher priority events do not replace an open nudge or follow its dismissal", async () => {
  const view = await mount(<Event />)
  await view.render(
    <>
      <Event />
      <Event id="later" priority={100} />
    </>
  )
  expect(view.container.textContent).toBe("test")
  await act(async () => view.container.querySelector("button")!.click())
  expect(view.container.textContent).toBe("")
  expect(record).toHaveBeenCalledTimes(2)
})

test("seen events stay quiet on the next launch", async () => {
  records = [
    {
      eventId: "test",
      key: "today",
      outcome: "shown",
      shownAt: 1,
      updatedAt: 1,
    },
  ]
  const view = await mount(<Event />)
  expect(view.container.textContent).toBe("")
  expect(record).not.toHaveBeenCalled()
})

function Suppressor({ active }: { active: boolean }) {
  useSuppressFullScreenEvents(active)
  return null
}
test("suppression holds back new events and releases them afterwards", async () => {
  const view = await mount(
    <>
      <Suppressor active />
      <Event />
    </>
  )
  expect(view.container.textContent).toBe("")
  await view.render(
    <>
      <Suppressor active={false} />
      <Event />
    </>
  )
  expect(view.container.textContent).toBe("test")
})

function SuppressingSheet() {
  const event = useFullScreenEvent({ id: "sheet", key: "v1" })
  const [open, setOpen] = useState(false)
  useSuppressFullScreenEvents(open)
  useEffect(() => {
    if (event.active) setOpen(true)
  }, [event.active])
  return open ? (
    <button
      onClick={() => {
        event.close("resolved")
        setOpen(false)
      }}
    >
      Done
    </button>
  ) : null
}

test("a sheet can close its event while suppressing the layer", async () => {
  const view = await mount(<SuppressingSheet />)
  expect(view.container.textContent).toBe("Done")
  await act(async () => view.container.querySelector("button")!.click())
  expect(view.container.textContent).toBe("")
  expect(record).toHaveBeenLastCalledWith({
    eventId: "sheet",
    key: "v1",
    outcome: "resolved",
  })
  await view.render()
  expect(view.container.textContent).toBe("")
})

test("signing out releases the previous account's open event", async () => {
  const view = await mount(<Event />)
  expect(view.container.textContent).toBe("test")
  authenticated = false
  await view.render()
  expect(view.container.textContent).toBe("")
  authenticated = true
  records = []
  await view.render(<Event eventKey={null} />)
  expect(view.container.textContent).toBe("")
})

function Preview() {
  const { startPreview } = useMomentPreview()
  return (
    <>
      <button onClick={() => startPreview("test")}>Preview</button>
      <Event eventKey={null} />
    </>
  )
}
test("preview closes without recording a showing or an answer", async () => {
  const view = await mount(<Preview />)
  await act(async () => view.container.querySelector("button")!.click())
  expect(view.container.textContent).toBe("Previewtest")
  await act(async () => view.container.querySelectorAll("button")[1].click())
  expect(view.container.textContent).toBe("Preview")
  expect(record).not.toHaveBeenCalled()
})

for (const variant of [
  "missed-log",
  "training-lapse",
  "weekly-report",
] as const) {
  test(`${variant} retains its content after the server acknowledges the showing`, async () => {
    if (variant === "missed-log") {
      foodLogs = ["2026-04-12", "2026-04-13", "2026-04-14"].map((date) => ({
        date,
        entries: [{ loggedAt: `${date}T20:00:00` }],
      }))
    } else {
      workoutLogs = ["2026-04-01", "2026-04-03", "2026-04-10"].map((date) => ({
        date,
        exercises: [{ sets: [{ completed: true }] }],
      }))
    }
    if (variant !== "weekly-report") {
      records = [
        {
          eventId: MOMENT_IDS.weeklyReport,
          key: "2026-W15",
          outcome: "shown",
          shownAt: 1,
          updatedAt: 1,
        },
      ]
    }
    const view = await mount(<AppMoments />)
    const dialog = view.container.querySelector('[role="dialog"]')
    expect(dialog).not.toBeNull()
    const content = dialog!.outerHTML
    const expectedId =
      variant === "missed-log"
        ? MOMENT_IDS.missedLog
        : variant === "training-lapse"
          ? MOMENT_IDS.trainingLapse
          : MOMENT_IDS.weeklyReport
    expect(record.mock.calls[0][0]).toMatchObject({
      eventId: expectedId,
      outcome: "shown",
    })
    if (variant === "training-lapse")
      expect(dialog!.getAttribute("data-idle-dates")).toContain("2026-04-14")
    await view.render()
    expect(view.container.querySelector('[role="dialog"]')?.outerHTML).toBe(
      content
    )
    expect(record).toHaveBeenCalledTimes(1)
    await act(async () => view.container.querySelector("button")!.click())
    expect(view.container.querySelector('[role="dialog"]')).toBeNull()
    expect(record).toHaveBeenCalledTimes(2)
  })
}
