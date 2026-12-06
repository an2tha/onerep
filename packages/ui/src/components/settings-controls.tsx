import { tr } from "@repo/ui/i18n"
import { CheckCircle, Circle, Minus, Plus } from "@phosphor-icons/react"
import { useEffect, useRef, useState, type ReactNode } from "react"

import { cn } from "../lib/utils"

export function SettingsRow({
  label,
  detail,
  children,
}: {
  label: string
  detail?: string
  children: ReactNode
}) {
  return (
    <div className="native-list-row flex-wrap">
      <span className="min-w-[8rem] flex-1">
        <span className="native-row-title block">{label}</span>
        {detail && (
          <span className="native-row-detail mt-0.5 block">{detail}</span>
        )}
      </span>
      <div className="ml-auto max-w-full overflow-x-auto">{children}</div>
    </div>
  )
}

/**
 * One option in a radiogroup that is too tall to be a segmented control —
 * a title, an optional badge, and a line of explanation, with the whole card
 * as the hit target. Pair with a `role="radiogroup"` wrapper.
 */
export function SettingsChoiceRow({
  selected,
  title,
  detail,
  badge,
  disabled,
  onSelect,
}: {
  selected: boolean
  title: string
  detail: string
  badge?: string
  disabled?: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        "flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground disabled:opacity-50",
        selected
          ? "border-foreground/85 bg-[var(--surface-raised)] shadow-[0_6px_20px_-14px_rgb(0_0_0/0.28)]"
          : "border-border bg-[var(--surface-panel)] hover:border-foreground/35"
      )}
    >
      <span className="mt-0.5 shrink-0 text-foreground">
        {selected ? (
          <CheckCircle size={20} weight="fill" />
        ) : (
          <Circle
            size={20}
            weight="regular"
            className="text-muted-foreground"
          />
        )}
      </span>
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-[15px] leading-5 font-semibold text-foreground">
            {title}
          </span>
          {badge && (
            <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
              {badge}
            </span>
          )}
        </span>
        <span className="mt-1 block text-[13px] leading-5 break-all text-muted-foreground">
          {detail}
        </span>
      </span>
    </button>
  )
}

export function CompactSwitch({
  checked,
  onChange,
  onInteract,
  label,
  disabled = false,
}: {
  checked: boolean
  onChange?: (checked: boolean) => void
  onInteract?: () => void
  label?: string
  /** For a toggle that depends on another setting being on first. */
  disabled?: boolean
}) {
  const track = (
    <span
      className={cn(
        "pointer-events-none relative block h-8 w-[3.25rem] rounded-full transition-colors duration-200",
        checked ? "bg-[var(--status-success)]" : "bg-muted",
        disabled && "opacity-40"
      )}
    >
      <span
        className={cn(
          "absolute top-1 block size-6 rounded-full bg-white shadow-[0_2px_6px_rgb(0_0_0/0.24)] transition-transform duration-200 ease-[cubic-bezier(0.2,0.9,0.3,1)]",
          checked ? "translate-x-6" : "translate-x-1"
        )}
      />
    </span>
  )

  if (!onChange) {
    return (
      <span
        className="inline-flex h-11 w-14 shrink-0 items-center justify-center"
        aria-hidden
      >
        {track}
      </span>
    )
  }

  return (
    <span className="relative inline-flex h-11 w-14 shrink-0 items-center justify-center">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        /*
         * `role="switch"` replaces the checkbox's own mapping, so the ARIA
         * state has to be spelled out or assistive tech has nothing to read.
         *
         * It is also not enough on Android: a uiautomator dump of the running
         * app shows every one of these inputs as a node with
         * `checkable="false"` and no checked state at all, on the old build and
         * the new one alike. So nothing may treat this control as the platform's
         * account of whether a setting is on — the store is asked directly, in
         * src/lib/health-write-access.ts, and the answer is written out in words.
         */
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        className={cn(
          "h-11 w-14 cursor-pointer appearance-none rounded-full border-x-2 border-y-[6px] border-transparent bg-clip-padding transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground disabled:cursor-not-allowed",
          checked ? "bg-[var(--status-success)]" : "bg-muted",
          disabled && "opacity-40"
        )}
        onChange={(event) => {
          onInteract?.()
          onChange(event.currentTarget.checked)
        }}
      />
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute top-2.5 left-1.5 size-6 rounded-full bg-white shadow-[0_2px_6px_rgb(0_0_0/0.24)] transition-transform duration-200 ease-[cubic-bezier(0.2,0.9,0.3,1)]",
          checked && "translate-x-6",
          disabled && "opacity-40"
        )}
      />
    </span>
  )
}

