"use client";

// Workspace → live Venue operations (operations-mvp).
// Renders the merged operations Venue screen (hall CRUD + booth CRUD) inside the workspace shell,
// backed by venue-service/crowd-service through the loopback gateway. The local demo session comes
// from /api/operations-session; when the operations demo is not running the screen explains how
// to start it. No hall/booth rules live here: venue-service remains the authority.
import { useCallback, useEffect, useRef, useState } from "react";
import Script from "next/script";
import { AlertCircle, CheckCircle2, RefreshCw, Wifi, WifiOff, X } from "lucide-react";
import { PageTitle } from "@/components/ui";
import type { Role as WorkspaceRole } from "@/lib/model";
import { useDemo } from "@/lib/store";
import { api, base, type Demo, type Role as OpsRole, type Snapshot } from "@/app/operations/api";
import { PendingContext, Rhythm, type PendingOperation } from "@/app/operations/pending";
import { Venues } from "@/app/operations/venues";
import { useCopy } from "@/app/operations/view";
import s from "@/app/operations/styles.module.css";

/** Workspace preview roles → operations demo roles. Exhibitors have no operations role: read-only floor plan. */
const OPS_ROLE: Record<WorkspaceRole, OpsRole> = {
  Organizer: "Organizer",
  Admin: "Organizer",
  Staff: "Staff",
  Visitor: "Visitor",
  Judge: "Judge",
  Exhibitor: "Staff",
};

/** Service error codes surfaced by venue-service / crowd-service, with bilingual explanations. */
const MESSAGES: Record<string, [string, string]> = {
  HALL_OCCUPIED: ["Visitors are still inside this hall. Record their exits first.", "في زوار لسه جوه القاعة. سجّل خروجهم الأول."],
  HALL_HAS_QUEUE: ["Visitors are waiting for this hall. Clear the queue first.", "في زوار مستنيين القاعة. لازم الطابور يفضى الأول."],
  HALL_HAS_ASSIGNMENTS: ["Release the assigned booths before deleting this hall.", "أخلِ الأجنحة المخصصة للمشاريع قبل حذف القاعة."],
  CAPACITY_BELOW_OCCUPANCY: ["Capacity cannot be below the number of visitors inside.", "السعة مينفعش تقل عن عدد الزوار جوه القاعة."],
  UNKNOWN_HALL: ["This hall no longer exists.", "القاعة دي مش موجودة."],
  HALL_OPERATION_BUSY: ["Another hall or scan operation is in progress. Try again shortly.", "في عملية تانية شغالة على القاعات أو الحضور. جرّب تاني بعد لحظات."],
  DEPENDENCY_UNAVAILABLE: ["A required service is offline. Try again shortly.", "في خدمة مطلوبة واقفة. جرّب تاني بعد شوية."],
  BOOTH_ASSIGNED: ["Release this booth before deleting.", "أخلِ الجناح من المشروع الأول قبل الحذف."],
  UNKNOWN_BOOTH: ["This booth no longer exists.", "الجناح ده مش موجود."],
  UNKNOWN_PROJECT: ["Choose a project from this event.", "اختار مشروع تابع للفعالية دي."],
  BOOTH_OCCUPIED: ["Choose a free booth.", "اختار جناح فاضي."],
  HALL_FULL: ["This hall is full.", "القاعة كاملة."],
  ALREADY_IN_HALL: ["You are already in this hall.", "إنت بالفعل جوه القاعة."],
  ALREADY_QUEUED: ["You are already waiting in a hall queue.", "إنت بالفعل مستني في طابور قاعة."],
  ALREADY_EXISTS: ["This record already exists.", "البيانات دي اتسجلت قبل كده."],
  ROLE_FORBIDDEN: ["Your role cannot perform this action.", "الدور بتاعك مش مسموح له بالإجراء ده."],
  INVALID_INPUT: ["Check the form and try again.", "راجع البيانات وجرّب تاني."],
  INVALID_SESSION: ["Restart the local demo (npm run demo) to renew the session.", "شغّل الديمو من جديد لتجديد الجلسة."],
  SERVICE_UNAVAILABLE: ["A service is offline. Retry shortly.", "في خدمة واقفة. جرّب تاني بعد شوية."],
  OPERATIONS_DEMO_OFFLINE: ["Start the local operations demo (npm run demo) first.", "شغّل الديمو المحلي (npm run demo) الأول."],
};

