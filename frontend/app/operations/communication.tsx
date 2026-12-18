import { ActionButton } from "./pending";
import { Check } from "lucide-react";
import { useCopy, type ViewProps } from "./view";
import { Panel, Empty } from "@/components/ui";
import s from "./styles.module.css";
export function Communication({
  data,
  write,
  tab,
  text,
}: Pick<ViewProps, "write" | "data"> & {
  tab: string;
  text: (key: string) => string;
}) {
  const { tr, ar } = useCopy();
  const notice = tab === "inbox";
  return (
    <>
      {" "}
      {data.stats && tab === "home" && (
        <div className={s.metrics}>
          {[
            tr("Registrations", "الحجوزات"),
            tr("Arrived", "وصلوا"),
            tr("Inside now", "بالداخل حاليًا"),
            tr("Evaluations", "التقييمات"),
          ].map((label, i) => (
            <article key={label}>
              <span>{label}</span>
              <strong>
                {
                  [
                    data.stats?.registered,
                    data.stats?.arrived,
                    data.stats?.inside,
                    data.stats?.evaluations,
                  ][i]
                }
              </strong>
            </article>
          ))}
        </div>
      )}
      {notice && (
        <Panel title={tr("Inbox", "الإشعارات")}>
          {!data.notices.length && (
            <Empty>{tr("No updates yet.", "لسه مفيش إشعارات.")}</Empty>
          )}
          {data.notices.map((n) => (
            <div key={n.id} className={s.row}>
              <div>
                <strong>{text(n.kind)}</strong>
                <p>
                  {new Date(n.occurredAt).toLocaleString(
                    ar ? "ar-EG" : "en-GB",
                  )}
                </p>
              </div>
              {!n.read ? (
                <ActionButton
                  path={"notifications/" + n.id + "/read"}
                  method="PATCH"
                  className="btn outline"
                  onClick={() =>
                    write("notifications/" + n.id + "/read", {}, "PATCH")
                  }
                >
                  {tr("Mark read", "تمت القراءة")}
                </ActionButton>
              ) : (
                <Check size={18} />
              )}
            </div>
          ))}
        </Panel>
      )}
    </>
  );
}
