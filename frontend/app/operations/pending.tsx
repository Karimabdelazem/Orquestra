"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ComponentProps,
  type ReactNode,
} from "react";
import s from "./styles.module.css";

export type PendingOperation = {
  path: string;
  method: string;
  phase: "sending" | "syncing";
};

export const PendingContext = createContext<PendingOperation | null>(null);

export function Rhythm() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    let visible = true;
    const sync = () => {
      element.dataset.paused = String(document.hidden || !visible);
    };
    const observer =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            sync();
          });
    observer?.observe(element);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      observer?.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  return (
    <span ref={ref} className={s.rhythm} aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

export function ActionButton({
  path,
  method = "POST",
  children,
  disabled,
  className = "",
  ...props
}: ComponentProps<"button"> & { path: string; method?: string }) {
  const pending = useContext(PendingContext);
  const active = pending?.path === path && pending.method === method;
  return (
    <button
      {...props}
      className={className + " " + s.actionButton}
      disabled={disabled || !!pending}
      aria-busy={active}
      data-pending={active || undefined}
    >
      <span className={s.actionLabel}>{children}</span>
      {active && (
        <span className={s.actionIndicator}>
          <Rhythm />
        </span>
      )}
    </button>
  );
}

export function ActionFields({
  path,
  method = "POST",
  children,
}: {
  path: string;
  method?: string;
  children: ReactNode;
}) {
  const pending = useContext(PendingContext);
  const active = pending?.path === path && pending.method === method;
  return (
    <fieldset className={"stack " + s.actionFields} disabled={active}>
      {children}
    </fieldset>
  );
}