export function SectionSaveButton({
  label,
  saving,
  onClick,
}: {
  label: string
  saving: boolean
  onClick: () => void
}) {
  // Settings saves previously reported only through a toast, which lands away
  // from the control you just used. The confirm keeps the answer in place.
  const [confirmed, setConfirmed] = useState(false)
  const wasSaving = useRef(saving)
  useEffect(() => {
    if (wasSaving.current && !saving) {
      setConfirmed(true)
      const timer = window.setTimeout(() => setConfirmed(false), 900)
      wasSaving.current = saving
      return () => window.clearTimeout(timer)
    }
    wasSaving.current = saving
  }, [saving])

  return (
    <div className="px-[var(--app-page-x)] pt-5">
      <button
        type="button"
        onClick={onClick}
        disabled={saving}
        aria-busy={saving}
        className={cn(
          "native-primary-button w-full disabled:opacity-50",
          confirmed && "motion-save-confirm"
        )}
      >
        {saving ? tr("Saving…") : confirmed ? tr("Saved") : label}
      </button>
    </div>
  )
}

export function NumberStepper({
  value,
  onChange,
  onInteract,
  suffix,
  min,
  max,
  step,
  label,
}: {
  value: number
  onChange: (value: number) => void
  onInteract?: () => void
  suffix?: string
  min: number
  max: number
  step: number
  label?: string
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(String(value))
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!editing) setDraft(String(value))
  }, [editing, value])

  function change(next: number) {
    onInteract?.()
    onChange(Math.max(min, Math.min(max, next)))
  }

  function commit() {
    const normalized = draft.trim()
    if (/^[+-]?\d+$/.test(normalized)) change(Number(normalized))
    else setDraft(String(value))
    setEditing(false)
  }

  return (
    <div className="inline-flex items-center overflow-hidden rounded-full border border-border bg-[var(--surface-raised)] shadow-[0_1px_2px_rgb(0_0_0/0.05)]">
      <button
        type="button"
        onClick={() => change(value - step)}
        disabled={value <= min}
        aria-label={
          label ? tr("Decrease {{value0}}", { value0: label }) : tr("Decrease")
        }
        className="flex size-11 items-center justify-center text-foreground transition-colors active:bg-[var(--surface-pressed)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-foreground disabled:pointer-events-none disabled:opacity-25"
      >
        <Minus size={14} weight="bold" />
      </button>
      <span className="h-5 w-px bg-[var(--divider)]" aria-hidden />
      {!editing ? (
        <button
          type="button"
          onClick={() => {
            setEditing(true)
            setDraft(String(value))
            setTimeout(() => {
              inputRef.current?.focus()
              inputRef.current?.select()
            }, 0)
          }}
          aria-label={
            label
              ? tr("Edit {{value0}}, current value {{value1}}", {
                  value0: label,
                  value1: value,
                })
              : tr("Edit value {{value0}}", { value0: value })
          }
          className="relative flex min-h-11 min-w-[68px] flex-col items-center justify-center px-2.5 transition-colors active:bg-[var(--surface-pressed)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-foreground"
        >
          <span className="text-[15px] leading-none font-semibold tabular-nums">
            {value}
          </span>
          {suffix && (
            <span className="mt-0.5 text-[12px] font-medium text-muted-foreground">
              {suffix}
            </span>
          )}
        </button>
      ) : (
        <div className="flex min-h-11 min-w-[68px] flex-col items-center justify-center bg-muted/60 px-2.5 ring-1 ring-inset ring-foreground/35">
          <input
            ref={inputRef}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === "Enter") commit()
              if (event.key === "Escape") {
                setDraft(String(value))
                setEditing(false)
              }
            }}
            aria-label={label || tr("Value")}
            className="w-12 bg-transparent text-center text-[15px] leading-none font-semibold tabular-nums focus:outline-none"
          />
          {suffix && (
            <span className="mt-0.5 text-[12px] font-medium text-muted-foreground">
              {suffix}
            </span>
          )}
        </div>
      )}
      <span className="h-5 w-px bg-[var(--divider)]" aria-hidden />
      <button
        type="button"
        onClick={() => change(value + step)}
        disabled={value >= max}
        aria-label={
          label ? tr("Increase {{value0}}", { value0: label }) : tr("Increase")
        }
        className="flex size-11 items-center justify-center text-foreground transition-colors active:bg-[var(--surface-pressed)] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-foreground disabled:pointer-events-none disabled:opacity-25"
      >
        <Plus size={14} weight="bold" />
      </button>
    </div>
  )
}

export function SegmentedControl<T extends string>({
  label,
  value,
  onChange,
  onInteract,
  options,
}: {
  label: string
  value: T
  onChange: (value: T) => void
  onInteract?: () => void
  options: Array<{ value: T; label: string }>
}) {
  return (
    <div
      className="app-segmented auto-cols-fr grid-flow-col"
      role="group"
      aria-label={label}
    >
      {options.map((option) => (
        <button
          type="button"
          key={option.value}
          aria-pressed={value === option.value}
          data-active={value === option.value}
          onClick={() => {
            onInteract?.()
            onChange(option.value)
          }}
          className="app-segmented-button whitespace-nowrap"
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
