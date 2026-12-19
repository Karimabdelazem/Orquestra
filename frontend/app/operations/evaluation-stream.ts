import {operationsRoot} from "./api";
import { useEffect, useState } from "react";

type Status = "connecting" | "live" | "offline";

export function useEvaluationStream(
  organizationId: string | undefined,
  enabled: boolean,
  refresh: () => Promise<boolean>,eventId?:string,
): Status {
  const [status, setStatus] = useState<Status>("connecting");
  useEffect(() => {
    if (!enabled || !organizationId) return;
    if (typeof EventSource === "undefined") {
      setStatus("offline");
      return;
    }
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let reconnect: ReturnType<typeof setTimeout>;
    let stream: EventSource | undefined;
    let refreshing = false;
    let pending = false;

    async function synchronize() {
      if (!active || refreshing) return;
      refreshing = true;
      pending = false;
      try {
        await refresh();
      } finally {
        refreshing = false;
        if (active && pending) schedule();
      }
    }
    function schedule() {
      if (!active) return;
      pending = true;
      clearTimeout(timer);
      timer = setTimeout(() => void synchronize(), 180);
    }
    function connect() {
      if (!active) return;
      setStatus("connecting");
      const connection = new EventSource(operationsRoot(organizationId!,eventId) + "/evaluation-stream");
      stream = connection;
      connection.addEventListener("ready", () => {
        if (!active || stream !== connection) return;
        setStatus("live");
        schedule(); // Recover changes missed while disconnected.
      });
      connection.addEventListener("evaluation-changed", schedule);
      connection.addEventListener("access-ended", () => {
        if (!active || stream !== connection) return;
        setStatus("offline");
        schedule(); // Refresh permissions and clear unauthorized snapshot data.
      });
      connection.onerror = () => {
        if (!active || stream !== connection) return;
        setStatus("offline");
        // EventSource handles ordinary disconnects itself. A terminal HTTP
        // error needs an explicit, bounded retry (no parallel connections).
        if (connection.readyState === EventSource.CLOSED) {
          connection.close();
          schedule();
          clearTimeout(reconnect);
          reconnect = setTimeout(connect, 8000);
        }
      };
    }
    connect();
    return () => {
      active = false;
      clearTimeout(timer);
      clearTimeout(reconnect);
      stream?.close();
      setStatus("connecting");
    };
  }, [organizationId, enabled, refresh,eventId]);
  return enabled ? status : "connecting";
}
