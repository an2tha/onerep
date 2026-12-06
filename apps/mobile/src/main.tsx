import { RelaxedWorkoutIntro } from "./components/relaxed-workout-intro"
import { tr } from "@repo/ui/i18n"
import { CollapsingPageBar } from "./components/collapsing-page-bar"
import Journal from "./pages/Journal"
import Recovery from "./pages/Recovery"
import Restart from "./pages/Restart"
import { RecoveryReminderSync } from "./components/recovery/recovery-reminder-sync"
import {
  captureRouteSnapshot,
  restoreSnapshotScroll,
} from "./lib/route-snapshot"
import {
  StrictMode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { createRoot } from "react-dom/client"
import {
  createBrowserRouter,
  Navigate,
  useLocation,
  useMatches,
  useOutlet,
  useSearchParams,
} from "react-router"
import { RouterProvider } from "react-router/dom"
import { useConvexAuth } from "convex/react"
import { captureFeatureUsage, routePattern, trackUmami } from "@/lib/analytics"
import { ConvexBetterAuthProvider } from "@convex-dev/better-auth/react"
import { convexClient } from "@/lib/convex"
import { providerAuthClient, signOutApp } from "@/lib/auth-client"
import {
  loginPathForAuthRedirect,
  safeAuthRedirectPath,
} from "@/lib/auth-session"
import { WidgetDataSync } from "@/components/widget-data-sync"
import { HealthSync } from "@/components/health-sync"
import { CoachPushRegistration } from "@/components/coach-push-registration"
import { MealCategorySync } from "@/components/meal-category-sync"
import { RetentionTracking } from "@/components/retention-tracking"
import { useTheme } from "@repo/ui"

import "./styles/index.css"
import "./i18n"

declare global {
  interface Window {
    __onerepSignOut?: () => void | Promise<void>
  }
}

import App from "./App.tsx"
import AdminAnalytics from "./pages/AdminAnalytics"
import ExerciseDetail from "./pages/ExerciseDetail.tsx"
import EmailVerified from "./pages/EmailVerified.tsx"
import Login from "./pages/Login.tsx"
import ResetPassword from "./pages/ResetPassword.tsx"
import VerifyEmailRequired from "./pages/VerifyEmailRequired.tsx"
import OAuthConsent from "./pages/OAuthConsent.tsx"
import Training, { LegacyEnduranceRedirect } from "./pages/Training.tsx"
import HikingTrails, { SharedHikingTrail } from "./pages/HikingTrails.tsx"
import ActiveEnduranceWorkout from "./pages/ActiveEnduranceWorkout.tsx"
import NewPreset from "./pages/NewPreset.tsx"
import ActiveWorkout from "./pages/ActiveWorkout.tsx"
import QuickLogPreset from "./pages/QuickLogPreset.tsx"
import SnapAndLog from "./pages/SnapAndLog.tsx"
import SearchFoods from "./pages/SearchFoods.tsx"
import FoodReview from "./pages/FoodReview.tsx"
import Programmes from "./pages/Programmes.tsx"
import Nutrition from "./pages/Nutrition.tsx"
import MealPrep from "./pages/MealPrep.tsx"
import NutritionReport from "./pages/NutritionReport.tsx"
import Fasting from "./pages/Fasting.tsx"
import GroceryLists, { GroceryListDetail } from "./pages/GroceryList.tsx"
import SharedDiary, {
  SharedAccept,
  SharedDiaryDay,
} from "./pages/SharedDiary.tsx"
import CustomFoods from "./pages/CustomFoods.tsx"
import RecipesHub from "./pages/RecipesHub.tsx"
import Supplements from "./pages/Supplements.tsx"
import NewRecipe from "./pages/NewRecipe.tsx"
import RoutinesHub from "./pages/RoutinesHub.tsx"
import More from "./pages/More.tsx"
import Progress from "./pages/Progress.tsx"
import Health from "./pages/Health.tsx"
import HealthSleep from "./pages/health/Sleep.tsx"
import HealthRecovery from "./pages/health/Recovery.tsx"
import HealthActivity from "./pages/health/Activity.tsx"
import HealthBody from "./pages/health/Body.tsx"
import HealthHeart from "./pages/health/Heart.tsx"
import HealthNutrition from "./pages/health/Nutrition.tsx"
import HealthVitals from "./pages/health/Vitals.tsx"
import HealthMindfulness from "./pages/health/Mindfulness.tsx"
import HealthReproductive from "./pages/health/Reproductive.tsx"
import HealthTrends from "./pages/health/Trends.tsx"
import CoachCenter from "./pages/CoachCenter.tsx"
import Settings from "./pages/Settings.tsx"
import { AuthGuard } from "./components/auth-guard.tsx"
import { ErrorBoundary } from "./components/error-boundary.tsx"
import {
  ThemeProvider,
  Toaster,
  toast,
  dismissTopmost,
  EnergyUnitProvider,
  PALETTES,
} from "@repo/ui"
import { useEnergyUnit } from "@/lib/use-energy-unit"
import { AppVersionReport } from "@/components/app-version-report"
import { Capacitor } from "@capacitor/core"
import { App as CapacitorApp } from "@capacitor/app"
import { finishNativeOAuth, isAuthDeepLink } from "@/lib/native-oauth"
import { deepLinkToPath } from "./lib/deep-links"
import { hapticMedium, hapticSelection, hapticTap } from "./lib/haptics"
import { initializePwaInstallTracking } from "./lib/pwa-install"
import {
  activateWaitingServiceWorker,
  registerAppServiceWorker,
  reloadWhenServiceWorkerControlsPage,
  unregisterAppServiceWorker,
  type AppServiceWorkerRegistration,
} from "./lib/service-worker"
import { OfflineSyncIndicator } from "./components/offline-sync-indicator"
import { OnboardingMobile } from "./pages/OnboardingMobile.tsx"
import {
  BottomBar,
  BottomBarActionProvider,
  isTabActive,
} from "./components/bottom-bar"
import { useNativeTabBar } from "./lib/native-tab-bar"
import {
  clearRouteMotion,
  getRouteMotion,
  isTaskRoute,
  prefersReducedMotion,
  PRIMARY_TAB_ORDER,
  ROUTE_TRANSITION_MS,
  shouldShowBottomBar,
  shouldShowPageBar,
  useSmoothNavigate,
  type RouteMotion,
} from "./lib/navigation"
import { TourProvider } from "./components/walkthrough/tour-provider"
import { FullScreenEventProvider } from "./lib/full-screen-events"
import { AppMoments } from "./components/moments/app-moments"

initializePwaInstallTracking()

function PwaLifecycle() {
  useEffect(() => {
    if (!import.meta.env.PROD) return

    // Native apps use store-bundled assets. Remove service workers left by
    // older installs so they cannot serve cached executable assets.
    if (Capacitor.isNativePlatform()) {
      void unregisterAppServiceWorker()
      return
    }

    let disposed = false
    let registration: AppServiceWorkerRegistration | null = null
    const removeReloadListener = reloadWhenServiceWorkerControlsPage()

    const showUpdate = (nextRegistration: AppServiceWorkerRegistration) => {
      if (disposed) return
      toast.message(tr("A OneRep update is ready"), {
        id: "onerep-pwa-update",
        description: tr("Update now to use the latest version."),
        duration: Infinity,
        action: {
          label: tr("Update"),
          onClick: () => activateWaitingServiceWorker(nextRegistration),
        },
      })
    }

    void registerAppServiceWorker({
      onUpdate: showUpdate,
      onError: (error) =>
        console.warn("Service worker registration failed", error),
    }).then((nextRegistration) => {
      if (disposed || !nextRegistration) return
      registration = nextRegistration
    })

    const checkForUpdate = () => {
      if (document.visibilityState === "hidden") return
      void registration
        ?.update?.()
        .catch((error) =>
          console.warn("Service worker update check failed", error)
        )
    }
    const handleVisibilityChange = () => checkForUpdate()
    window.addEventListener("online", checkForUpdate)
    document.addEventListener("visibilitychange", handleVisibilityChange)
    const updateTimer = window.setInterval(checkForUpdate, 60 * 60 * 1000)

    return () => {
      disposed = true
      removeReloadListener?.()
      window.removeEventListener("online", checkForUpdate)
      document.removeEventListener("visibilitychange", handleVisibilityChange)
      window.clearInterval(updateTimer)
    }
  }, [])

  return null
}

type RouteTransitionKind =
  "tab" | "push" | "back" | "task" | "task-back" | "replace" | "replace-slow"

function classifyRouteTransition(
  fromPathname: string,
  toPathname: string,
  motion: RouteMotion
): { kind: RouteTransitionKind; direction: "left" | "right" | "up" } {
  if (motion === "replace") return { kind: "replace", direction: "up" }
  if (motion === "back" && isTaskRoute(fromPathname)) {
    return { kind: "task-back", direction: "up" }
  }
  if (motion === "back" && fromPathname === "/settings") {
    return { kind: "replace-slow", direction: "up" }
  }
  if (motion === "back") return { kind: "back", direction: "right" }
  if (isTaskRoute(toPathname)) return { kind: "task", direction: "up" }
  if (toPathname === "/settings")
    return { kind: "replace-slow", direction: "up" }

  const fromTab = PRIMARY_TAB_ORDER.indexOf(fromPathname)
  const toTab = PRIMARY_TAB_ORDER.indexOf(toPathname)
  if (motion === "switch" || (fromTab >= 0 && toTab >= 0)) {
    return {
      kind: "tab",
      direction:
        fromTab >= 0 && toTab >= 0 && toTab < fromTab ? "right" : "left",
    }
  }

  return { kind: "push", direction: "left" }
}
const ROUTE_MIN_READY_MS = 80
const ROUTE_FONT_WAIT_MS = 220
const ROUTE_IMAGE_WAIT_MS = 300
const ROUTE_LOADING_MARKER_WAIT_MS = 500
const AUTH_CALLBACK_TIMEOUT_MS = 12_000

type RouteTransitionState = {
  snapshot: ReturnType<typeof captureRouteSnapshot>
  fromKey: string
  fromPathname: string
  toKey: string
  ready: boolean
  kind: RouteTransitionKind
  direction: "left" | "right" | "up"
}

function waitForMs(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (signal.aborted || ms <= 0) {
      resolve()
      return
    }

    const timeout = window.setTimeout(resolve, ms)
    signal.addEventListener(
      "abort",
      () => {
        window.clearTimeout(timeout)
        resolve()
      },
      { once: true }
    )
  })
}

