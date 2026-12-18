import { useContext, useState } from "react";
import { Pencil, Trash2, LayoutGrid, Unlink } from "lucide-react";
import { Field } from "@/components/ui";
import { ActionButton, ActionFields, PendingContext } from "./pending";
import { useCopy, inp, type ViewProps } from "./view";
import s from "./styles.module.css";

type Halls = ViewProps["data"]["halls"];
type Booth = Halls[number]["booths"][number];
type Projects = ViewProps["demo"]["projects"];

export function boothProject(form: HTMLFormElement): string | null {
  return (form.elements.namedItem("project") as HTMLSelectElement).value || null;
}

export function BoothProjectSelect({
  projects,
  halls,
  booth,
}: {
  projects: Projects;
  halls: Halls;
  booth?: Booth;
}) {
  const { tr } = useCopy();
  const assigned = new Set(
    halls
      .flatMap((h) => h.booths)
      .filter((b) => b.id !== booth?.id && b.projectId !== null)
      .map((b) => b.projectId),
  );
  return (
    <Field label={tr("Project assignment", "المشروع المخصص")}>
      <select name="project" defaultValue={booth?.projectId ?? ""}>
        <option value="">{tr("Unassigned", "غير مخصص")}</option>
        {booth?.projectId &&
          !projects.some((p) => p.id === booth.projectId) && (
            <option value={booth.projectId}>
              {tr("Unavailable project", "مشروع غير متاح")}
            </option>
          )}
        {projects.map((p) => (
          <option key={p.id} value={p.id} disabled={assigned.has(p.id)}>
            {p.name}
            {assigned.has(p.id) ? tr(" (assigned)", " (مخصص بالفعل)") : ""}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function Booths({
  booths,
  halls,
  projects,
  admin,
  write,
  clearFeedback,
}: {
  booths: Booth[];
  halls: Halls;
  projects: Projects;
  admin: boolean;
  write: ViewProps["write"];
  clearFeedback: () => void;
}) {
  const { tr } = useCopy();
  const pending = useContext(PendingContext);
  const [action, setAction] = useState<{
    id: string;
    mode: "edit" | "delete";
  } | null>(null);
  const close = () => setAction(null);
  function begin(id: string, mode: "edit" | "delete") {
    clearFeedback();
    setAction({ id, mode });
  }
  return (
    <section
      className={s.boothSection}
      aria-label={tr("Hall booths", "أجنحة القاعة")}
    >
      <div className={s.boothHeading}>
        <h3>{tr("Booths", "الأجنحة")}</h3>
        <span>
          {booths.length} {tr("total", "إجمالي")}
        </span>
      </div>
      {!booths.length && (
        <p className={s.boothEmpty}>
          {tr("No booths in this hall yet.", "لسه مفيش أجنحة في القاعة دي.")}
        </p>
      )}
      {booths.map((b) => {
        const path = "venues/booths/" + b.id;
        const assignment = projects.find((p) => p.id === b.projectId);
        const edit = action?.id === b.id && action.mode === "edit";
        const remove = action?.id === b.id && action.mode === "delete";
        return (
          <article
            className={s.boothCard}
            key={b.id}
            aria-label={tr("Booth ", "جناح ") + b.label}
          >
            <div className={s.boothInfo}>
              <span className={s.boothIcon}>
                <LayoutGrid size={18} aria-hidden="true" />
              </span>
              <div className={s.boothDetails}>
                <strong dir="ltr">{b.label}</strong>
                <span>
                  {b.projectId
                    ? (assignment?.name ??
                      tr("Unavailable project", "مشروع غير متاح"))
                    : tr("No project assigned", "مفيش مشروع مخصص")}
                </span>
              </div>
              <span className={b.projectId ? s.boothAssigned : s.boothFree}>
                {b.projectId ? tr("Assigned", "مخصص") : tr("Available", "متاح")}
              </span>
            </div>
            {admin && (
              <div className={s.boothActions}>
                <button
                  type="button"
                  className="btn outline"
                  disabled={!!pending}
                  aria-expanded={edit}
                  aria-label={tr("Edit booth ", "تعديل الجناح ") + b.label}
                  onClick={() => begin(b.id, "edit")}
                >
                  <Pencil size={15} />
                  {tr("Edit", "تعديل")}
                </button>
                {b.projectId && (
                  <ActionButton
                    type="button"
                    className="btn outline"
                    path={path + "/assignment"}
                    method="DELETE"
                    aria-label={tr("Release booth ", "إخلاء الجناح ") + b.label}
                    onClick={() => {
                      close();
                      void write(path + "/assignment", undefined, "DELETE");
                    }}
                  >
                    <Unlink size={15} />
                    {tr("Release", "إخلاء")}
                  </ActionButton>
                )}
                <button
                  type="button"
                  className={"btn outline " + s.danger}
                  disabled={!!pending}
                  aria-expanded={remove}
                  aria-label={tr("Delete booth ", "حذف الجناح ") + b.label}
                  onClick={() => begin(b.id, "delete")}
                >
                  <Trash2 size={15} />
                  {tr("Delete", "حذف")}
                </button>
              </div>
            )}
            {admin && edit && (
              <form
                className={"stack " + s.hallForm}
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = e.currentTarget;
                  const label = inp(f, "label").toUpperCase();
                  const projectId = boothProject(f);
                  const dto = {
                    ...(label !== b.label ? { label } : {}),
                    ...(projectId !== b.projectId ? { projectId } : {}),
                  };
                  if (
                    !Object.keys(dto).length ||
                    (await write(path, dto, "PATCH"))
                  )
                    close();
                }}
              >
                <ActionFields path={path} method="PATCH">
                  <Field label={tr("Booth reference", "كود الجناح")}>
                    <input
                      name="label"
                      dir="ltr"
                      defaultValue={b.label}
                      required
                      maxLength={16}
                      pattern={"[a-zA-Z0-9\\-]{1,16}"}
                    />
                  </Field>
                  <BoothProjectSelect
                    projects={projects}
                    halls={halls}
                    booth={b}
                  />
                  <div className={s.line}>
                    <ActionButton
                      path={path}
                      method="PATCH"
                      className="btn primary"
                    >
                      {tr("Save booth", "حفظ الجناح")}
                    </ActionButton>
                    <button
                      className="btn outline"
                      type="button"
                      disabled={!!pending}
                      onClick={close}
                    >
                      {tr("Cancel", "إلغاء")}
                    </button>
                  </div>
                </ActionFields>
              </form>
            )}
            {admin && remove && (
              <div className={s.deleteConfirm}>
                <strong>{tr("Delete this booth?", "حذف الجناح ده؟")}</strong>
                <span className={s.deleteName} dir="ltr">
                  {b.label}
                </span>
                <p>
                  {b.projectId
                    ? tr(
                        "Release its project before deleting this booth.",
                        "أخلِ المشروع من الجناح الأول قبل الحذف.",
                      )
                    : tr(
                        "The booth will be permanently deleted.",
                        "الجناح هيتم حذفه نهائيًا.",
                      )}
                </p>
                <div className={s.line}>
                  <ActionButton
                    type="button"
                    path={path}
                    method="DELETE"
                    disabled={!!b.projectId}
                    className={"btn " + s.dangerFill}
                    onClick={async () => {
                      if (await write(path, undefined, "DELETE")) close();
                    }}
                  >
                    <Trash2 size={16} />
                    {tr("Confirm booth deletion", "تأكيد حذف الجناح")}
                  </ActionButton>
                  <button
                    className="btn outline"
                    type="button"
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
    </section>
  );
}
