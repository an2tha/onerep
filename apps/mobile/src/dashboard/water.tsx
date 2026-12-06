import { Message, tr, translateError } from "@repo/ui/i18n"
import { useEffect, useState } from "react"
import { ArrowCounterClockwise, PintGlass, Plus } from "@phosphor-icons/react"
import { useQuery } from "convex/react"
import { Card, useReplayKey, tint, toast } from "@repo/ui"
import { api } from "../../../../convex/_generated/api"
import { useOfflineMutation } from "@/lib/use-offline-mutation"
import { useSmoothNavigate } from "@/lib/navigation"
import { hapticRain } from "@/lib/haptics"
import { cn } from "@/lib/utils"
import { announceOrbActivity } from "@/lib/orb-activity"
import {
  filledWaterGlassCount,
  nextGlassAmount,
  waterAmountNeededForGlass,
  WATER_GLASS_COUNT,
  waterGlassTargetMl,
} from "@/lib/water-glasses"
import { WATER_BG, WATER_COLOR } from "./constants"
import { formatWater } from "@/lib/measurement-system"
import { useWaterUnit } from "@/lib/use-water-unit"
import { dayHydrationMl, useHydrationEnabled } from "@/lib/hydration"

import {
  pendingWaterMl,
  reconcilePendingWater,
  type PendingWaterEntry,
} from "@/lib/pending-water"

type WaterEntry = { id: string; amountMl: number; loggedAt: string }

/** Keep queued entries by date and reconcile only their own server IDs. */
function useWaterDay(dateKey: string, rawEntries: WaterEntry[] | undefined) {
  const entries = rawEntries ?? []
  // Drinks counted toward hydration belong to the same day's figure, so the
  // widget and the Nutrition card cannot disagree about it.
  const foodEntries = useQuery(api.logs.foodLogs.getDay, { date: dateKey })
  const [pending, setPending] = useState<PendingWaterEntry[]>([])
  const remaining = reconcilePendingWater(pending, dateKey, entries)
  const pendingMl = pendingWaterMl(remaining, dateKey)

  useEffect(() => {
    if (!rawEntries) return
    setPending((previous) => {
      const next = reconcilePendingWater(previous, dateKey, rawEntries)
      return next.length === previous.length ? previous : next
    })
  }, [dateKey, rawEntries])

  return {
    entries,
    loaded: rawEntries !== undefined,
    pendingMl,
    totalMl: dayHydrationMl(entries, foodEntries) + pendingMl,
    queuePending: (entry: WaterEntry) =>
      setPending((previous) => [...previous, { ...entry, date: dateKey }]),
    clearPending: (id: string) =>
      setPending((previous) => previous.filter((entry) => entry.id !== id)),
  }
}

/**
 * Eight glasses, tappable in either direction. Tapping an empty one fills the
 * day up to that mark rather than adding a fixed amount, which is what people
 * actually mean when they reach for the fifth glass.
 */