function waitForNextPaint(signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (signal.aborted) {
      resolve()
      return
    }

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => resolve())
    })
  })
}

async function waitForRouteImages(frame: HTMLElement, signal: AbortSignal) {
  const images = Array.from(frame.querySelectorAll("img")).filter(
    (image) => !image.complete
  )

  if (images.length === 0) return

  await Promise.race([
    Promise.all(
      images.map(
        (image) =>
          new Promise<void>((resolve) => {
            const done = () => resolve()
            image.addEventListener("load", done, { once: true })
            image.addEventListener("error", done, { once: true })
          })
      )
    ).then(() => undefined),
    waitForMs(ROUTE_IMAGE_WAIT_MS, signal),
  ])
}

function hasRouteLoadingMarkers(frame: HTMLElement) {
  return Boolean(
    frame.querySelector(
      '[role="status"], [aria-busy="true"], .animate-spin, .animate-pulse'
    )
  )
}

function waitForRouteLoadingMarkers(frame: HTMLElement, signal: AbortSignal) {
  if (!hasRouteLoadingMarkers(frame)) return Promise.resolve()

  return new Promise<void>((resolve) => {
    if (signal.aborted) {
      resolve()
      return
    }

    const observer = new MutationObserver(check)
    const maxTimeout = window.setTimeout(finish, ROUTE_LOADING_MARKER_WAIT_MS)

    function cleanup() {
      observer.disconnect()
      window.clearTimeout(maxTimeout)
      signal.removeEventListener("abort", finish)
    }

    function finish() {
      cleanup()
      resolve()
    }

    function check() {
      if (!hasRouteLoadingMarkers(frame)) finish()
    }

    observer.observe(frame, {
      attributes: true,
      childList: true,
      subtree: true,
      attributeFilter: ["aria-busy", "class", "role"],
    })
    signal.addEventListener("abort", finish, { once: true })
    check()
  })
}

