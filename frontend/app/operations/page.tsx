"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Script from "next/script";
import {
  Bell,
  RefreshCw,
  Wifi,
  WifiOff,
  ArrowUpRight,
  Radio,
  CheckCircle2,
  AlertCircle,
  X,
} from "lucide-react";
import { useCopy } from "./view";
import { Attendance } from "./attendance";
import { Venues } from "./venues";
import { Evaluation } from "./evaluation";
import { Communication } from "./communication";
import { Logo } from "@/components/ui";
import { LanguageSwitch } from "@/components/language-switch";
import {
  api,
  base,
  snapshot,
  type Demo,
  type Role,
  type Snapshot,
} from "./api";
import s from "./styles.module.css";
import { PendingContext, Rhythm, type PendingOperation } from "./pending";
type Socket = {
  on: (key: string, fn: () => void) => void;
  disconnect: () => void;
};
type Client = (url: string, options: { auth: { token: string } }) => Socket;
const words: Record<string, [string, string]> = {
  "event.published": ["Event published", "الفعالية اتنشرت"],
  "registration.confirmed": ["Pass confirmed", "اتأكد حجزك"],
  "registration.cancelled": ["Reservation cancelled", "اتلغى حجزك"],
  "visitor.checked_in": ["Entry recorded", "سجّلنا دخولك"],
  "visitor.checked_out": ["Exit recorded", "سجّلنا خروجك"],
  "awards.published": ["Final results published", "النتيجة النهائية اتنشرت"],
  HALL_OCCUPIED: [
    "Record all hall exits before deleting.",
    "سجّل خروج كل الزوار قبل حذف القاعة.",
  ],
  HALL_HAS_QUEUE: [
    "Clear the hall queue before deleting.",
    "لازم الطابور يفضى الأول.",
  ],
  HALL_HAS_ASSIGNMENTS: [
    "Release assigned booths before deleting.",
    "أخلِ الأجنحة المخصصة قبل حذف القاعة.",
  ],
  CAPACITY_BELOW_OCCUPANCY: [
    "Capacity cannot be below the number of visitors inside.",
    "السعة مينفعش تقل عن عدد الزوار جوه القاعة.",
  ],
  UNKNOWN_HALL: ["This hall no longer exists.", "القاعة دي مش موجودة."],
  HALL_OPERATION_BUSY: [
    "Another hall or scan operation is in progress. Try again shortly.",
    "في عملية تانية شغالة على القاعات أو الحضور. جرّب تاني بعد لحظات.",
  ],
  DEPENDENCY_UNAVAILABLE: [
    "A required service is offline. Try again shortly.",
    "في خدمة مطلوبة واقفة. جرّب تاني بعد شوية.",
  ],
  HALL_FULL: ["This hall is full.", "القاعة كاملة."],
  clipboard: [
    "Select the pass and copy it manually.",
    "حدّد الكود وانسخه يدويًا.",
  ],
  INVALID_PASS: [
    "This pass is invalid or cancelled.",
    "الكود غلط أو الحجز اتلغى.",
  ],
  EVENT_FULL: ["No places left.", "الأماكن خلصت."],
  ALREADY_INSIDE: ["Already checked in.", "الدخول متسجل بالفعل."],
  ENTRY_REQUIRED: ["Scan event entry first.", "سجّل دخول الفعالية الأول."],
  LEAVE_ZONE_FIRST: ["Scan the hall exit first.", "سجّل خروج القاعة الأول."],
  WRONG_ZONE: [
    "This visitor is in a different hall.",
    "الزائر مش في القاعة دي.",
  ],
  ALREADY_EXISTS: [
    "This record already exists.",
    "البيانات دي اتسجلت قبل كده.",
  ],
  ALREADY_PUBLISHED: [
    "Results are already published.",
    "النتائج اتنشرت بالفعل.",
  ],
  ROLE_FORBIDDEN: [
    "Your role cannot perform this action.",
    "الدور بتاعك مش مسموح له بالإجراء ده.",
  ],
  BOOTH_ASSIGNED: [
    "Release this booth before deleting.",
    "أخلِ الجناح من المشروع الأول قبل الحذف.",
  ],
  UNKNOWN_BOOTH: ["This booth no longer exists.", "الجناح ده مش موجود."],
  UNKNOWN_PROJECT: [
    "Choose a project from this event.",
    "اختار مشروع تابع للفعالية دي.",
  ],
  BOOTH_OCCUPIED: ["Choose a free booth.", "اختار جناح فاضي."],
  ALREADY_IN_HALL: ["You are already in this hall.", "إنت بالفعل جوه القاعة."],
  ALREADY_QUEUED: [
    "You are already waiting in a hall queue.",
    "إنت بالفعل مستني في طابور قاعة.",
  ],
  EVALUATIONS_PENDING: [
    "Complete the remaining scorecards first.",
    "لازم تخلص كل التقييمات الأول.",
  ],
  INVALID_INPUT: ["Check the form and try again.", "راجع البيانات وجرّب تاني."],
  INVALID_SESSION: [
    "Restart the local demo to renew your session.",
    "شغّل الديمو من جديد لتجديد الجلسة.",
  ],
  SERVICE_UNAVAILABLE: [
    "A service is offline. Retry shortly.",
    "في خدمة واقفة. جرّب تاني بعد شوية.",
  ],
};
export default function Operations() {
  const { tr, t, ar } = useCopy();
  const [demo, setDemo] = useState<Demo>();
  const [badLink, setBadLink] = useState(false);
  const [role, setRole] = useState<Role>("Organizer");
  const [data, setData] = useState<Snapshot>();
  const [tab, setTab] = useState("home");
  const [result, setResult] = useState("");
  const [pending, setPending] = useState<PendingOperation | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const writeLock = useRef(false);
  const deferredRefresh = useRef(false);
  const busy = pending !== null;
  const [socketLoaded, setSocketLoaded] = useState(false);
  const [live, setLive] = useState(false);
  const rev = useRef(0);
  const token = demo?.sessions.find((x) => x.role === role)?.token;
  useEffect(() => {
    let active = true;
    const key = location.hash.slice(1);
    if (
      location.hostname !== "localhost" ||
      location.port !== "3000" ||
      !/^[0-9a-f]{64}$/.test(key)
    ) {
      setBadLink(true);
      return;
    }
    api<Demo>(key, "local-session")
      .then((d) => {
        if (active) setDemo(d);
      })
      .catch(() => {
        if (active) setBadLink(true);
      });
    return () => {
      active = false;
    };
  }, []);
  const refresh = useCallback(
    async (source: "manual" | "initial" | "socket" | "write" = "manual") => {
      if (!token) return false;
      if (source === "socket" && writeLock.current) {
        deferredRefresh.current = true;
        return false;
      }
      const n = ++rev.current;
      setRefreshing(true);
      try {
        const next = await snapshot(token, role);
        if (n !== rev.current) return false;
        setData(next);
        return true;
      } catch (e) {
        if (n === rev.current && source !== "write")
          setResult((e as Error).message || "offline");
        return false;
      } finally {
        if (n === rev.current) setRefreshing(false);
      }
    },
    [token, role],
  );
  useEffect(() => {
    void refresh("initial");
    return () => {
      rev.current++;
    };
  }, [refresh]);
  useEffect(() => {
    if (!socketLoaded || !token) return;
    const io = (window as Window & { io?: Client }).io;
    if (!io) return;
    const connection = io(base, { auth: { token } });
    let timer: ReturnType<typeof setTimeout>;
    connection.on("connect", () => {
      setLive(true);
      void refresh("socket");
    });
    connection.on("disconnect", () => setLive(false));
    connection.on("changed", () => {
      clearTimeout(timer);
      timer = setTimeout(() => void refresh("socket"), 120);
    });
    return () => {
      clearTimeout(timer);
      connection.disconnect();
      setLive(false);
    };
  }, [token, refresh, socketLoaded]);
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
      deferredRefresh.current = false;
      const updated = await refresh("write");
      setResult(updated ? "ok" : "saved_stale");
      return true;
    } catch (e) {
      setResult((e as Error).message || "error");
      return false;
    } finally {
      writeLock.current = false;
      setPending(null);
      if (deferredRefresh.current) {
        deferredRefresh.current = false;
        void refresh("socket");
      }
    }
  }
  useEffect(() => {
    if (result !== "ok") return;
    const timer = setTimeout(() => setResult(""), 4500);
    return () => clearTimeout(timer);
  }, [result]);
  const text = (key: string) =>
    words[key]?.[ar ? 1 : 0] ??
    tr(
      "Could not finish. Check the connection and try again.",
      "الطلب ما كملش. راجع الاتصال وجرّب تاني.",
    );
  const admin = role === "Organizer";
  const unread = data?.notices.filter((n) => !n.read).length ?? 0;
  const showHall = tab === "venue" || (admin && tab === "home"),
    showAwards = tab === "judging" || (role === "Judge" && tab === "home");
  const menu = [
    [
      "home",
      admin
        ? tr("Floor plan", "القاعات")
        : role === "Visitor"
          ? tr("My pass", "تذكرتي")
          : role === "Staff"
            ? tr("Scanner", "المسح")
            : tr("Scorecards", "التقييم"),
    ],
    ...(!admin ? [["venue", tr("Floor plan", "القاعات")]] : []),
    ...(role !== "Judge"
      ? [["judging", tr("Judging & results", "التحكيم والنتائج")]]
      : []),
    ["inbox", tr("Inbox", "الإشعارات")],
  ];
  return (
    <main id="main-content" className={s.page}>
      {demo && (
        <Script
          src={base + "/socket.io/socket.io.js"}
          onReady={() => setSocketLoaded(true)}
        />
      )}
      <header className={s.top}>
        <Logo />
        <div className={s.line}>
          {demo && (
            <select
              disabled={busy}
              aria-label={tr("Preview role", "الدور")}
              value={role}
              onChange={(e) => {
                setRole(e.target.value as Role);
                setTab("home");
                setData(undefined);
                setResult("");
              }}
            >
              {demo.sessions.map((a) => (
                <option key={a.role} value={a.role}>
                  {t(a.role)}
                </option>
              ))}
            </select>
          )}
          <LanguageSwitch />
        </div>
      </header>
      <section className={s.hero}>
        <div>
          <div className={s.kicker}>
            <Radio size={16} />
            {tr(
              "LOCAL SESSION  /  OPERATIONS",
              "جلسة محلية  /  إدارة الفعالية",
            )}
          </div>
          <h1 dir="ltr">Deep Minds</h1>
          <span>
            {tr("Student project exhibition", "معرض مشاريع الطلبة")} ·{" "}
            {tr("University campus", "الحرم الجامعي")}
          </span>
        </div>
        <svg viewBox="0 0 360 180" aria-hidden="true" className={s.art}>
          {Array.from({ length: 19 }, (_, i) => (
            <path
              key={i}
              d={`M ${10 + i * 7} 212 C ${70 + i * 7} 148 ${24 + i * 11} 0 ${150 + i * 12} 32 S ${239 + i * 12} 202 ${407 + i * 7} 48`}
              fill="none"
              stroke={i % 5 === 0 ? "#F6E9DD" : "#E07A3F"}
              strokeWidth={i % 5 === 0 ? 2 : 1.3}
            />
          ))}
        </svg>
      </section>
      {!demo ? (
        <section className={s.wait} role="status">
          {badLink ? (
            <>
              <h2>
                {tr(
                  "Open the link from your terminal",
                  "افتح اللينك من التيرمينال",
                )}
              </h2>
              <p>
                {tr(
                  "Start the local services and use the complete private link printed under “Eight services ready”.",
                  "شغّل الخدمات وافتح اللينك كامل من تحت سطر Eight services ready.",
                )}
              </p>
            </>
          ) : (
            <>
              <Rhythm />
              {tr("Opening your session…", "بنفتح الجلسة…")}
            </>
          )}
        </section>
      ) : (
        <>
          <div className={s.toolbar}>
            <nav aria-label={tr("Event sections", "أقسام الفعالية")}>
              {menu.map(([id, label]) => (
                <button
                  key={id}
                  aria-pressed={tab === id}
                  onClick={() => {
                    setTab(id);
                    if (!writeLock.current) setResult("");
                  }}
                >
                  {id === "inbox" && <Bell size={16} />} {label}
                  {id === "inbox" && unread > 0 ? " (" + unread + ")" : ""}
                </button>
              ))}
            </nav>
            <div className={s.line}>
              <span className={s.live}>
                {live ? <Wifi size={17} /> : <WifiOff size={17} />}
                {live ? tr("Live", "مباشر") : tr("Manual", "يدوي")}
              </span>
              <button
                className={s.icon}
                aria-label={tr("Refresh", "تحديث")}
                disabled={busy || refreshing}
                aria-busy={refreshing && !busy}
                data-pending={(refreshing && !busy) || undefined}
                onClick={() => {
                  setResult("");
                  void refresh();
                }}
              >
                {refreshing && !busy ? <Rhythm /> : <RefreshCw size={17} />}
              </button>
            </div>
          </div>
          {!data ? (
            <div role="status" className={s.wait}>
              {result && !refreshing ? (
                tr("Refresh to retry.", "اضغط تحديث للمحاولة تاني.")
              ) : (
                <>
                  <Rhythm />
                  {tr("Loading your workspace…", "بنجهّز مساحة العمل…")}
                </>
              )}
            </div>
          ) : (
            <div className={s.content} key={role + tab}>
              <PendingContext.Provider value={pending}>
                <Communication
                  data={data}
                  write={write}
                  tab={tab}
                  text={text}
                />
                {(role === "Visitor" || role === "Staff") && tab === "home" && (
                  <Attendance
                    data={data}
                    role={role}
                    write={write}
                    setResult={setResult}
                  />
                )}
                {showHall && (
                  <Venues
                    data={data}
                    role={role}
                    write={write}
                    demo={demo}
                    clearFeedback={() => setResult("")}
                  />
                )}
                {showAwards && (
                  <Evaluation
                    data={data}
                    role={role}
                    write={write}
                    demo={demo}
                  />
                )}
              </PendingContext.Provider>
            </div>
          )}
        </>
      )}
      <div
        className={s.feedbackDock}
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {pending ? (
          <div className={s.pendingToast}>
            <div className={s.feedbackIcon}>
              <Rhythm />
            </div>
            <div className={s.feedbackText}>
              <strong>
                {pending.phase === "sending"
                  ? tr("Saving changes…", "جاري تنفيذ الطلب…")
                  : tr(
                      "Saved · refreshing data…",
                      "تم الحفظ · بنحدّث البيانات…",
                    )}
              </strong>
              <span>
                {pending.phase === "sending"
                  ? tr("Waiting for confirmation", "في انتظار تأكيد السيرفر")
                  : tr("Updating your workspace", "بنحدّث مساحة العمل")}
              </span>
            </div>
          </div>
        ) : result ? (
          <div
            className={
              result === "ok"
                ? s.good
                : result === "saved_stale"
                  ? s.warning
                  : s.error
            }
          >
            <div className={s.feedbackIcon}>
              {result === "ok" ? (
                <CheckCircle2 size={22} />
              ) : (
                <AlertCircle size={22} />
              )}
            </div>
            <div className={s.feedbackText}>
              <strong>
                {result === "ok"
                  ? tr("Saved", "تم الحفظ")
                  : result === "saved_stale"
                    ? tr("Saved · refresh needed", "تم الحفظ · محتاج تحديث")
                    : text(result)}
              </strong>
              {result === "saved_stale" && (
                <span>
                  {tr(
                    "Refresh to see the latest changes.",
                    "اضغط تحديث عشان تشوف آخر التغييرات.",
                  )}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setResult("")}
              aria-label={tr("Dismiss", "إغلاق")}
            >
              <X size={17} />
            </button>
          </div>
        ) : null}
      </div>
      <footer className={s.foot}>
        <span>
          {tr(
            "Local demo · Synthetic data only",
            "تجربة محلية · بيانات تجريبية فقط",
          )}
        </span>
        <a href="/workspace">
          {tr("Preview workspace", "واجهة العرض")} <ArrowUpRight size={15} />
        </a>
      </footer>
    </main>
  );
}
