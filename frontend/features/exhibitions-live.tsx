'use client';
// Rendering: CSR (workspace) — Package 5 (Mazen). Private, role-dependent and highly interactive
// (forms, review actions, interest picker), so it runs in the browser and calls the services directly.
import { Check, Copy, Heart, Plus, RefreshCw, Send } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { CatalogView } from '@/components/exhibitions/catalog-view';
import { ProjectTile } from '@/components/exhibitions/project-tile';
import { Badge, Empty, Field, PageTitle, Panel } from '@/components/ui';
import { apiCall, ApiError } from '@/lib/exhibitions/client';
import { categoryLabel, EXHIBITOR_API, RECOMMENDATION_API, timeAgo } from '@/lib/exhibitions/config';
import type { ApiCategory, ApiProject, ForYouResponse, Paginated, ProjectStatus, WebhookSetup } from '@/lib/exhibitions/types';
import { useLocale } from '@/lib/locale';
import type { Role } from '@/lib/model';

import '@/components/exhibitions/exhibitions.css';

const TONE: Record<ProjectStatus, string> = { draft: 'neutral', submitted: 'warn', approved: 'positive', rejected: 'danger', published: 'positive' };
const TOPICS = ['computer-vision', 'accessibility', 'iot', 'energy', 'students', 'payments', 'nlp', 'arabic', 'wearables', 'climate'];
const message = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong.');

export function ExhibitionsLive({role,eventId,scope}:{role:Role;eventId:string;scope:string}) {
  const { t } = useLocale();
  const manage = role === 'Organizer' || role === 'Admin';
  const [catalog, setCatalog] = useState<ApiProject[]>([]);
  const [categories, setCategories] = useState<ApiCategory[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [page, cats] = await Promise.all([
        apiCall<Paginated<ApiProject>>(scope, `${EXHIBITOR_API}/projects?eventId=${eventId}&limit=100`, { auth: false }),
        apiCall<ApiCategory[]>(scope, `${EXHIBITOR_API}/categories?eventId=${eventId}`, { auth: false }),
      ]);
      setCatalog(page.data);
      setCategories(cats);
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  }, [scope, eventId]);

  useEffect(() => void loadCatalog(), [loadCatalog]);

  return (
    <>
      <PageTitle
        eyebrow="EXHIBITIONS"
        title={role === 'Exhibitor' ? 'Projects & submissions' : 'Project showcase'}
        description="Explore innovative projects, manage submissions and discover relevant ideas."
        action={<Badge tone="positive">{t('Live services')}</Badge>}
      />
      {error && <div className="empty" role="alert">{t(error)}</div>}
      {role === 'Exhibitor' && <ExhibitorPanel scope={scope} eventId={eventId} categories={categories} />}
      {manage && <CategoryPanel scope={scope} eventId={eventId} onChanged={loadCatalog}/>}
      {manage && <ReviewPanel scope={scope} eventId={eventId} onPublished={loadCatalog} />}
      {role === 'Visitor' && <ForYouPanel scope={scope} eventId={eventId} categories={categories} />}
      <Panel title="Published projects" action={<button className="btn outline" onClick={() => void loadCatalog()} aria-busy={loading}><RefreshCw size={16} /> {t('Refresh')}</button>}>
        {loading ? <p aria-busy="true">{t('Loading…')}</p> : <CatalogView projects={catalog} categories={categories} onView={role==="Visitor"?id=>{void apiCall(scope,`${RECOMMENDATION_API}/recommendations/interactions`,{method:"POST",body:{projectId:id,type:"view"}}).catch(()=>{});}:undefined}/>}
      </Panel>
    </>
  );
}

function CategoryPanel({scope,eventId,onChanged}:{scope:string;eventId:string;onChanged:()=>void}){
 const {t}=useLocale();
 const [name,setName]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 return <Panel title="Project categories"><form className="form-grid" onSubmit={async e=>{e.preventDefault();setBusy(true);setError("");try{await apiCall(scope,`${EXHIBITOR_API}/categories`,{method:"POST",body:{eventId,name}});setName("");onChanged();}catch(e){setError(message(e));}finally{setBusy(false);}}}><Field label="Category name"><input value={name} onChange={e=>setName(e.target.value)} required maxLength={60}/></Field><div className="actions"><button className="btn primary" disabled={busy} aria-busy={busy}>{t(busy?"Saving…":"Add category")}</button></div>{error&&<p role="alert">{error}</p>}</form></Panel>;
}

/* ───────────── Exhibitor: my submissions, new project, GitHub webhook ───────────── */