async function waitForRouteContent(frame: HTMLElement, signal: AbortSignal) {
  const startedAt = performance.now()

  await waitForNextPaint(signal)

  if (document.fonts?.ready) {
    await Promise.race([
      document.fonts.ready,
      waitForMs(ROUTE_FONT_WAIT_MS, signal),
    ])
  }

  await waitForRouteImages(frame, signal)
  await waitForRouteLoadingMarkers(frame, signal)

  const elapsed = performance.now() - startedAt
  await waitForMs(ROUTE_MIN_READY_MS - elapsed, signal)
}

function NavSync() {
  const navigate = useSmoothNavigate()
  const location = useLocation()
  const outlet = useOutlet()
  const [routeTransition, setRouteTransition] =
    useState<RouteTransitionState | null>(null)
  const activeRouteFrameRef = useRef<HTMLDivElement | null>(null)
  const previousLocationKeyRef = useRef(location.key)
  const previousPathnameRef = useRef(location.pathname)
  const touchStartX = useRef<number | null>(null)
  const touchStartY = useRef<number | null>(null)
  const holdTimer = useRef<number | null>(null)
  const { identity, setIdentity, identities } = useTheme()
  // Capture before React removes the old outlet or resets the window scroll.
  const outgoingSnapshot =
    previousLocationKeyRef.current !== location.key &&
    activeRouteFrameRef.current
      ? captureRouteSnapshot(activeRouteFrameRef.current)
      : null
  const edge = 28
  const threshold = 72
  const showBottomBar = shouldShowBottomBar(location.pathname)
  const { isAuthenticated } = useConvexAuth()
  const showPageBar = shouldShowPageBar(location.pathname, isAuthenticated)
  // On iOS the floating native bar replaces the web one entirely; the web app
  // keeps routing, the native layer only draws and reports taps.
  const nativeTabBarActive = useNativeTabBar({
    pathname: location.pathname,
    visible: showBottomBar,
    onSelect: (path) => {
      if (location.pathname === path) return
      navigate(path, {
        motion: isTabActive(location.pathname, path) ? "back" : "switch",
      })
    },
  })
  const matches = useMatches()
  // The deepest match is the one holding the params; the layout route has none.
  const screen = routePattern(
    location.pathname,
    matches[matches.length - 1]?.params ?? {}
  )

  const setBottomBarAction = useCallback(
    (_action?: () => void) => undefined,
    []
  )

  useEffect(() => {
    function clearHold() {
      if (holdTimer.current != null) {
        window.clearTimeout(holdTimer.current)
        holdTimer.current = null
      }
    }

    function isInteractive(target: EventTarget | null) {
      return target instanceof Element
        ? Boolean(
            target.closest(
              "button, a, [role='button'], input, select, textarea, label"
            )
          )
        : false
    }

    function onPointerDown(event: PointerEvent) {
      if (!isInteractive(event.target)) return
      hapticTap()
      clearHold()
      holdTimer.current = window.setTimeout(() => {
        hapticMedium()
        holdTimer.current = null
      }, 420)
    }

    function onPointerEnd() {
      clearHold()
    }

    document.addEventListener("pointerdown", onPointerDown, {
      passive: true,
    })
    window.addEventListener("pointerup", onPointerEnd, { passive: true })
    window.addEventListener("pointercancel", onPointerEnd, { passive: true })

    return () => {
      clearHold()
      document.removeEventListener("pointerdown", onPointerDown)
      window.removeEventListener("pointerup", onPointerEnd)
      window.removeEventListener("pointercancel", onPointerEnd)
    }
  }, [])

  useEffect(() => {
    if (!import.meta.env.DEV) return

    function isEditableTarget(target: EventTarget | null) {
      if (!(target instanceof HTMLElement)) return false
      if (target.isContentEditable) return true
      return Boolean(
        target.closest("input, textarea, select, [contenteditable='true']")
      )
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.repeat) return
      if (event.key !== "e") return
      if (isEditableTarget(event.target)) return
      const currentIndex = identities.findIndex((i) => i.id === identity)
      const nextIndex = (currentIndex + 1) % identities.length
      setIdentity(identities[nextIndex].id)
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [identity, identities, setIdentity])

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" })
  }, [location.key])

  useEffect(() => {
    clearRouteMotion()
  }, [location.key])

  // One screen event per navigation, keyed on the route pattern rather than the
  // path, so `/foods/review/:id` is one row instead of one row per meal.
  useEffect(() => {
    trackUmami("screen_view", { screen })
  }, [location.key, screen])

  useLayoutEffect(() => {
    const previousKey = previousLocationKeyRef.current

    if (previousKey !== location.key) {
      const motion = getRouteMotion() ?? "forward"
      const transition = classifyRouteTransition(
        previousPathnameRef.current,
        location.pathname,
        motion
      )
      setRouteTransition(
        outgoingSnapshot && !prefersReducedMotion()
          ? {
              snapshot: outgoingSnapshot,
              fromKey: previousKey,
              fromPathname: previousPathnameRef.current,
              toKey: location.key,
              ready: false,
              ...transition,
            }
          : null
      )
      previousLocationKeyRef.current = location.key
      previousPathnameRef.current = location.pathname
    }
  }, [location.key, location.pathname, outgoingSnapshot])

  useEffect(() => {
    if (!routeTransition || routeTransition.toKey !== location.key) return

    const abortController = new AbortController()
    let finishTimeout: number | undefined

    async function finishWhenReady() {
      const frame = activeRouteFrameRef.current
      if (frame) {
        await waitForRouteContent(frame, abortController.signal)
      }

      if (abortController.signal.aborted) return

      setRouteTransition((current) =>
        current && current.toKey === location.key
          ? { ...current, ready: true }
          : current
      )

      finishTimeout = window.setTimeout(() => {
        setRouteTransition((current) =>
          current?.toKey === location.key ? null : current
        )
      }, ROUTE_TRANSITION_MS + 80)
    }

    void finishWhenReady()

    return () => {
      abortController.abort()
      if (finishTimeout != null) window.clearTimeout(finishTimeout)
    }
  }, [location.key, routeTransition?.toKey])

  function handleTouchStart(event: React.TouchEvent<HTMLDivElement>) {
    const touch = event.touches[0]
    // Interactive horizontal surfaces own swipes that start inside them.
    // This also keeps map panning from navigating away from a hike.
    if (
      (event.target as HTMLElement).closest?.(
        "[data-slide-delete], [data-horizontal-swipe], .leaflet-container"
      )
    ) {
      touchStartX.current = null
      touchStartY.current = null
      return
    }
    touchStartX.current = touch.clientX
    touchStartY.current = touch.clientY
  }

  function handleTouchEnd(event: React.TouchEvent<HTMLDivElement>) {
    if (touchStartX.current == null || touchStartY.current == null) return

    const touch = event.changedTouches[0]
    const deltaX = touch.clientX - touchStartX.current
    const deltaY = touch.clientY - touchStartY.current
    const startedLeftEdge = touchStartX.current <= edge
    const startedRightEdge = touchStartX.current >= window.innerWidth - edge

    touchStartX.current = null
    touchStartY.current = null

    if (Math.abs(deltaY) > 48 || Math.abs(deltaX) < threshold) return

    if (startedLeftEdge && deltaX > 0 && window.history.length > 1) {
      hapticSelection()
      navigate(-1, { motion: "back" })
      return
    }

    if (startedRightEdge && deltaX < 0) {
      hapticSelection()
      navigate(1, { motion: "forward" })
    }
  }

  const currentChromeState = routeTransition
    ? routeTransition.ready
      ? "ready"
      : "loading"
    : undefined
  return (
    <FullScreenEventProvider>
      <BottomBarActionProvider onActionChange={setBottomBarAction}>
        <TourProvider>
          <div
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="app-route-shell"
          >
            <div className="app-route-stack">
              {routeTransition?.snapshot && (
                <div
                  key={`from-${routeTransition.fromKey}`}
                  className="app-route-frame app-route-frame-previous"
                  data-route-path={routeTransition.fromPathname}
                  data-page-bar={routeTransition.snapshot.pageBar}
                  style={{
                    top: -routeTransition.snapshot.scrollY,
                    bottom: "auto",
                  }}
                  ref={(frame) =>
                    restoreSnapshotScroll(
                      frame,
                      routeTransition.snapshot.scroll
                    )
                  }
                  dangerouslySetInnerHTML={{
                    __html: routeTransition.snapshot.html,
                  }}
                  data-route-ready={routeTransition.ready ? "true" : undefined}
                  data-route-kind={routeTransition.kind}
                  data-route-direction={routeTransition.direction}
                  aria-hidden="true"
                  // aria-hidden alone leaves the outgoing screen focusable and
                  // tappable for the length of the transition.
                  inert
                />
              )}
              <div
                key={location.key}
                ref={activeRouteFrameRef}
                className="app-route-frame app-route-frame-current"
                data-page-bar={showPageBar ? "true" : undefined}
                data-route-path={location.pathname}
                data-route-kind={routeTransition?.kind}
                data-route-direction={routeTransition?.direction}
                data-route-loading={
                  routeTransition && !routeTransition.ready ? "true" : undefined
                }
                data-route-ready={routeTransition?.ready ? "true" : undefined}
              >
                {outlet}
              </div>
            </div>
          </div>
          {showPageBar && <CollapsingPageBar pathname={location.pathname} />}
          {showBottomBar && !nativeTabBarActive && (
            <BottomBar
              pathname={location.pathname}
              chromeState={currentChromeState}
            />
          )}
        </TourProvider>
        <RelaxedWorkoutIntro />
        <AppMoments />
        <RecoveryReminderSync />
      </BottomBarActionProvider>
    </FullScreenEventProvider>
  )
}