export function WaterWidget({ dateKey }: { dateKey: string }) {
  const navigate = useSmoothNavigate()
  const preferences = useQuery(api.users.users.getPreferences)
  const waterUnit = useWaterUnit()
  const fmtWater = (ml: number) => formatWater(ml, waterUnit)
  const goalMl = preferences?.waterGoalMl ?? 2500

  const rawEntries = useQuery(api.logs.water.getDay, { date: dateKey })
  // Targeted add/remove, not a setDay rewrite of the whole day — a rewrite
  // races any glass logged from the drawer or a widget between read and write.
  const addWaterEntry = useOfflineMutation(
    api.logs.water.addEntry,
    "logs.water.addEntry"
  )
  const removeWaterEntry = useOfflineMutation(
    api.logs.water.removeEntry,
    "logs.water.removeEntry"
  )

  const { entries, loaded, pendingMl, totalMl, queuePending, clearPending } =
    useWaterDay(dateKey, rawEntries)
  const mlPerGlass = waterGlassTargetMl(goalMl, 1)
  const filledCount = filledWaterGlassCount(totalMl, goalMl)
  const rain = useReplayKey(1100)
  // Hydration is optional. With the tracker off this tile has nothing to show
  // and no way to log; the data behind it is untouched.
  const hydrationOn = useHydrationEnabled()
  if (!hydrationOn) return null

  function addWater(amountMl: number) {
    if (amountMl <= 0) return
    const entry = {
      id: crypto.randomUUID(),
      amountMl,
      loggedAt: new Date().toISOString(),
    }
    queuePending(entry)
    announceOrbActivity("log")
    void addWaterEntry({ date: dateKey, entry }).catch(() => {
      clearPending(entry.id)
      toast.error(translateError(tr("Could not save your water entry")))
    })
  }

  function addGlass() {
    // The drops and the buzz first, the mutation second: the network can take
    // its time, the hand cannot.
    rain.replay()
    hapticRain()
    addWater(nextGlassAmount(totalMl, goalMl, filledCount))
  }

  function removeLastEntry() {
    // A queued entry has no server row yet, so "newest loggedAt" would pick
    // the wrong one to undo. Wait for the day to settle instead.
    if (!loaded || pendingMl > 0 || entries.length === 0) return
    const newest = [...entries].sort((a, b) =>
      b.loggedAt.localeCompare(a.loggedAt)
    )[0]
    announceOrbActivity("delete")
    void removeWaterEntry({ date: dateKey, id: newest.id })
  }

  return (
    <Card className="dashboard-tile relative overflow-hidden">
      {/* The same row shape as the quick-log list above it: what it is, where
          it stands, and the button that moves it. The eight-segment bar was a
          third idiom on a screen that already had two. */}
      {/* A short shower across the row when a glass lands — nine drops, out
          of step with one another, gone before anyone decides to study it. */}
      {rain.active && (
        <span key={rain.key} className="water-rain" aria-hidden="true">
          {Array.from({ length: 9 }, (_, index) => (
            <span key={index} />
          ))}
        </span>
      )}

      <div className="relative flex min-h-14 items-center gap-3 px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => navigate("/nutrition")}
          aria-label={tr("Open water log")}
          className="min-w-0 flex-1 text-left"
        >
          <p className="native-row-title">{tr("Water")}</p>
          <p className="native-row-detail mt-0.5 tabular-nums">
            <Message
              text={"{{value0}} of {{value1}}"}
              values={{ value0: fmtWater(totalMl), value1: fmtWater(goalMl) }}
            />
          </p>
        </button>

        {/* The day as a slim bar rather than eight tap targets: one glance,
            and the adding happens on the button beside it. */}
        <span
          className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-muted/60 sm:w-24"
          aria-hidden="true"
        >
          <span
            className="block h-full rounded-full transition-[width] duration-500 ease-out"
            style={{
              width: `${Math.min(100, Math.round((totalMl / Math.max(1, goalMl)) * 100))}%`,
              backgroundColor: WATER_COLOR,
            }}
          />
        </span>

        {totalMl > 0 && pendingMl === 0 && (
          <button
            type="button"
            onClick={removeLastEntry}
            aria-label={tr("Remove last water entry")}
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground active:bg-muted active:text-foreground"
          >
            <ArrowCounterClockwise size={15} weight="bold" />
          </button>
        )}
        <button
          type="button"
          onClick={addGlass}
          disabled={!loaded}
          aria-label={tr("Add {{value0}} of water", {
            value0: fmtWater(mlPerGlass),
          })}
          className={cn(
            "motion-tactile flex size-11 shrink-0 items-center justify-center rounded-full disabled:opacity-40",
            rain.active && "water-add-splash"
          )}
          style={{ backgroundColor: WATER_BG, color: WATER_COLOR }}
        >
          <Plus size={16} weight="bold" />
        </button>
      </div>
    </Card>
  )
}