const errorCode = (e: unknown) => (e instanceof Error && e.message ? e.message : "SERVICE_UNAVAILABLE");

type Socket = {
  on: (key: string, fn: () => void) => void;
  disconnect: () => void;
};
type SocketClient = (url: string, options: { auth: { token: string } }) => Socket;

export function VenuesLive() {
  const { role: workspaceRole } = useDemo();
  const { t, tr } = useCopy();
  const opsRole = OPS_ROLE[workspaceRole];

  const [session, setSession] = useState<Demo>();
  const [data, setData] = useState<Snapshot>();
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const [pending, setPending] = useState<PendingOperation | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [socketLoaded, setSocketLoaded] = useState(false);
  const [live, setLive] = useState(false);
  const writeLock = useRef(false);
  const deferred = useRef(false);
  const loaded = useRef(false);
  const rev = useRef(0);

  const text = (key: string) => {
    const m = MESSAGES[key];
    return m
      ? tr(m[0], m[1])
      : tr("Could not finish. Check the connection and try again.", "الطلب ما كملش. راجع الاتصال وجرّب تاني.");
  };

  const loadSession = useCallback(async () => {
    setError("");
    try {
      const res = await fetch("/api/operations-session", { cache: "no-store" });
      const body = (await res.json().catch(() => ({}))) as Partial<Demo> & { code?: string };
      if (!res.ok || !Array.isArray(body.sessions)) throw new Error(body.code ?? "SERVICE_UNAVAILABLE");
      setSession({ projects: body.projects ?? [], judgeId: body.judgeId ?? "", sessions: body.sessions });
    } catch (e) {
      setError(errorCode(e));
    }
  }, []);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  const token = session?.sessions.find((x) => x.role === opsRole)?.token;

  const refresh = useCallback(async (quiet = false) => {
    if (!token) return false;
    const n = ++rev.current;
    if (!quiet) setRefreshing(true);
    try {
      const [zones, halls] = await Promise.all([api<Snapshot["zones"]>(token, "crowd"), api<Snapshot["halls"]>(token, "venues")]);
      if (n !== rev.current) return false;
      loaded.current = true;
      setData({ zones, halls, notices: [] });
      setError("");
      return true;
    } catch (e) {
      if (n === rev.current) {
        const code = errorCode(e);
        // A background socket refresh must not flip an already-loaded screen into an error state.
        if (!quiet || !loaded.current) setError(code);
        // A manual Refresh on a loaded screen reports failure through the feedback dock instead.
        if (!quiet && loaded.current) setResult(code);
      }
      return false;
    } finally {
      // Also clear the spinner when a quiet socket refresh supersedes an in-flight manual/initial one.
      if (n === rev.current) setRefreshing(false);
    }
  }, [token]);

  useEffect(() => {
    rev.current++;
    loaded.current = false;
    deferred.current = false;
    setData(undefined);
    setResult("");
    setRefreshing(false);
    setLive(false);
    if (token) {
      setError("");
      void refresh();
    }
    return () => {
      rev.current++;
    };
  }, [token, refresh]);

  async function write(path: string, body?: unknown, method = "POST") {
    if (!token || writeLock.current) return false;
    writeLock.current = true;
    rev.current++;
    setRefreshing(false);
    setPending({ path, method, phase: "sending" });
    setResult("");
    try {
      await api(token, path, method, body);
      setPending({ path, method, phase: "syncing" });
      deferred.current = false;
      const updated = await refresh();
      setResult(updated ? "ok" : "saved_stale");
      return true;
    } catch (e) {
      setResult(errorCode(e));
      return false;
    } finally {
      writeLock.current = false;
      setPending(null);
      if (deferred.current) {
        deferred.current = false;
        void refresh(true);
      }
    }
  }

  // REAL-TIME: the gateway emits "changed" to the signed-in event room after any successful
  // write (scans, queues, hall/booth edits). Refreshing here keeps the workspace Venue screen
  // live without polling; without the socket it degrades to manual refresh.
  useEffect(() => {
    if (!socketLoaded || !token) return;
    const io = (window as Window & { io?: SocketClient }).io;
    if (!io) return;
    const connection = io(base, { auth: { token } });
    let timer: ReturnType<typeof setTimeout>;
    connection.on("connect", () => {
      setLive(true);
      if (writeLock.current) deferred.current = true;
      else void refresh(true);
    });
    connection.on("disconnect", () => setLive(false));
    connection.on("changed", () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (writeLock.current) deferred.current = true;
        else void refresh(true);
      }, 120);
    });
    return () => {
      clearTimeout(timer);
      connection.disconnect();
      setLive(false);
    };
  }, [token, refresh, socketLoaded]);

  useEffect(() => {
    if (result !== "ok") return;
    const timer = setTimeout(() => setResult(""), 4500);
    return () => clearTimeout(timer);
  }, [result]);

  const retry = () => {
    if (session) {
      setError("");
      void refresh();
    } else {
      void loadSession();
    }
  };

  const status =
    pending?.phase === "sending"
      ? tr("Saving changes…", "جاري تنفيذ الطلب…")
      : tr("Saved · refreshing data…", "تم الحفظ · بنحدّث البيانات…");

  return (
    <>
      {session && <Script src={base + "/socket.io/socket.io.js"} onReady={() => setSocketLoaded(true)} />}
      <PageTitle
        eyebrow={t("03 / VENUE OPERATIONS")}
        title={t("Venue map")}
        description={t("Scan-based occupancy estimates, halls and booth allocation.")}
      />
      {!data && !error && (
        <div role="status" className={s.wait}>
          <Rhythm />
          {session ? tr("Loading halls…", "بنحمّل القاعات…") : tr("Opening the live venue operations…", "بنفتح عمليات القاعات المباشرة…")}
        </div>
      )}
      {!data && error && (
        <div role="alert" className={s.error}>
          <p>{text(error)}</p>
          <button type="button" className="btn outline" onClick={retry}>
            <RefreshCw size={15} /> {tr("Try again", "جرّب تاني")}
          </button>
        </div>
      )}
      {data && session && (
        <>
          <div className={s.venueSync}>
            <span className={s.live} role="status" aria-live="polite">
              {live ? <Wifi size={17} aria-hidden="true" /> : <WifiOff size={17} aria-hidden="true" />}
              {live ? tr("Live", "مباشر") : tr("Manual", "يدوي")}
            </span>
            <button
              type="button"
              className={"btn outline " + s.refreshButton}
              aria-label={tr("Refresh venue data", "تحديث بيانات القاعات")}
              disabled={!!pending || refreshing}
              aria-busy={refreshing && !pending}
              onClick={() => {
                setResult("");
                void refresh();
              }}
            >
              {refreshing && !pending ? <Rhythm /> : <RefreshCw size={16} aria-hidden="true" />}
              {tr("Refresh", "تحديث")}
            </button>
          </div>
          <PendingContext.Provider value={pending}>
            <Venues data={data} demo={session} role={opsRole} write={write} clearFeedback={() => setResult("")} />
          </PendingContext.Provider>
        </>
      )}
      {data && session && (pending || result) && (
        <div className={s.feedbackDock} role="status" aria-live="polite" aria-atomic="true">
          {pending ? (
            <div className={s.pendingToast}>
              <div className={s.feedbackIcon}>
                <Rhythm />
              </div>
              <div className={s.feedbackText}>
                <strong>{status}</strong>
              </div>
            </div>
          ) : (
            <div className={result === "ok" ? s.good : result === "saved_stale" ? s.warning : s.error}>
              <div className={s.feedbackIcon}>{result === "ok" ? <CheckCircle2 size={22} /> : <AlertCircle size={22} />}</div>
              <div className={s.feedbackText}>
                <strong>
                  {result === "ok"
                    ? tr("Saved", "تم الحفظ")
                    : result === "saved_stale"
                      ? tr("Saved · refresh needed", "تم الحفظ · محتاج تحديث")
                      : text(result)}
                </strong>
              </div>
              <button type="button" onClick={() => setResult("")} aria-label={tr("Dismiss", "إغلاق")}>
                <X size={17} />
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