function ExhibitorPanel({ scope, eventId, categories }: { scope: string; eventId: string; categories: ApiCategory[] }) {
  const { t } = useLocale();
  const [mine, setMine] = useState<ApiProject[]>([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [editing,setEditing]=useState<string>();
  const [setupFor, setSetupFor] = useState<string | null>(null);
  const empty = { title: '', summary: '', category: '', description: '', tags: '', githubRepoUrl: '', demoUrl: '' };
  const [form, setForm] = useState(empty);

  const load = useCallback(async () => {
    try {
      setMine(await apiCall<ApiProject[]>(scope, `${EXHIBITOR_API}/projects/mine`));
    } catch (e) {
      setError(message(e));
    }
  }, [scope]);
  useEffect(() => void load(), [load]);

  async function act(id: string, fn: () => Promise<unknown>) {
    setBusy(id);
    setError('');
    try {
      await fn();
      await load();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy('');
    }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    await act('new', async () => {
      const created = await apiCall<ApiProject>(scope, `${EXHIBITOR_API}/projects${editing?'/'+editing:''}`, {
        method: editing?'PATCH':'POST',
        body: {
          ...(!editing?{eventId}:{}),
          title: form.title,
          summary: form.summary,
          category: form.category || categories[0]?.slug,
          ...(form.description ? { description: form.description } : {}),
          tags: form.tags.split(',').map((x) => x.trim()).filter(Boolean),
          ...(form.githubRepoUrl ? { githubRepoUrl: form.githubRepoUrl.replace(/\/+$/, '') } : {}),
          ...(form.demoUrl ? { demoUrl: form.demoUrl } : {}),
        },
      });
      setForm(empty);
      setCreating(false);setEditing(undefined);
      if (created.githubRepoUrl) setSetupFor(created.id);
    });
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value });

  return (
    <>
      <Panel
        title="My submissions"
        description="Draft → submitted → approved → published. Rejected projects can be fixed and resubmitted."
        action={<button className="btn primary" onClick={() => {setEditing(undefined);setForm(empty);setCreating(!creating);}}><Plus size={18} /> {t('Submit project')}</button>}
      >
        {error && <div className="empty" role="alert">{t(error)}</div>}
        {creating && (
          <form className="form-grid" onSubmit={create}>
            <Field label="Project title"><input required maxLength={120} value={form.title} onChange={set('title')} /></Field>
            <Field label="Category">
              {categories.length ? <select required value={form.category} onChange={set('category')}>
                <option value="">{t('Choose…')}</option>
                {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </select> : <input required maxLength={60} value={form.category} onChange={set("category")}/>}
            </Field>
            <Field label="One-line summary"><input required maxLength={200} value={form.summary} onChange={set('summary')} /></Field>
            <Field label="Tags (comma separated)"><input value={form.tags} onChange={set('tags')} placeholder="ai, energy, iot" /></Field>
            <Field label="GitHub repository"><input type="url" pattern="https://github\.com/.+/.+" value={form.githubRepoUrl} onChange={set('githubRepoUrl')} placeholder="https://github.com/team/project" /></Field>
            <Field label="Live demo URL"><input type="url" value={form.demoUrl} onChange={set('demoUrl')} placeholder="https://…" /></Field>
            <Field label="Description"><textarea maxLength={5000} value={form.description} onChange={set('description')} /></Field>
            <div className="actions"><button className="btn primary" disabled={busy === 'new'}>{t(busy==='new'?'Saving…':'Save draft')}</button><button type="button" className="btn outline" onClick={() => setCreating(false)}>{t('Cancel')}</button></div>
          </form>
        )}
        {mine.length ? (
          <div className="ex-queue">
            {mine.map((p) => (
              <div className="ex-row" key={p.id}>
                <div className="stack">
                  <div className="summary-row"><Badge tone={TONE[p.status]}>{p.status}</Badge><span className="meta">{categoryLabel(p.category)}</span></div>
                  <strong>{p.title}</strong>
                  {p.status === 'rejected' && p.reviewNote && <p>{t('Organizer note')}: “{p.reviewNote}”</p>}
                  {p.lastCommit && <p className="meta">{t('Last push')} {timeAgo(p.lastCommit.at)} — “{p.lastCommit.message}”</p>}
                </div>
                <div className="actions">
                  {(p.status === 'draft' || p.status === 'rejected') && (
                    <button className="btn primary" disabled={busy === p.id} onClick={() => act(p.id, () => apiCall(scope, `${EXHIBITOR_API}/projects/${p.id}/submit`, { method: 'POST' }))}>
                      <Send size={16} /> {t(busy===p.id?'Working…':'Submit for review')}
                    </button>
                  )}
                  {(p.status==="draft"||p.status==="rejected")&&<button className="btn outline" disabled={!!busy} onClick={()=>{setEditing(p.id);setForm({title:p.title,summary:p.summary,category:p.category,description:p.description??"",tags:p.tags.join(", "),githubRepoUrl:p.githubRepoUrl??"",demoUrl:p.demoUrl??""});setCreating(true);}}>{t("Edit")}</button>}
                  {p.status==="draft"&&<button className="btn outline" disabled={!!busy} onClick={()=>{if(confirm(t("Delete this draft?")))void act(p.id,()=>apiCall(scope,`${EXHIBITOR_API}/projects/${p.id}`,{method:"DELETE"}));}}>{t("Delete")}</button>}
                  {p.githubRepoUrl && <button className="btn outline" onClick={() => setSetupFor(setupFor === p.id ? null : p.id)}>{t('GitHub webhook')}</button>}
                  {p.status === 'published' && <a className="text-link" href={`/projects/${p.id}`}>{t('View public page')} ↗</a>}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Empty>{t('No projects yet.')}</Empty>
        )}
      </Panel>
      {setupFor && <WebhookPanel scope={scope} projectId={setupFor} />}
    </>
  );
}

function WebhookPanel({ scope, projectId }: { scope: string; projectId: string }) {
  const { t } = useLocale();
  const [setup, setSetup] = useState<WebhookSetup | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');
  useEffect(() => {
    apiCall<WebhookSetup>(scope, `${EXHIBITOR_API}/projects/${projectId}/webhook-setup`).then(setSetup).catch((e) => setError(message(e)));
  }, [scope, projectId]);
  const copy = (label: string, value: string) => navigator.clipboard.writeText(value).then(() => { setCopied(label); setTimeout(() => setCopied(''), 1500); });

  return (
    <Panel title="Connect GitHub (real-time webhook)" description="Every push to your repository updates your project page automatically.">
      {error && <div className="empty" role="alert">{t(error)}</div>}
      {!setup && !error && <p aria-busy="true">{t('Loading…')}</p>}
      {setup && (
        <div className="stack">
          {([['Payload URL', setup.payloadUrl], ['Secret', setup.secret]] as const).map(([label, value]) => (
            <Field key={label} label={label}>
              <div className="ex-secret"><code>{value}</code><button type="button" className="btn outline" onClick={() => copy(label, value)}>{copied === label ? <Check size={16} /> : <Copy size={16} />} {t(copied === label ? 'Copied' : 'Copy')}</button></div>
            </Field>
          ))}
          <p className="meta">{t('Content type')}: <code>application/json</code> · {t('Events')}: <code>push</code></p>
          <ol className="stack" style={{ margin: 0, paddingInlineStart: 18 }}>{setup.steps.map((s) => <li key={s}>{t(s)}</li>)}</ol>
          <a className="btn primary" href={setup.githubSettingsUrl} target="_blank" rel="noreferrer">{t('Open GitHub webhook settings')} ↗</a>
        </div>
      )}
    </Panel>
  );
}

/* ───────────── Organizer / Admin: review queue ───────────── */

function ReviewPanel({ scope, eventId, onPublished }: { scope: string; eventId: string; onPublished: () => void }) {
  const { t } = useLocale();

  const [queue, setQueue] = useState<ApiProject[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [submitted, approved] = await Promise.all([
        apiCall<ApiProject[]>(scope, `${EXHIBITOR_API}/projects/review-queue?eventId=${eventId}&status=submitted`),
        apiCall<ApiProject[]>(scope, `${EXHIBITOR_API}/projects/review-queue?eventId=${eventId}&status=approved`),
      ]);
      setQueue([...submitted, ...approved]);
    } catch (e) {
      setError(message(e));
    }
  }, [scope, eventId]);
  useEffect(() => void load(), [load]);

  async function act(p: ApiProject, path: string, body?: object, done?: string) {
    setBusy(p.id);
    setError('');
    try {
      await apiCall(scope, `${EXHIBITOR_API}/projects/${p.id}/${path}`, { method: 'POST', body });

      await load();
      if (path === 'publish') onPublished();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy('');
    }
  }

  return (
    <Panel title="Review queue" description="Approve or reject submitted projects; publish approved ones to the catalog.">
      {error && <div className="empty" role="alert">{t(error)}</div>}
      {queue.length ? (
        <div className="ex-queue">
          {queue.map((p) => (
            <div className="ex-row" key={p.id}>
              <div className="stack">
                <div className="summary-row"><Badge tone={TONE[p.status]}>{p.status}</Badge><span className="meta">{categoryLabel(p.category)} · {timeAgo(p.submittedAt)}</span></div>
                <strong>{p.title}</strong>
                <p>{p.summary}</p>
                <p className="meta">{p.teamMembers.map((m) => m.name).join(', ')}</p>
              </div>
              <div className="stack">
                {p.status === 'submitted' ? (
                  <>
                    <textarea aria-label={t('Note to the exhibitor (required to reject)')} placeholder={t('Note to the exhibitor (required to reject)')} value={notes[p.id] ?? ''} onChange={(e) => setNotes({ ...notes, [p.id]: e.target.value })} style={{ minHeight: 70 }} />
                    <div className="actions">
                      <button className="btn primary" disabled={busy === p.id} onClick={() => act(p, 'review', { decision: 'approve', ...(notes[p.id] ? { note: notes[p.id] } : {}) }, 'Project approved.')}>{t('Approve')}</button>
                      <button className="btn outline" disabled={busy === p.id || !notes[p.id]?.trim()} onClick={() => act(p, 'review', { decision: 'reject', note: notes[p.id] }, 'Project rejected.')}>{t('Reject')}</button>
                    </div>
                  </>
                ) : (
                  <button className="btn primary" disabled={busy === p.id} onClick={() => act(p, 'publish', undefined, 'Project published.')}>{t(busy===p.id?'Publishing…':'Publish to catalog')}</button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty>{t('Nothing waiting for review.')}</Empty>
      )}
    </Panel>
  );
}

/* ───────────── Visitor: interests + explainable recommendations ───────────── */

function ForYouPanel({ scope, eventId, categories }: { scope: string; eventId: string; categories: ApiCategory[] }) {
  const { t } = useLocale();
  const [data, setData] = useState<ForYouResponse | null>(null);
  const [cats, setCats] = useState<string[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await apiCall<ForYouResponse>(scope, `${RECOMMENDATION_API}/recommendations?eventId=${eventId}&limit=6`);
      setData(res);
      setCats(res.interests.categories);
      setTags(res.interests.tags);
      setLiked(Object.fromEntries(res.data.map((i) => [i.project.id, !!i.liked])));
    } catch (e) {
      setError(message(e));
    }
  }, [scope, eventId]);
  useEffect(() => void load(), [load]);

  async function save() {
    setBusy(true);
    setError('');
    try {
      await apiCall(scope, `${RECOMMENDATION_API}/recommendations/interests/me`, { method: 'PUT', body: { categories: cats, tags } });
      await load();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  async function toggleLike(id: string) {
    const next = !liked[id];
    setLiked({ ...liked, [id]: next });
    await apiCall(scope, `${RECOMMENDATION_API}/recommendations/interactions`, { method: 'POST', body: { projectId: id, type: next ? 'like' : 'unlike' } }).catch(() => setLiked({ ...liked, [id]: !next }));
  }

  const toggle = (list: string[], setList: (v: string[]) => void, v: string) => setList(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <Panel title="Recommended for you" description="Pick categories and topics; every suggestion explains why it matches.">
      {error && <div className="empty" role="alert">{t(error)}</div>}
      <div className="chips" role="group" aria-label={t('Categories')}>
        {categories.map((c) => <button key={c.slug} className={`chip ${cats.includes(c.slug) ? 'chosen' : ''}`} aria-pressed={cats.includes(c.slug)} onClick={() => toggle(cats, setCats, c.slug)}>{c.name}</button>)}
      </div>
      <div className="chips" role="group" aria-label={t('Topics')}>
        {TOPICS.map((tag) => <button key={tag} className={`chip ${tags.includes(tag) ? 'chosen' : ''}`} aria-pressed={tags.includes(tag)} onClick={() => toggle(tags, setTags, tag)}><bdi>#{tag}</bdi></button>)}
      </div>
      <div className="actions"><button className="btn primary" onClick={() => void save()} disabled={busy} aria-busy={busy}>{t('Update my recommendations')}</button></div>
      {data && (
        <>
          <p className="meta">{t(data.mode === 'personal' ? 'Ranked by how well each project matches your interests.' : 'Pick some interests — until then, here is what is trending.')}</p>
          {data.data.length ? (
            <div className="project-grid">
              {data.data.map((item, i) => (
                <ProjectTile
                  key={item.project.id}
                  project={item.project}
                  onView={()=>{void apiCall(scope,`${RECOMMENDATION_API}/recommendations/interactions`,{method:"POST",body:{projectId:item.project.id,type:"view"}}).catch(()=>{});}}
                  index={i}
                  status={<span className="ex-score">{t('Match')} {item.score}</span>}
                  footer={
                    <>
                      <ul className="ex-reasons">{item.reasons.map((r) => <li key={r}>✓ {r}</li>)}</ul>
                      <button className={`btn ${liked[item.project.id] ? 'primary' : 'outline'}`} aria-pressed={!!liked[item.project.id]} onClick={(e) => { e.preventDefault(); void toggleLike(item.project.id); }}>
                        <Heart size={16} /> {t(liked[item.project.id] ? 'Liked' : 'Like')}
                      </button>
                    </>
                  }
                />
              ))}
            </div>
          ) : (
            <Empty>{t('No matching projects yet.')}</Empty>
          )}
        </>
      )}
    </Panel>
  );
}