function AuthCallback() {
  const navigate = useSmoothNavigate()
  const [searchParams] = useSearchParams()
  const convexAuth = useConvexAuth()
  const nextPath = safeAuthRedirectPath(searchParams.get("next"))
  const method = searchParams.get("method")
  const isNewUser = searchParams.get("new") === "1"
  const capturedRef = useRef(false)
  const [stalled, setStalled] = useState(false)

  // The callback has no reason to spin forever. If the token handoff never
  // lands — a dropped connection mid-redirect is the usual culprit — offer a
  // way out instead of an eternal spinner.
  useEffect(() => {
    if (convexAuth.isAuthenticated) {
      setStalled(false)
      return
    }
    const timeout = window.setTimeout(
      () => setStalled(true),
      AUTH_CALLBACK_TIMEOUT_MS
    )
    return () => window.clearTimeout(timeout)
  }, [convexAuth.isAuthenticated])

  useEffect(() => {
    if (!convexAuth.isAuthenticated) return

    // Social sign-in only reaches here once the provider handoff succeeded, so
    // this is the first point where the event is true rather than attempted.
    if (method && !capturedRef.current) {
      capturedRef.current = true
      captureFeatureUsage(isNewUser ? "user_signed_up" : "user_signed_in", {
        method,
      })
    }
    navigate(nextPath, { replace: true })
  }, [convexAuth.isAuthenticated, isNewUser, method, navigate, nextPath])

  return (
    <div className="min-h-svh bg-background text-foreground">
      <main className="mx-auto flex min-h-svh w-full max-w-sm flex-col justify-center px-5 py-[var(--app-safe-bottom-lg)] short-phone:max-w-[23rem]">
        <header className="mb-8 flex flex-col items-center short-phone:mb-5">
          <img
            src="/app-icon.svg"
            alt=""
            className="h-11 w-11 rounded-full short-phone:h-9 short-phone:w-9"
          />
          <h1
            className="mt-4 text-[1.65rem] font-semibold tracking-tight short-phone:mt-3 short-phone:text-[1.45rem]"
            style={{ fontFamily: '"Instrument Sans Variable", sans-serif' }}
          >
            {tr("OneRep")}
          </h1>
        </header>

        <section className="rounded-[28px] border border-border/70 bg-card p-4 text-center shadow-[0_24px_70px_rgba(15,23,42,0.07)] dark:shadow-black/30 short-phone:rounded-[24px] short-phone:p-3.5">
          {stalled ? (
            <>
              <p className="text-[14px] font-semibold tracking-tight">
                {tr("Sign-in didn’t finish")}
              </p>
              <p className="mt-2 text-[13px] text-muted-foreground">
                {tr(
                  "Your connection dropped before your account came through. Try again once you have signal."
                )}
              </p>
              <button
                type="button"
                onClick={() => navigate(loginPathForAuthRedirect(nextPath))}
                className="native-primary-button mt-4 w-full"
              >
                {tr("Back to sign in")}
              </button>
            </>
          ) : (
            <>
              <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-muted-foreground/20 border-t-foreground" />
              <p className="mt-4 text-[14px] font-semibold tracking-tight">
                {tr("Finishing sign in...")}
              </p>
            </>
          )}
        </section>
      </main>
    </div>
  )
}

