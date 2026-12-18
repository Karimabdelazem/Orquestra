import { useState } from "react";
import { useCopy, inp, type ViewProps } from "./view";
import { Field, Panel, Empty, Badge } from "@/components/ui";
import s from "./styles.module.css";
import { ActionButton, ActionFields } from "./pending";
import { Award } from "lucide-react";
export function Evaluation({ role, write, data, demo }: ViewProps) {
  const { t, tr } = useCopy();
  const admin = role === "Organizer" || role === "Admin";
  const judges=demo.judges??(demo.judgeId?[{id:demo.judgeId,name:tr("Demo judge","حكم تجريبي")}]:[]);
  const [assignment, setAssignment] = useState("");
  const [scores, setScores] = useState([5, 5, 5, 5]);
  const [approved, setApproved] = useState(false);
  const project = (id: string) =>
    demo?.projects.find((p) => p.id === id)?.name || "—";
  const myScore =
    data?.judging?.items.find((x) => x.id === assignment) ??
    data?.judging?.items.find((x) => !x.evaluation) ??
    data?.judging?.items[0];
  return (
    <div className={s.grid}>
      {admin && data.judging && (
        <Panel
          title={t("Judge assignments")}
          description={tr("Select an eligible judge and project.", "اختار محكّم ومشروع من القائمة.")}
        >
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              void write("judging/assignments", {
                projectId: inp(e.currentTarget, "project"),
                judgeId: inp(e.currentTarget,"judge"),
              });
            }}
          >
            <ActionFields path="judging/assignments">
              <Field label={t("Project")}>
                <select name="project">
                  {demo.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={tr("Judge","المحكّم")}>
                <select name="judge" required>
                  {!judges.length&&<option value="">{tr("No eligible judges","لا يوجد محكّمون")}</option>}
                  {judges.map(j=><option value={j.id} key={j.id}>{j.name}</option>)}
                </select>
              </Field>
              <ActionButton
                path="judging/assignments"
                className="btn primary"
                disabled={data.judging.closed||!judges.length||!demo.projects.length}
              >
                {t("Assign judge")}
              </ActionButton>
            </ActionFields>
          </form>
          {data.judging.items.map((x) => (
            <div className={s.row} key={x.id}>
              <strong>{project(x.projectId)}</strong>
              <Badge>
                {x.evaluation ? (
                  <bdi dir="ltr">{x.evaluation.total} / 100</bdi>
                ) : (
                  t("Pending")
                )}
              </Badge>
            </div>
          ))}
        </Panel>
      )}
      {role === "Judge" && data.judging && (
        <Panel title={t("Submit scorecard")}>
          {myScore ? (
            <form
              className="stack"
              key={myScore.id}
              onSubmit={(e) => {
                e.preventDefault();
                setAssignment(myScore.id);
                void write("judging/evaluations", {
                  assignmentId: myScore.id,
                  scores,
                  comment: inp(e.currentTarget, "comment"),
                });
              }}
            >
              <ActionFields path="judging/evaluations">
                <Field label={t("Assigned project")}>
                  <select
                    value={myScore.id}
                    onChange={(e) => {
                      setAssignment(e.target.value);
                      setScores([5, 5, 5, 5]);
                    }}
                  >
                    {data.judging.items.map((a) => (
                      <option value={a.id} key={a.id}>
                        {project(a.projectId)}
                      </option>
                    ))}
                  </select>
                </Field>
                {myScore.evaluation ? (
                  <strong dir="ltr">{myScore.evaluation.total} / 100</strong>
                ) : (
                  <>
                    {data.judging.criteria.map((c, i) => (
                      <Field
                        key={c.name}
                        label={
                          t(c.name) +
                          " · " +
                          c.weight +
                          "% · " +
                          scores[i] +
                          "/10"
                        }
                      >
                        <input
                          type="range"
                          min={0}
                          max={10}
                          value={scores[i]}
                          onChange={(e) =>
                            setScores(
                              scores.map((v, j) =>
                                j === i ? Number(e.target.value) : v,
                              ),
                            )
                          }
                        />
                      </Field>
                    ))}
                    <strong>
                      {t("Weighted score")}{" "}
                      <bdi dir="ltr">
                        {data.judging.criteria.reduce(
                          (sum, c, i) => sum + (scores[i] * c.weight) / 10,
                          0,
                        )}{" "}
                        / 100
                      </bdi>
                    </strong>
                    <Field label={t("Comments")}>
                      <textarea name="comment" maxLength={1000} />
                    </Field>
                    <ActionButton
                      path="judging/evaluations"
                      className="btn primary"
                    >
                      {t("Submit evaluation")}
                    </ActionButton>
                  </>
                )}
              </ActionFields>
            </form>
          ) : (
            <Empty>
              {tr("No assignments yet.", "لسه مفيش مشاريع متعيّنة ليك.")}
            </Empty>
          )}
        </Panel>
      )}
      <Panel
        title={
          data.board?.published
            ? t("Published leaderboard")
            : admin
              ? t("Provisional leaderboard")
              : tr("Results", "النتائج")
        }
      >
        {!data.board?.items.length && (
          <Empty>
            {admin
              ? tr("Waiting for the first evaluation.", "مستنيين أول تقييم.")
              : tr("Waiting for publication.", "في انتظار نشر النتيجة.")}
          </Empty>
        )}
        {data.board?.items.map((row) => (
          <div key={row.projectId} className={s.row}>
            <b>#{row.rank}</b>
            <strong>{project(row.projectId)}</strong>
            <span dir="ltr">{row.score} / 100</span>
          </div>
        ))}
        {admin && data.board && !data.board.published && (
          <>
            <label className={s.check}>
              <input
                type="checkbox"
                checked={approved}
                onChange={(e) => setApproved(e.target.checked)}
              />
              {tr(
                "I approve the results. Publishing closes judging.",
                "راجعت النتيجة وموافق عليها. النشر هيقفل التحكيم.",
              )}
            </label>
            <ActionButton
              path="awards/publish"
              className="btn primary"
              disabled={
                !approved ||
                !data.board.items.length ||
                data.judging?.items.some((a) => !a.evaluation)
              }
              onClick={() => write("awards/publish", { approved: true })}
            >
              <Award size={19} />
              {t("Publish results")}
            </ActionButton>
          </>
        )}
      </Panel>
    </div>
  );
}
