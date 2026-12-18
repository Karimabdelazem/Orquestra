import { useContext, useState } from "react";
import { useCopy, inp, type ViewProps } from "./view";
import { Field, Panel, Empty } from "@/components/ui";
import s from "./styles.module.css";
import { ActionButton, ActionFields, PendingContext } from "./pending";
import { MapPin, Pencil, Trash2 } from "lucide-react";
import { Booths, BoothProjectSelect, boothProject } from "./booths";
type Zone = ViewProps["data"]["zones"][number];
type Booth = ViewProps["data"]["halls"][number]["booths"][number];
export function Venues({
  role,
  write,
  data,
  demo,
  clearFeedback,
}: ViewProps & { clearFeedback: () => void }) {
  const { t, tr } = useCopy();
  const pending = useContext(PendingContext);
  const admin = role === "Organizer";
  const [chosen, setChosen] = useState("");
  const [action, setAction] = useState<{
    id: string;
    mode: "edit" | "delete";
  } | null>(null);
  const zone = data?.zones.find((x) => x.id === chosen) ?? data?.zones[0];
  const booths = data?.halls.find((h) => h.id === zone?.id)?.booths || [];
  function begin(id: string, mode: "edit" | "delete") {
    clearFeedback();
    setChosen(id);
    setAction({ id, mode });
  }
  const close = () => setAction(null);
  function blockedReason(z: Zone, zBooths: Booth[]) {
    if (z.occupied > 0)
      return tr(
        "Visitors are still inside this hall. Record their exits first.",
        "في زوار لسه جوه القاعة. سجّل خروجهم الأول.",
      );
    if (z.waiting > 0)
      return tr(
        "Visitors are waiting for this hall. Clear the queue first.",
        "في زوار مستنيين القاعة. لازم الطابور يفضى الأول.",
      );
    if (zBooths.some((booth) => booth.projectId !== null))
      return tr(
        "Release the assigned booths before deleting this hall.",
        "أخلِ الأجنحة المخصصة للمشاريع قبل حذف القاعة.",
      );
    return "";
  }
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
            {data.zones.map((z) => {
              const zBooths =
                data.halls.find((h) => h.id === z.id)?.booths || [];
              const selected = z.id === zone?.id;
              const editing =
                admin && action?.id === z.id && action.mode === "edit";
              const removing =
                admin && action?.id === z.id && action.mode === "delete";
              const path = "venues/" + z.id;
              const blocked = removing ? blockedReason(z, zBooths) : "";
              return (
                <article
                  key={z.id}
                  className={
                    s.hallCard + (selected ? " " + s.hallCardActive : "")
                  }
                >
                  <button
                    type="button"
                    className={s.hallSelect}
                    aria-pressed={selected}
                    onClick={() => setChosen(z.id)}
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
                  {admin && (
                    <div className={s.hallActions}>
                      <button
                        type="button"
                        className={"btn outline " + s.hallAction}
                        disabled={!!pending}
                        aria-expanded={editing}
                        onClick={() => begin(z.id, "edit")}
                      >
                        <Pencil size={14} />
                        {tr("Edit", "تعديل")} {z.name}
                      </button>
                      <button
                        type="button"
                        className={
                          "btn outline " + s.danger + " " + s.hallAction
                        }
                        disabled={!!pending}
                        aria-expanded={removing}
                        onClick={() => begin(z.id, "delete")}
                      >
                        <Trash2 size={14} />
                        {tr("Delete", "حذف")} {z.name}
                      </button>
                    </div>
                  )}
                  {editing && (
                    <form
                      className={"stack " + s.hallForm + " " + s.hallPanel}
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const f = e.currentTarget;
                        if (
                          await write(
                            path,
                            {
                              name: inp(f, "name"),
                              capacity: Number(inp(f, "capacity")),
                            },
                            "PATCH",
                          )
                        )
                          close();
                      }}
                    >
                      <strong className={s.hallPanelTitle}>
                        {tr("Edit hall", "تعديل القاعة")}: {z.name}
                      </strong>
                      <ActionFields path={path} method="PATCH">
                        <Field label={tr("Hall name", "اسم القاعة")}>
                          <input
                            name="name"
                            defaultValue={z.name}
                            maxLength={80}
                            required
                          />
                        </Field>
                        <Field label={tr("Capacity", "السعة")}>
                          <input
                            type="number"
                            name="capacity"
                            defaultValue={z.capacity}
                            min={Math.max(1, z.occupied)}
                            max={10000}
                            required
                          />
                        </Field>
                        <div className={s.line}>
                          <ActionButton
                            path={path}
                            method="PATCH"
                            className="btn primary"
                          >
                            {tr("Save changes", "حفظ التعديلات")}
                          </ActionButton>
                          <button
                            type="button"
                            className="btn outline"
                            disabled={!!pending}
                            onClick={close}
                          >
                            {tr("Cancel", "إلغاء")}
                          </button>
                        </div>
                      </ActionFields>
                    </form>
                  )}
                  {removing && (
                    <div
                      className={
                        s.hallForm +
                        " " +
                        s.hallPanel +
                        " " +
                        s.deleteConfirm
                      }
                    >
                      <strong className={s.hallPanelTitle}>
                        {tr("Delete hall", "حذف القاعة")}: {z.name}?
                      </strong>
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
                            if (await write(path, undefined, "DELETE"))
                              close();
                          }}
                        >
                          <Trash2 size={16} />{" "}
                          {tr("Confirm deletion", "تأكيد الحذف")}
                        </ActionButton>
                        <button
                          type="button"
                          className="btn outline"
                          disabled={!!pending}
                          onClick={close}
                        >
                          {tr("Cancel", "إلغاء")}
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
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
            <Booths
              key={zone.id}
              booths={booths}
              halls={data.halls}
              projects={demo.projects}
              admin={admin}
              write={write}
              clearFeedback={clearFeedback}
            />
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
              title={tr("Add booth", "إضافة جناح")}
              description={zone.name}
            >
              <form
                className="stack"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = e.currentTarget;
                  const projectId = boothProject(f);
                  if (
                    await write("venues/booths", {
                      hallId: zone.id,
                      label: inp(f, "label"),
                      ...(projectId ? { projectId } : {}),
                      createOnly: true,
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
                      dir="ltr"
                      required
                      maxLength={16}
                      pattern={"[a-zA-Z0-9\\-]{1,16}"}
                    />
                  </Field>
                  <BoothProjectSelect
                    projects={demo.projects}
                    halls={data.halls}
                  />
                  <ActionButton path="venues/booths" className="btn outline">
                    {tr("Create booth", "إنشاء جناح")}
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