/** The half-width water tile, for the compact widget grid. */
export function WaterSmall({
  dateKey,
  goalMl,
}: {
  dateKey: string
  goalMl: number
}) {
  const [hoveredGlass, setHoveredGlass] = useState<number | null>(null)
  const waterUnit = useWaterUnit()
  const fmtWater = (ml: number) => formatWater(ml, waterUnit)
  const rawEntries = useQuery(api.logs.water.getDay, { date: dateKey })
  const addWaterEntry = useOfflineMutation(
    api.logs.water.addEntry,
    "logs.water.addEntry"
  )
  const removeWaterEntry = useOfflineMutation(
    api.logs.water.removeEntry,
    "logs.water.removeEntry"
  )
  const { entries, loaded, pendingMl, totalMl, queuePending, clearPending } =
    useWaterDay(dateKey, rawEntries)
  const filledCount = filledWaterGlassCount(totalMl, goalMl)
  const previewFilledCount =
    hoveredGlass === null
      ? filledCount
      : Math.max(filledCount, hoveredGlass + 1)

  function addWater(amountMl: number) {
    if (amountMl <= 0) return
    const entry = {
      id: crypto.randomUUID(),
      amountMl,
      loggedAt: new Date().toISOString(),
    }
    queuePending(entry)
    announceOrbActivity("log")
    void addWaterEntry({ date: dateKey, entry }).catch(() => {
      clearPending(entry.id)
      toast.error(translateError(tr("Could not save your water entry")))
    })
  }

  function fillToGlass(index: number) {
    addWater(waterAmountNeededForGlass(totalMl, goalMl, index + 1))
  }

  // Hydration is optional — see `WaterWidget` for why this is checked here.
  const hydrationOn = useHydrationEnabled()
  if (!hydrationOn) return null

  function removeLastGlass() {
    // Same as the row tile: an unsynced entry has no server id to remove.
    if (!loaded || pendingMl > 0 || entries.length === 0) return
    const newest = [...entries].sort((a, b) =>
      b.loggedAt.localeCompare(a.loggedAt)
    )[0]
    announceOrbActivity("delete")
    void removeWaterEntry({ date: dateKey, id: newest.id })
  }

  return (
    <Card className="dashboard-tile h-full">
      <div className="flex h-full flex-col justify-between px-3.5 py-3">
        <div className="flex items-start justify-between">
          <p className="text-[12px] font-semibold text-muted-foreground">
            {tr("Water")}
          </p>
          <p className="text-[11px] font-medium text-muted-foreground tabular-nums">
            {filledCount}/{WATER_GLASS_COUNT}
          </p>
        </div>
        <div>
          <div
            className="grid grid-cols-4 gap-1.5"
            onPointerLeave={() => setHoveredGlass(null)}
          >
            {Array.from({ length: WATER_GLASS_COUNT }, (_, i) => {
              const filled = i < filledCount
              const previewFilled = i < previewFilledCount
              return (
                <button
                  key={i}
                  disabled={!loaded}
                  onClick={filled ? removeLastGlass : () => fillToGlass(i)}
                  onPointerEnter={() => setHoveredGlass(i)}
                  onFocus={() => setHoveredGlass(i)}
                  onBlur={() => setHoveredGlass(null)}
                  className={cn(
                    "flex min-h-9 items-center justify-center rounded-lg transition-all active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-foreground disabled:opacity-40",
                    previewFilled ? "" : "bg-muted/45 active:bg-muted/70"
                  )}
                  style={
                    previewFilled
                      ? {
                          backgroundColor: tint(WATER_COLOR, 20),
                        }
                      : undefined
                  }
                  aria-label={
                    filled
                      ? tr("Remove glass")
                      : tr("Fill to {{value0}}", {
                          value0: fmtWater(waterGlassTargetMl(goalMl, i + 1)),
                        })
                  }
                >
                  <PintGlass
                    size={13}
                    weight={previewFilled ? "fill" : "regular"}
                    style={{ color: previewFilled ? WATER_COLOR : undefined }}
                    className={
                      previewFilled ? undefined : "text-muted-foreground/65"
                    }
                  />
                </button>
              )
            })}
          </div>
          <p className="mt-2 text-[11px] font-medium text-muted-foreground tabular-nums">
            {fmtWater(totalMl)} / {fmtWater(goalMl)}
          </p>
        </div>
      </div>
    </Card>
  )
}
