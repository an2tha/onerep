import { tr, uiLocale } from "@repo/ui/i18n"
import { ChartLineUp, Minus, Plus, X } from "@phosphor-icons/react"
import { cn } from "../../lib/utils"

export type CoachDashboardWidgetData = {
  _id: string
  title: string
  description: string
  kind: "stat" | "counter" | "progress" | "sparkline" | "decay"
  sourceMetricId: string
  metricStep: number
  unit: string
  accent: "food" | "water" | "workout" | "progress"
  target?: number
  halfLifeHours?: number
  sourceMetricTitle: string
  entries: Array<{ date: string; value: number }>
}

const accentClasses: Record<CoachDashboardWidgetData["accent"], string> = {
  food: "border-l-[var(--accent-food)]",
  water: "border-l-[var(--accent-water)]",
  workout: "border-l-[var(--accent-workout)]",
  progress: "border-l-[var(--accent-progress)]",
}

function compactNumber(value: number) {
  return new Intl.NumberFormat(uiLocale(), {
    maximumFractionDigits: value < 10 ? 1 : 0,
    notation: value >= 10_000 ? "compact" : "standard",
  }).format(value)
}

function linePath(values: number[], width = 120, height = 34) {
  if (values.length === 0) return ""
  const max = Math.max(...values, 1)
  const min = Math.min(...values, 0)
  const span = Math.max(max - min, 1)
  return values
    .map((value, index) => {
      const x =
        values.length === 1 ? width : (index / (values.length - 1)) * width
      const y = height - ((value - min) / span) * (height - 4) - 2
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join(" ")
}

function WidgetGraph({ widget }: { widget: CoachDashboardWidgetData }) {
  const current = widget.entries[0]?.value ?? 0
  const values =
    widget.kind === "decay"
      ? Array.from(
          { length: 7 },
          (_, index) =>
            current * Math.pow(0.5, (index * 2) / (widget.halfLifeHours ?? 5))
        )
      : [...widget.entries].reverse().map((entry) => entry.value)
  const path = linePath(values)

  return (
    <svg
      viewBox="0 0 120 36"
      className="h-9 w-full overflow-visible text-foreground"
      role="img"
      aria-label={
        widget.kind === "decay"
          ? tr("Estimated {{value0}} remaining over 12 hours", {
              value0: widget.sourceMetricTitle,
            })
          : tr("{{value0}} recent trend", { value0: widget.sourceMetricTitle })
      }
    >
      <path d="M0 34 H120" stroke="currentColor" strokeOpacity="0.1" />
      {path ? (
        <path
          d={path}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      ) : null}
    </svg>
  )
}

export function CoachDashboardWidgets({
  widgets,
  onRemove,
  onSetValue,
  className,
}: {
  widgets: CoachDashboardWidgetData[]
  onRemove: (widgetId: string) => void
  onSetValue: (metricId: string, value: number) => void
  className?: string
}) {
  if (widgets.length === 0) return null

  return (
    <div
      className={cn(
        "mx-[var(--app-page-x)] grid gap-2 md:mx-8 md:grid-cols-2",
        className
      )}
      aria-label={tr("Coach highlights")}
    >
      {widgets.map((widget) => {
        const current = widget.entries[0]?.value ?? 0
        const target = widget.target ?? 0
        const percentage =
          target > 0 ? Math.min(100, Math.max(0, (current / target) * 100)) : 0
        const remainingAtSixHours =
          widget.kind === "decay"
            ? current * Math.pow(0.5, 6 / (widget.halfLifeHours ?? 5))
            : null

        return (
          <article
            key={widget._id}
            className={cn(
              "group relative min-h-28 rounded-2xl border border-l-2 border-border bg-card px-4 py-3.5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]",
              accentClasses[widget.accent]
            )}
          >
            <button
              type="button"
              onClick={() => onRemove(widget._id)}
              className="absolute top-1 right-1 grid size-11 place-items-center rounded-full text-muted-foreground opacity-80 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-foreground md:opacity-0 md:group-hover:opacity-100"
              aria-label={tr("Remove {{value0}} from dashboard", {
                value0: widget.title,
              })}
            >
              <X size={14} weight="bold" />
            </button>

            <div className="pr-9">
              <p className="truncate text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">
                {widget.title}
              </p>
            </div>

            {widget.kind === "counter" ? (
              <div className="mt-2.5 flex items-center justify-between gap-3">
                <p className="text-[23px] leading-none font-bold tabular-nums">
                  {compactNumber(current)}
                  <span className="ml-1 text-[11px] font-semibold text-muted-foreground">
                    {widget.unit}
                  </span>
                </p>
                <div className="flex overflow-hidden rounded-full border border-border bg-[var(--surface-raised)]">
                  <button
                    type="button"
                    disabled={current <= 0}
                    onClick={() =>
                      onSetValue(
                        widget.sourceMetricId,
                        Math.max(0, current - widget.metricStep)
                      )
                    }
                    className="motion-tactile grid size-10 place-items-center focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-foreground disabled:opacity-25"
                    aria-label={tr(
                      "Subtract {{value0}} {{value1}} from {{value2}}",
                      {
                        value0: widget.metricStep,
                        value1: widget.unit,
                        value2: widget.title,
                      }
                    )}
                  >
                    <Minus size={13} weight="bold" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSetValue(
                        widget.sourceMetricId,
                        current + widget.metricStep
                      )
                    }
                    className="motion-tactile grid size-10 place-items-center border-l border-border focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-foreground"
                    aria-label={tr("Add {{value0}} {{value1}} to {{value2}}", {
                      value0: widget.metricStep,
                      value1: widget.unit,
                      value2: widget.title,
                    })}
                  >
                    <Plus size={13} weight="bold" />
                  </button>
                </div>
              </div>
            ) : widget.kind === "stat" ? (
              <div className="mt-2.5 flex items-end justify-between gap-3">
                <p className="text-[25px] leading-none font-bold tabular-nums">
                  {compactNumber(current)}
                  <span className="ml-1 text-[11px] font-semibold text-muted-foreground">
                    {widget.unit}
                  </span>
                </p>
                <ChartLineUp size={18} className="text-muted-foreground" />
              </div>
            ) : widget.kind === "progress" ? (
              <div className="mt-2.5">
                <div className="flex items-end justify-between gap-3">
                  <p className="text-[20px] leading-none font-bold tabular-nums">
                    {compactNumber(current)}
                    <span className="ml-1 text-[11px] text-muted-foreground">
                      {widget.unit}
                    </span>
                  </p>
                  <p className="text-[11px] text-muted-foreground tabular-nums">
                    {target > 0
                      ? tr("{{value0}}% of {{value1}}", {
                          value0: Math.round(percentage),
                          value1: compactNumber(target),
                        })
                      : tr("No target")}
                  </p>
                </div>
                <div
                  className="mt-2 h-1.5 overflow-hidden rounded-full bg-foreground/10"
                  role="progressbar"
                  aria-label={widget.title}
                  aria-valuenow={current}
                  aria-valuemin={0}
                  aria-valuemax={target || undefined}
                >
                  <span
                    className="block h-full rounded-full bg-foreground transition-[width] duration-300 motion-reduce:transition-none"
                    style={{ width: `${percentage}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="mt-2 grid grid-cols-[minmax(0,1fr)_5.5rem] items-end gap-3">
                <WidgetGraph widget={widget} />
                <div className="text-right">
                  <p className="text-[17px] leading-none font-bold tabular-nums">
                    {compactNumber(current)}
                    <span className="ml-0.5 text-[11px] text-muted-foreground">
                      {widget.unit}
                    </span>
                  </p>
                  <p className="mt-1 text-[11px] leading-tight text-muted-foreground">
                    {remainingAtSixHours == null
                      ? tr("{{value0}}-day view", {
                          value0: widget.entries.length,
                        })
                      : tr("~{{value0}} {{value1}} in 6h", {
                          value0: compactNumber(remainingAtSixHours),
                          value1: widget.unit,
                        })}
                  </p>
                </div>
              </div>
            )}

            <p className="mt-2 truncate text-[8.5px] text-muted-foreground/55">
              {widget.kind === "decay"
                ? tr("Estimate · {{value0}}h half-life", {
                    value0: widget.halfLifeHours ?? 5,
                  })
                : widget.description}
            </p>
          </article>
        )
      })}
    </div>
  )
}