function LegacyNutritionRedirect() {
  const location = useLocation()
  return (
    <Navigate to={`/nutrition${location.search}${location.hash}`} replace />
  )
}

const router = createBrowserRouter([
  { path: "/developers", loader: () => { window.location.replace("/developers.html"); return null }, element: null },
  {
    element: <NavSync />,
    children: [
      {
        path: "/admin/analytics",
        element: (
          <AuthGuard>
            <ErrorBoundary label="Analytics">
              <AdminAnalytics />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/more",
        element: (
          <AuthGuard>
            <More />
          </AuthGuard>
        ),
      },
      {
        path: "/journal",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Journal")}>
              <Journal />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/",
        element: (
          <AuthGuard>
            <App />
          </AuthGuard>
        ),
      },
      {
        // The library moved into the Progress tab strip. Old links, old
        // shortcuts and anyone's muscle memory still land somewhere useful.
        path: "/exercises",
        element: <Navigate to="/progress?tab=exercises" replace />,
      },
      {
        path: "/exercises/:exerciseId",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Exercise")}>
              <ExerciseDetail />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/workouts",
        element: (
          <AuthGuard>
            <Training />
          </AuthGuard>
        ),
      },
      {
        path: "/endurance",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Endurance")}>
              <LegacyEnduranceRedirect />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/endurance/trails",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Hiking trails")}>
              <HikingTrails />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/trails/:token",
        element: (
          <ErrorBoundary label={tr("Shared hiking trail")}>
            <SharedHikingTrail />
          </ErrorBoundary>
        ),
      },
      {
        path: "/endurance/active",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Active Endurance Workout")}>
              <ActiveEnduranceWorkout />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/routines",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Routines")}>
              <RoutinesHub />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/workouts/new",
        element: (
          <AuthGuard>
            <NewPreset />
          </AuthGuard>
        ),
      },
      {
        path: "/workouts/edit/:id",
        element: (
          <AuthGuard>
            <NewPreset />
          </AuthGuard>
        ),
      },
      {
        path: "/onboarding",
        element: (
          <AuthGuard>
            <OnboardingMobile />
          </AuthGuard>
        ),
      },
      {
        path: "/workout/active",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Active Workout")}>
              <ActiveWorkout />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/workout/active/:presetId",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Active Workout")}>
              <ActiveWorkout />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        // Reconstructing a session that already happened. Same component in
        // retro mode; `?sessionId=` edits an existing log, `?preset=` seeds
        // from a plan, `?health=` seeds from a recorded Apple Health workout.
        path: "/workout/log/:date",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Retro Log")}>
              <ActiveWorkout />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        // The abridged preset logger: sets × reps × weight per exercise, with
        // "Customize" handing off to the full retro logger above.
        path: "/workout/log/:date/quick",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Quick Log")}>
              <QuickLogPreset />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/camera",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Snap & Log")}>
              <SnapAndLog />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/foods",
        element: (
          <AuthGuard>
            <LegacyNutritionRedirect />
          </AuthGuard>
        ),
      },
      {
        path: "/programmes",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Programmes")}><Programmes /></ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/nutrition",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Nutrition")}>
              <Nutrition />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/nutrition/meal-prep",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Meal prep")}>
              <MealPrep />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/nutrition/report",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Nutrition report")}>
              <NutritionReport />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/nutrition/fasting",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Fasting")}>
              <Fasting />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/nutrition/groceries",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Grocery list")}>
              <GroceryLists />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/nutrition/groceries/:id",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Grocery list")}>
              <GroceryListDetail />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/shared",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Shared diary")}>
              <SharedDiary />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        // Declared before "/shared/:ownerUserId" so "accept" is not read as an id.
        path: "/shared/accept",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Shared diary")}>
              <SharedAccept />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/shared/:ownerUserId",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Shared diary")}>
              <SharedDiaryDay />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/foods/custom",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Custom foods")}>
              <CustomFoods />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/recipes",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Recipes")}>
              <RecipesHub />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/water",
        element: (
          <AuthGuard>
            <LegacyNutritionRedirect />
          </AuthGuard>
        ),
      },
      {
        path: "/supplements",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Supplements")}>
              <Supplements />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/foods/search",
        element: (
          <AuthGuard>
            <SearchFoods />
          </AuthGuard>
        ),
      },
      {
        path: "/foods/review/:id",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Food Review")}>
              <FoodReview />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/foods/recipe/new",
        element: (
          <AuthGuard>
            {/* Every other route has one. Without it a throw here unmounts
                to whatever is above, which reads as "the pencil sent me back
                to Nutrition". */}
            <ErrorBoundary label={tr("Recipe")}>
              <NewRecipe />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/foods/recipe/:id",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Recipe")}>
              <NewRecipe />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/progress",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Goals")}>
              <Progress />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/health",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Health")}>
              <Health />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/health/strain",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Health strain")}>
              <HealthSleep strainMode />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/health/sleep",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Health sleep")}>
              <HealthSleep />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/health/recovery",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Health recovery")}>
              <HealthRecovery />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/health/activity",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Health activity")}>
              <HealthActivity />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/health/heart",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Health heart")}>
              <HealthHeart />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/health/body",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Health body")}>
              <HealthBody />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/health/nutrition",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Health nutrition")}>
              <HealthNutrition />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/health/vitals",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Health vitals")}>
              <HealthVitals />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/health/mindfulness",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Health mindfulness")}>
              <HealthMindfulness />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/health/reproductive",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Health cycle")}>
              <HealthReproductive />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/health/trends",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Health trends")}>
              <HealthTrends />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/restart",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Restart")}>
              <Restart />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/recovery",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Recovery")}>
              <Recovery />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/coach/*",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Coach")}>
              <CoachCenter />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        path: "/login",
        element: <Login />,
      },
      {
        path: "/sso-callback",
        element: <AuthCallback />,
      },
      {
        path: "/reset-password",
        element: <ResetPassword />,
      },
      {
        path: "/email-verified",
        element: <EmailVerified />,
      },
      {
        path: "/verify-email-required",
        element: <VerifyEmailRequired />,
      },
      {
        path: "/settings",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Settings")}>
              <Settings onClose={() => window.history.back()} />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
      {
        // Where /oauth/authorize sends the browser. Behind the guard on
        // purpose: an approval is only worth anything if we know whose it is,
        // and the sign-in detour returns here with the query string intact.
        // Older app bundles must never render a Coach grant as read-only.
        path: "/oauth/consent/coach?",
        element: (
          <AuthGuard>
            <ErrorBoundary label={tr("Connect app")}>
              <OAuthConsent />
            </ErrorBoundary>
          </AuthGuard>
        ),
      },
    ],
  },
])

// Android's back gesture, routed through one handler.
//
// With no listener at all the plugin sends back straight to the WebView's
// history, so a gesture made to close an open sheet closed the sheet *and*
// popped the route — one swipe that lands two screens away. Overlays register
// on the dismiss stack and get unwound first; only then does back mean back.
if (Capacitor.getPlatform() === "android") {
  void CapacitorApp.addListener("backButton", ({ canGoBack }) => {
    if (dismissTopmost()) return
    if (canGoBack) {
      window.history.back()
      return
    }
    void CapacitorApp.exitApp()
  })
}

// Widgets, the iOS Live Activity, and the Android ongoing notification all open
// the app via onerep://. Without an explicit listener the query string — which
// is what carries liveAction=complete|skipRest — is only delivered by accident.
if (Capacitor.isNativePlatform()) {
  let receivedAppUrl = false
  void CapacitorApp.addListener("appUrlOpen", ({ url }) => {
    receivedAppUrl = true
    // OAuth comes back through onerep://auth after a trip through the system
    // browser, carrying the one-time token that becomes the session. It has to
    // be redeemed before the router lands on /sso-callback, which waits on a
    // session that would otherwise never arrive.
    if (isAuthDeepLink(url)) {
      // Android's path. On iOS the callback never becomes a deep link at all:
      // ASWebAuthenticationSession hands it back inside openNativeOAuth.
      void finishNativeOAuth(url)
      return
    }
    const path = deepLinkToPath(url)
    if (!path) return
    // Replace, not push, when we are already on the target screen. The
    // notification's "Complete set" link lands on /workout/active while the
    // user is already there; pushing a second entry remounts the route and
    // throws away the in-progress workout before the liveAction handler can
    // read it.
    const samePath = router.state.location.pathname === path.split("?")[0]
    void router.navigate(path, samePath ? { replace: true } : undefined)
  })

  // Android's initial activity intent is exposed through getLaunchUrl, whereas
  // appUrlOpen handles subsequent intents. Avoid replaying a launch URL if a
  // newer (or retained iOS) event has already arrived.
  void CapacitorApp.getLaunchUrl()
    .then((launch) => {
      if (receivedAppUrl || !launch?.url) return
      const path = deepLinkToPath(launch.url)
      if (path) void router.navigate(path, { replace: true })
    })
    .catch((error: unknown) => {
      console.warn("Unable to read app launch URL", error)
    })
}

/** Feeds the user's energy-label preference to @repo/ui components. */
function EnergyUnitBridge({ children }: { children: ReactNode }) {
  return (
    <EnergyUnitProvider unit={useEnergyUnit()}>{children}</EnergyUnitProvider>
  )
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ConvexBetterAuthProvider
      client={convexClient}
      authClient={providerAuthClient}
    >
      <ThemeProvider identities={PALETTES}>
        <PwaLifecycle />
        <ErrorBoundary label={tr("the app")}>
          <OfflineSyncIndicator />
          <WidgetDataSync />
          <HealthSync />
          <CoachPushRegistration />
          <MealCategorySync />
          <RetentionTracking />
          <AppVersionReport />
          <EnergyUnitBridge>
            <RouterProvider router={router} />
          </EnergyUnitBridge>
          <Toaster
            position="top-center"
            offset="calc(env(safe-area-inset-top, 0px) + 12px)"
            mobileOffset="calc(env(safe-area-inset-top, 0px) + 12px)"
            richColors
          />
        </ErrorBoundary>
      </ThemeProvider>
    </ConvexBetterAuthProvider>
  </StrictMode>
)

window.__onerepSignOut = signOutApp
