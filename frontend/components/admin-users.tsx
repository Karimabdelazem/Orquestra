'use client';
import {useMemo,useState,type FormEvent} from "react";
import {useLocale} from "@/lib/locale";
import {Badge,Field,Panel} from "./ui";
import {LoaderCircle,Plus,Search,UserRound,UserRoundCog} from "lucide-react";
import {identity,identityMessage,memberRoles,type Account,type Organization} from "@/lib/identity-client";
import s from "./identity.module.css";

type Props={accounts:Account[];orgs:Organization[];refresh:()=>Promise<void>;refreshOrgs:()=>Promise<void>};
export function AdminUsers({accounts,orgs,refresh,refreshOrgs}:Props){
  const {locale}=useLocale(),ar=locale==="ar";
  const tr=(en:string,arabic:string)=>ar?arabic:en;
  const [query,setQuery]=useState(""),[selected,setSelected]=useState<string|null>(null);
  const [create,setCreate]=useState(false),[busy,setBusy]=useState(false);
  const [error,setError]=useState(""),[notice,setNotice]=useState("");
  const filtered=useMemo(()=>accounts.filter(a=>(a.name+" "+a.email).toLowerCase().includes(query.trim().toLowerCase())),[accounts,query]);
  const user=accounts.find(a=>a.id===selected);
  const value=(f:FormData,k:string)=>String(f.get(k)||"");
  async function run(action:()=>Promise<void>,success:string){
    if(busy)return;setBusy(true);setError("");setNotice("");
    try{await action();setNotice(success);}catch(e){setError(identityMessage(e,ar));}finally{setBusy(false);}
  }
  function select(id:string|null){setSelected(id);setCreate(false);setError("");setNotice("");}
  function label(text:string){return busy?<><LoaderCircle size={16} className={s.spin}/>{tr("Working…","جاري التنفيذ…")}</>:text;}
  const roleName=(r:string)=>({Organizer:tr("Organizer","منظم"),Staff:tr("Staff","موظف"),Judge:tr("Judge","محكّم"),Exhibitor:tr("Exhibitor","عارض"),Visitor:tr("Visitor","زائر")}[r]||r);
  function createUser(e:FormEvent<HTMLFormElement>){
    e.preventDefault();const f=new FormData(e.currentTarget);
    void run(async()=>{const u=await identity<Account>("admin/users","POST",{name:value(f,"name"),email:value(f,"email"),password:value(f,"password")});await refresh();select(u.id);},tr("User created.","تم إنشاء المستخدم."));
  }
  function editUser(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(!user)return;const form=e.currentTarget,f=new FormData(form),p=value(f,"password");
    void run(async()=>{await identity("admin/users/"+user.id,"PATCH",{name:value(f,"name"),email:value(f,"email"),...(p?{password:p}:{})});form.reset();await refresh();},tr("User saved.","تم حفظ المستخدم."));
  }
  return <div className={s.adminGrid}>
    <Panel title={tr("Users","المستخدمون")} description={tr("Manage registered visitor accounts. Organization roles are assigned separately.","أدر حسابات الزوار. يتم تحديد صلاحيات المؤسسات بشكل منفصل.")} action={<button className="btn primary" disabled={busy} onClick={()=>{setCreate(true);setSelected(null);setError("");setNotice("");}}><Plus size={17}/>{tr("New user","مستخدم جديد")}</button>}>
      <label className={s.search}><Search size={17}/><input aria-label={tr("Search users","ابحث عن مستخدم")} value={query} onChange={e=>setQuery(e.target.value)} placeholder={tr("Search name or email","ابحث بالاسم أو البريد")}/></label>
      <div className={s.userList}>
        {filtered.map(a=><button key={a.id} disabled={busy} className={s.userRow+" "+(selected===a.id?s.selected:"")} onClick={()=>select(a.id)}>
          <span className={s.avatar}><UserRound size={18}/></span><span className={s.userInfo}><strong>{a.name}</strong><small dir="ltr">{a.email}</small></span><Badge tone={a.platformRole==="Admin"?"good":"neutral"}>{a.platformRole==="Admin"?tr("Admin","مدير"):tr("Visitor","زائر")}</Badge>
        </button>)}
        {!filtered.length&&<p className={s.hint}>{tr("No matching users.","لا يوجد مستخدم مطابق.")}</p>}
      </div>
    </Panel>
    <div className={s.column}>
      {error&&<p className={s.error} role="alert">{error}</p>}{notice&&<p className={s.success} role="status">{notice}</p>}
      {create?<Panel title={tr("Create visitor account","إنشاء حساب زائر")}><form className="stack" onSubmit={createUser} aria-busy={busy}>
        <Field label={tr("Full name","الاسم بالكامل")}><input name="name" required minLength={2} maxLength={80} disabled={busy}/></Field>
        <Field label={tr("Email address","البريد الإلكتروني")}><input name="email" type="email" dir="ltr" required maxLength={254} disabled={busy}/></Field>
        <Field label={tr("Initial password","كلمة المرور الأولية")}><input name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} disabled={busy}/></Field>
        <button className="btn primary" disabled={busy}>{label(tr("Create account","إنشاء الحساب"))}</button>
      </form></Panel>:user?<><Panel title={user.name} description={user.platformRole==="Admin"?tr("Protected platform administrator","حساب مدير النظام محمي"):tr("Account details","بيانات الحساب")}>
        {user.platformRole==="Admin"?<p>{tr("Use the private bootstrap command to rotate the administrator password. This account cannot be deleted or demoted here.","استخدم أمر الإعداد الخاص لتغيير كلمة مرور المدير. لا يمكن حذف هذا الحساب أو خفض صلاحيته هنا.")}</p>:<form key={user.id+user.name+user.email} className="stack" onSubmit={editUser} aria-busy={busy}>
          <Field label={tr("Name","الاسم")}><input name="name" defaultValue={user.name} required minLength={2} maxLength={80} disabled={busy}/></Field>
          <Field label={tr("Email address","البريد الإلكتروني")}><input name="email" defaultValue={user.email} type="email" dir="ltr" required maxLength={254} disabled={busy}/></Field>
          <Field label={tr("New password (optional)","كلمة مرور جديدة (اختياري)")}><input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} disabled={busy}/></Field>
          <p className={s.hint}>{tr("Leave blank to keep the password. Resetting it signs the user out.","اتركها فارغة للاحتفاظ بكلمة المرور. تغييرها يسجل خروج المستخدم.")}</p>
          <button className="btn primary" disabled={busy}>{label(tr("Save user","حفظ المستخدم"))}</button>
          <button type="button" className={s.danger} disabled={busy} onClick={()=>{if(window.confirm(tr("Delete this account and revoke its sessions?","هل تريد حذف الحساب وإلغاء جلساته؟")))void run(async()=>{await identity("admin/users/"+user.id,"DELETE");await refresh();select(null);},tr("User deleted.","تم حذف المستخدم."));}}>{tr("Delete user","حذف المستخدم")}</button>
        </form>}
      </Panel>{user.platformRole==="Visitor"&&<Panel title={tr("Assign organization role","تحديد صلاحية المؤسسة")} description={tr("Join or upgrade this user directly. An invitation code is not required for this admin action.","أضف المستخدم أو غيّر صلاحيته مباشرة دون الحاجة إلى كود دعوة لهذا الإجراء.")}>
        {orgs.length?<form key={user.id} className="stack" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void run(async()=>{await identity("organizations/"+value(f,"org")+"/members","POST",{accountId:user.id,role:value(f,"role")});await refreshOrgs();},tr("Organization role assigned.","تم تحديد صلاحية المؤسسة."));}}>
          <Field label={tr("Organization","المؤسسة")}><select name="org" required disabled={busy}>{orgs.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></Field>
          <Field label={tr("Role","الصلاحية")}><select name="role" defaultValue="Organizer" disabled={busy}>{memberRoles.map(r=><option key={r} value={r}>{roleName(r)}</option>)}</select></Field>
          <button className="btn primary" disabled={busy}>{label(tr("Assign role","تحديد الصلاحية"))}</button>
        </form>:<p className={s.hint}>{tr("Create an organization first from the Organizations & invitations tab.","أنشئ مؤسسة أولًا من تبويب المؤسسات والدعوات.")}</p>}
      </Panel>}</>:<Panel title={tr("Select a user","اختر مستخدمًا")}><div className={s.adminEmpty}><UserRoundCog size={30}/><p>{tr("Select an account to edit its details, delete it or assign an organization role.","اختر حسابًا لتعديل بياناته أو حذفه أو تحديد صلاحيته داخل مؤسسة.")}</p></div></Panel>}
    </div>
  </div>;
}
