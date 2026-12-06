import { Message, tr } from "@repo/ui/i18n"
import * as React from "react"
import { cn } from "../lib/utils"

export type LoginMode = "signin" | "signup"

type LoginFormProps = {
  mode?: LoginMode
  onSubmit: (email: string, password: string, name?: string) => Promise<void>
  onModeChange?: (mode: LoginMode) => void
  error?: string
  loading?: boolean
  className?: string
}

export function LoginForm({
  mode = "signin",
  onSubmit,
  onModeChange,
  error,
  loading,
  className,
}: LoginFormProps) {
  const [name, setName] = React.useState("")
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")

  const nameId = React.useId()
  const emailId = React.useId()
  const passwordId = React.useId()

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    await onSubmit(email, password, mode === "signup" ? name : undefined)
  }

  return (
    <div className={cn("w-full", className)}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        {mode === "signup" && (
          <div className="relative">
            <label
              htmlFor={nameId}
              className="absolute top-2.5 left-4 text-[12px] font-semibold text-muted-foreground select-none"
            >
              {tr("Name")}
            </label>
            <input
              id={nameId}
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={tr("What should we call you?")}
              required
              autoComplete="name"
              className="w-full rounded-2xl border border-border bg-[var(--surface-raised)] pt-7 pr-4 pb-3 pl-4 text-[16px] font-medium text-foreground transition-colors outline-none placeholder:text-muted-foreground/70 focus-visible:border-foreground focus-visible:ring-2 focus-visible:ring-foreground/20"
            />
          </div>
        )}

        <div className="relative">
          <label
            htmlFor={emailId}
            className="absolute top-2.5 left-4 text-[12px] font-semibold text-muted-foreground select-none"
          >
            {tr("Email")}
          </label>
          <input
            id={emailId}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={tr("you@example.com")}
            required
            autoComplete="email"
            className="w-full rounded-2xl border border-border bg-[var(--surface-raised)] pt-7 pr-4 pb-3 pl-4 text-[16px] font-medium text-foreground transition-colors outline-none placeholder:text-muted-foreground/70 focus-visible:border-foreground focus-visible:ring-2 focus-visible:ring-foreground/20"
          />
        </div>

        <div className="relative">
          <label
            htmlFor={passwordId}
            className="absolute top-2.5 left-4 text-[12px] font-semibold text-muted-foreground select-none"
          >
            {tr("Password")}
          </label>
          <input
            id={passwordId}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            required
            autoComplete={
              mode === "signin" ? "current-password" : "new-password"
            }
            className="w-full rounded-2xl border border-border bg-[var(--surface-raised)] pt-7 pr-4 pb-3 pl-4 text-[16px] font-medium text-foreground transition-colors outline-none placeholder:text-muted-foreground/70 focus-visible:border-foreground focus-visible:ring-2 focus-visible:ring-foreground/20"
          />
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-2xl border border-destructive/25 bg-destructive/10 px-4 py-3 text-[13px] font-medium text-destructive"
          >
            {error.trim() ||
              tr("We could not complete that request. Please try again.")}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="mt-1 h-[54px] w-full rounded-full bg-foreground text-[16px] font-semibold tracking-tight text-background shadow-[0_8px_22px_-12px_rgb(0_0_0/0.45)] transition-all active:scale-[0.985] active:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground disabled:opacity-50"
        >
          {loading
            ? mode === "signin"
              ? tr("Signing in…")
              : tr("Creating account…")
            : mode === "signin"
              ? tr("Sign in")
              : tr("Create account")}
        </button>
      </form>

      <div className="mt-5 text-center">
        {mode === "signin" ? (
          <p className="text-[13px] text-muted-foreground">
            <Message
              text={"No account? {{value0}}"}
              values={{
                value0: (
                  <button
                    type="button"
                    onClick={() => onModeChange?.("signup")}
                    className="min-h-11 px-1 font-semibold text-foreground transition-opacity active:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
                  >
                    {tr("Sign up →")}
                  </button>
                ),
              }}
            />
          </p>
        ) : (
          <p className="text-[13px] text-muted-foreground">
            <Message
              text={"Already a member? {{value0}}"}
              values={{
                value0: (
                  <button
                    type="button"
                    onClick={() => onModeChange?.("signin")}
                    className="min-h-11 px-1 font-semibold text-foreground transition-opacity active:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
                  >
                    {tr("Sign in →")}
                  </button>
                ),
              }}
            />
          </p>
        )}
      </div>
    </div>
  )
}
