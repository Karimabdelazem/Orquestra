import { useState } from "react";
import { useCopy, inp, type ViewProps } from "./view";
import { Field, Panel } from "@/components/ui";
import s from "./styles.module.css";
import { Copy, Ticket, ScanLine } from "lucide-react";
import { ActionButton, ActionFields } from "./pending";
import { QRCodeSVG } from "qrcode.react";
export function Attendance({
  role,
  write,
  data,
  setResult,
}: Pick<ViewProps, "role" | "write" | "data"> & {
  setResult: (value: string) => void;
}) {
  const { t, tr } = useCopy();
  const [action, setAction] = useState("entry");
  const [copied, setCopied] = useState(false);
  if (role === "Visitor")
    return (
      <Panel title={tr("My event pass", "تذكرة الفعالية")}>
        {data.ticket ? (
          <div className={s.ticket}>
            <QRCodeSVG size={190} marginSize={3} value={data.ticket.pass} />
            <div className="stack">
              <strong>
                {(data.visit?.inside ?? data.ticket.inside)
                  ? tr("Inside", "بالداخل")
                  : tr("Outside event", "خارج الفعالية")}
              </strong>
              <code dir="ltr">{data.ticket.pass}</code>
              <div className={s.line}>
                <button
                  className="btn primary"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(data.ticket!.pass);
                      setCopied(true);
                    } catch {
                      setResult("clipboard");
                    }
                  }}
                >
                  <Copy size={16} />
                  {copied
                    ? tr("Copied", "اتنسخ")
                    : tr("Copy pass", "انسخ الكود")}
                </button>
                <ActionButton
                  path={"registrations/" + data.ticket.id}
                  method="DELETE"
                  disabled={data.ticket.inside || data.visit?.inside}
                  className="btn outline"
                  onClick={() => {
                    setCopied(false);
                    void write(
                      "registrations/" + data.ticket!.id,
                      undefined,
                      "DELETE",
                    );
                  }}
                >
                  {tr("Cancel reservation", "إلغاء الحجز")}
                </ActionButton>
              </div>
            </div>
          </div>
        ) : (
          <ActionButton
            path="registrations"
            className="btn primary"
            onClick={() => write("registrations", {})}
          >
            <Ticket size={18} />
            {tr("Reserve my pass", "احجز تذكرتي")}
          </ActionButton>
        )}
      </Panel>
    );
  return (
    <Panel
      title={tr("Check-in desk", "تسجيل الحضور")}
      description={tr(
        "Paste the visitor code or use a keyboard scanner.",
        "الصق كود الزائر أو استخدم قارئ باركود.",
      )}
    >
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          await write("checkins", {
            pass: inp(form, "pass"),
            action,
            scanId: crypto.randomUUID(),
            ...(action.startsWith("zone") ? { zoneId: inp(form, "zone") } : {}),
          });
        }}
      >
        <ActionFields path="checkins">
          <Field label={tr("Pass code", "كود التذكرة")}>
            <input
              autoComplete="off"
              dir="ltr"
              required
              name="pass"
              minLength={43}
              maxLength={43}
            />
          </Field>
          <Field label={tr("Scan type", "نوع الحركة")}>
            <select value={action} onChange={(e) => setAction(e.target.value)}>
              {["entry", "zone-enter", "zone-exit", "exit"].map((id, i) => (
                <option key={id} value={id}>
                  {t(
                    ["Event entry", "Zone entry", "Zone exit", "Event exit"][i],
                  )}
                </option>
              ))}
            </select>
          </Field>
          {action.startsWith("zone") && (
            <Field label={tr("Hall", "القاعة")}>
              <select name="zone" required>
                {data.zones.map((z) => (
                  <option value={z.id} key={z.id}>
                    {z.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <ActionButton path="checkins" className="btn primary">
            <ScanLine size={18} />
            {tr("Record scan", "سجّل الحركة")}
          </ActionButton>
        </ActionFields>
      </form>
    </Panel>
  );
}
