import { useContext, useState } from "react";
import { useCopy, inp, type ViewProps } from "./view";
import { Field, Panel, Empty } from "@/components/ui";
import s from "./styles.module.css";
import { ActionButton, ActionFields, PendingContext } from "./pending";
import { MapPin, Pencil, Trash2 } from "lucide-react";
type Zone = ViewProps["data"]["zones"][number];
type Booth = ViewProps["data"]["halls"][number]["booths"][number];
function HallManagement({
  zone,
  booths,
  write,
  clearFeedback,
}: {
  zone: Zone;
  booths: Booth[];
  write: ViewProps["write"];
  clearFeedback: () => void;
}) {
  const { tr } = useCopy();
  const pending = useContext(PendingContext);
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const path = "venues/" + zone.id;
  const assigned = booths.some((booth) => booth.projectId !== null);
  const blocked =
    zone.occupied > 0
      ? tr(
          "Visitors are still inside this hall. Record their exits first.",
          "في زوار لسه جوه القاعة. سجّل خروجهم الأول.",
        )
      : zone.waiting > 0
        ? tr(
            "Visitors are waiting for this hall. Clear the queue first.",
            "في زوار مستنيين القاعة. لازم الطابور يفضى الأول.",
          )
        : assigned
          ? tr(
              "Release the assigned booths before deleting this hall.",
              "أخلِ الأجنحة المخصصة للمشاريع قبل حذف القاعة.",
            )
          : "";
  return (
    <div className={s.hallManage}>
      <div className={s.row}>
        <strong>{tr("Manage hall", "إدارة القاعة")}</strong>
        <div className={s.line}>
          <button
            type="button"
            className="btn outline"
            disabled={!!pending}
            onClick={() => {
              clearFeedback();
              setMode("edit");
            }}
            aria-expanded={mode === "edit"}
          >
            <Pencil size={15} /> {tr("Edit hall", "تعديل القاعة")}
          </button>
          <button
            type="button"
            className={"btn outline " + s.danger}
            disabled={!!pending}
            onClick={() => {
              clearFeedback();
              setMode("delete");
            }}
            aria-expanded={mode === "delete"}
          >
            <Trash2 size={15} /> {tr("Delete hall", "حذف القاعة")}
          </button>
        </div>
      </div>
      {mode === "edit" && (
        <form
          className={"stack " + s.hallForm}
          onSubmit={async (e) => {
            e.preventDefault();
            const f = e.currentTarget;
            if (
              await write(
                path,
                { name: inp(f, "name"), capacity: Number(inp(f, "capacity")) },
                "PATCH",
              )
            )
              setMode("view");
          }}
        >
          <ActionFields path={path} method="PATCH">
            <Field label={tr("Hall name", "اسم القاعة")}>
              <input
                name="name"
                defaultValue={zone.name}
                maxLength={80}
                required
              />
            </Field>
            <Field label={tr("Capacity", "السعة")}>
              <input
                type="number"
                name="capacity"
                defaultValue={zone.capacity}
                min={Math.max(1, zone.occupied)}
                max={10000}
                required
              />
            </Field>
            <div className={s.line}>
              <ActionButton path={path} method="PATCH" className="btn primary">
                {tr("Save changes", "حفظ التعديلات")}
              </ActionButton>
              <button
                type="button"
                className="btn outline"
                disabled={!!pending}
                onClick={() => setMode("view")}
              >
                {tr("Cancel", "إلغاء")}
              </button>
            </div>
          </ActionFields>
        </form>
      )}
      {mode === "delete" && (
        <div className={s.deleteConfirm}>
          <strong>{tr("Delete this hall?", "حذف القاعة دي؟")}</strong>
          <span className={s.deleteName}>{zone.name}</span>
          <p>
            {blocked ||
              tr(
                "This permanently deletes the hall and its unassigned booths. Scan history is kept.",
                "هيتم حذف القاعة والأجنحة غير المخصصة نهائيًا. سجل الحضور هيفضل محفوظ.",
              )}
          </p>
          <div className={s.line}>
            <ActionButton
              type="button"
              path={path}
              method="DELETE"
              className={"btn " + s.dangerFill}
              disabled={!!blocked}
              onClick={async () => {
                if (await write(path, undefined, "DELETE")) setMode("view");
              }}
            >
              <Trash2 size={16} /> {tr("Confirm deletion", "تأكيد الحذف")}
            </ActionButton>
            <button
              type="button"
              className="btn outline"
              disabled={!!pending}
              onClick={() => setMode("view")}
            >
              {tr("Cancel", "إلغاء")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
export function Venues({
  role,
  write,
  data,
  demo,
  clearFeedback,
}: ViewProps & { clearFeedback: () => void }) {
  const { t, tr } = useCopy();
  const admin = role === "Organizer";
  const [chosen, setChosen] = useState("");
  const project = (id: string) =>
    demo?.projects.find((p) => p.id === id)?.name || "—";
  const zone = data?.zones.find((x) => x.id === chosen) ?? data?.zones[0];
  const booths = data?.halls.find((h) => h.id === zone?.id)?.booths || [];
  return (
    <div className={s.grid}>
      <Panel
        title={tr("Hall occupancy", "إشغال القاعات")}
        description={tr(
          "Based on entrance and exit scans.",
          "حسب مسح أكواد دخول وخروج القاعات.",
        )}
      >
        {data.zones.length ? (
          <div className={s.floor}>
            {data.zones.map((z) => (
              <button
                key={z.id}
                onClick={() => setChosen(z.id)}
                aria-pressed={z.id === zone?.id}
              >
                <span>
                  <MapPin size={17} />
                  {z.name}
                </span>
                <strong dir="ltr">
                  {z.occupied} / {z.capacity}
                </strong>
                <progress
                  aria-label={z.name}
                  value={z.occupied}
                  max={z.capacity}
                />
                <span>
                  {t(
                    z.level === "full"
                      ? "Full"
                      : z.level === "busy"
                        ? "Busy"
                        : "Normal",
                  )}{" "}
                  · {z.waiting} {tr("waiting", "انتظار")}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <Empty>
            {admin
              ? tr(
                  "Create your first hall to start tracking visitors.",
                  "ضيف أول قاعة عشان تتابع حركة الزوار.",
                )
              : tr("No halls yet.", "لسه مفيش قاعات.")}
          </Empty>
        )}
        {zone && (
          <>
            <h3>{zone.name}</h3>
            {admin && (
              <HallManagement
                key={zone.id}
                zone={zone}
                booths={booths}
                write={write}
                clearFeedback={clearFeedback}
              />
            )}
            {booths.map((b) => (
              <div key={b.id} className={s.row}>
                <b>{b.label}</b>
                <span>
                  {b.projectId ? project(b.projectId) : tr("Available", "متاح")}
                </span>
                {admin && b.projectId && (
                  <ActionButton
                    path={"venues/booths/" + b.id + "/assignment"}
                    method="DELETE"
                    className="btn outline"
                    onClick={() =>
                      write(
                        "venues/booths/" + b.id + "/assignment",
                        undefined,
                        "DELETE",
                      )
                    }
                  >
                    {tr("Release", "إخلاء")}
                  </ActionButton>
                )}
              </div>
            ))}
            {role === "Visitor" &&
              (zone.myPlace ? (
                <ActionButton
                  path="crowd/queue"
                  method="DELETE"
                  className="btn outline"
                  onClick={() => write("crowd/queue", undefined, "DELETE")}
                >
                  {tr("Leave queue", "مغادرة الطابور")} · {zone.myPlace}
                </ActionButton>
              ) : (
                <ActionButton
                  path="crowd/queue"
                  className="btn primary"
                  disabled={data.zones.some((z) => !!z.myPlace)}
                  onClick={() => write("crowd/queue", { zoneId: zone.id })}
                >
                  {tr("Join queue", "انضم للطابور")}
                </ActionButton>
              ))}
          </>
        )}
      </Panel>
      {admin && (
        <div className="stack">
          <Panel title={tr("Create hall", "إضافة قاعة")}>
            <form
              className="stack"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = e.currentTarget;
                if (
                  await write("venues", {
                    name: inp(f, "name"),
                    capacity: Number(inp(f, "capacity")),
                  })
                )
                  f.reset();
              }}
            >
              <ActionFields path="venues">
                <Field label={tr("Hall name", "اسم القاعة")}>
                  <input
                    name="name"
                    maxLength={80}
                    required
                    placeholder="Hall A"
                  />
                </Field>
                <Field label={t("Capacity")}>
                  <input
                    name="capacity"
                    type="number"
                    min={1}
                    max={10000}
                    defaultValue={20}
                    required
                  />
                </Field>
                <ActionButton path="venues" className="btn primary">
                  {tr("Add hall", "إضافة قاعة")}
                </ActionButton>
              </ActionFields>
            </form>
          </Panel>
          {zone && (
            <Panel
              title={tr("Allocate booth", "تخصيص جناح")}
              description={zone.name}
            >
              <form
                className="stack"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = e.currentTarget;
                  if (
                    await write("venues/booths", {
                      hallId: zone.id,
                      label: inp(f, "label"),
                      projectId: inp(f, "project"),
                    })
                  )
                    f.reset();
                }}
              >
                <ActionFields path="venues/booths">
                  <Field label={tr("Booth reference", "كود الجناح")}>
                    <input
                      name="label"
                      placeholder="A-01"
                      required
                      maxLength={16}
                    />
                  </Field>
                  <Field label={t("Project")}>
                    <select name="project">
                      {demo.projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <ActionButton path="venues/booths" className="btn outline">
                    {tr("Assign booth", "تخصيص الجناح")}
                  </ActionButton>
                </ActionFields>
              </form>
            </Panel>
          )}
        </div>
      )}
    </div>
  );
}
