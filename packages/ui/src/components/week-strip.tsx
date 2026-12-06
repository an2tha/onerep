import { choice, tr } from "@repo/ui/i18n"
/**
 * A week of training, seven columns wide.
 *
 * Two measures, so two rows rather than one plot with two scales: sets per day
 * as bars against a shared maximum, and whether food was logged as a filled or
 * hollow dot beneath. Both draw in the app's ink at controlled opacity — a
 * single series needs no palette and no legend, and the heading above already
 * names what the bars are.
 *
 * Only the best day is labelled. A number over every bar is noise on a screen
 * nobody asked to see.
 *
 * Presentational: the caller supplies the days already summarised.
 */

export type WeekStripDay = {
  /** Only used as a React key; the strip does no date arithmetic. */
  date: string
  /** Single-letter weekday, for seven columns on a phone. */
  label: string
  sets: number
  loggedFood: boolean
}

export function WeekStrip({
  days,
  title = tr("Sets per day"),
  footnote = tr("Filled dot: food logged that day."),
}: {
  days: WeekStripDay[]
  title?: string
  footnote?: string
}) {
  const peak = Math.max(...days.map((day) => day.sets), 0)
  const peakIndex = peak > 0 ? days.findIndex((day) => day.sets === peak) : -1

  return (
    <figure className="m-0">
      <figcaption className="mb-2 flex items-baseline justify-between px-0.5">
        <span className="text-[13px] font-semibold">{title}</span>
        <span className="text-[12px] text-muted-foreground">
          {peak > 0
            ? tr("peak {{value0}}", { value0: peak })
            : tr("nothing logged")}
        </span>
      </figcaption>

      <div className="flex items-end gap-2">
        {days.map((day, index) => {
          const ratio = peak > 0 ? day.sets / peak : 0
          const isPeak = index === peakIndex
          return (
            <div
              key={day.date}
              className="flex min-w-0 flex-1 flex-col items-center"
            >
              <span
                className={
                  isPeak
                    ? "mb-1 text-[11px] font-semibold text-foreground tabular-nums"
                    : "mb-1 text-[11px] text-transparent tabular-nums"
                }
                aria-hidden={isPeak ? undefined : true}
              >
                {day.sets}
              </span>

              {/* The track keeps empty days visible as days, not as gaps. */}
              <div
                className="relative flex h-[76px] w-full items-end overflow-hidden rounded-full bg-foreground/[0.06] p-[2px]"
                role="img"
                aria-label={tr("{{value0}}: {{value1}} sets, {{value2}}", {
                  value0: day.label,
                  value1: day.sets,
                  value2: choice(
                    day.loggedFood ? "food logged" : "no food logged"
                  ),
                })}
              >
                {day.sets > 0 && (
                  <div
                    className={
                      isPeak
                        ? "w-full rounded-full bg-[var(--accent-workout)] transition-[height] duration-300"
                        : "w-full rounded-full bg-foreground/80 transition-[height] duration-300"
                    }
                    style={{ height: `${Math.max(12, ratio * 100)}%` }}
                  />
                )}
              </div>

              <span
                aria-hidden
                className={
                  day.loggedFood
                    ? "mt-2 h-[7px] w-[7px] rounded-full bg-[var(--accent-food)]"
                    : "mt-2 h-[7px] w-[7px] rounded-full border border-muted-foreground/50"
                }
              />
              <span
                className={
                  isPeak
                    ? "mt-1.5 text-[11px] font-semibold text-foreground"
                    : "mt-1.5 text-[11px] font-medium text-muted-foreground"
                }
              >
                {day.label}
              </span>
            </div>
          )
        })}
      </div>

      {footnote && (
        <p className="mt-2 px-0.5 text-[12px] text-muted-foreground">
          {footnote}
        </p>
      )}
    </figure>
  )
}
