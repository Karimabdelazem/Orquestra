'use client';
import {useEffect,useRef,useState,type FormEvent} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {Building2,Copy,LoaderCircle,LogOut,Plus,UserRound,Users} from "lucide-react";
import {BrandLink,Field,Panel,Badge} from "./ui";
import {LanguageSwitch} from "./language-switch";
import {useLocale} from "@/lib/locale";
import {identity,IdentityError,identityMessage,memberRoles,type Account,type Organization,type OrganizationDetail,type Role,type Invitation} from "@/lib/identity-client";
import s from "./identity.module.css";
import {AdminUsers} from "./admin-users";

export function IdentityWorkspace({adminOnly=false}:{adminOnly?:boolean}){
  const {locale}=useLocale(),ar=locale==="ar";
  const tr=(en:string,arabic:string)=>ar?arabic:en;
  const router=useRouter();
  const [tab,setTab]=useState<"users"|"organizations">("users");
  const [accounts,setAccounts]=useState<Account[]>([]);
  const [account,setAccount]=useState<Account|null>(null);
  const [orgs,setOrgs]=useState<Organization[]>([]);
  const [detail,setDetail]=useState<OrganizationDetail|null>(null);
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
  const [error,setError]=useState(""),[notice,setNotice]=useState("");
  const [invite,setInvite]=useState<(Invitation&{code:string})|null>(null);
  const began=useRef(false);
  const roleName=(role:Role)=>({Admin:tr("Admin","مدير النظام"),Owner:tr("Owner","مالك المؤسسة"),Organizer:tr("Organizer","منظم"),Staff:tr("Staff","موظف"),Judge:tr("Judge","محكّم"),Exhibitor:tr("Exhibitor","عارض"),Visitor:tr("Visitor","زائر")}[role]);
  function failure(e:unknown){
    if(e instanceof IdentityError&&e.status===401){router.replace("/login");return;}
    setError(identityMessage(e,ar));
  }
  async function load(preferred?:string){
    const list=await identity<Organization[]>("organizations");
    setOrgs(list);
    const id=list.find(x=>x.id===preferred)?.id || list[0]?.id;
    const next=id?await identity<OrganizationDetail>("organizations/"+id):null;
    setDetail(next);
    setInvite(old=>old&&next?.invitations.some(v=>v.id===old.id)?old:null);
  }
  async function loadUsers(){setAccounts(await identity<Account[]>("admin/users"));}
  async function initial(){
    setLoading(true);setError("");
    try{
      const me=await identity<Account>("users/me");
      if(me.platformRole==="Admin"&&!adminOnly){router.replace("/admin");return;}
      if(me.platformRole!=="Admin"&&adminOnly){router.replace("/account");return;}
      setAccount(me);await load();
      if(me.platformRole==="Admin")await loadUsers();
    }
    catch(e){failure(e);}
    finally{setLoading(false);}
  }
  useEffect(()=>{if(!began.current){began.current=true;void initial();}},[]);
  async function action(task:()=>Promise<void>,success?:string){
    if(busy)return;setBusy(true);setError("");setNotice("");
    try{await task();if(success)setNotice(success);}
    catch(e){failure(e);}
    finally{setBusy(false);}
  }
  const text=(event:FormEvent<HTMLFormElement>,key:string)=>String(new FormData(event.currentTarget).get(key)||"").trim();
  const admin=account?.platformRole==="Admin";
  const owner=admin&&detail?.role==="Admin";
  const waitLabel=tr("Working…","جاري التنفيذ…");
  function buttonLabel(label:string){return busy?<><LoaderCircle size={16} className={s.spin}/>{waitLabel}</>:label;}

  return <div className={s.shell}>
    <header className={s.top}><BrandLink/><div className={s.topActions}><LanguageSwitch/><Link href="/dashboard">{tr("Dashboard","لوحة التحكم")}</Link><Link href="/">{tr("Public website","الموقع العام")}</Link>{account&&<button className="btn outline" disabled={busy} onClick={()=>void action(async()=>{await identity("auth/logout","POST");router.replace("/login");})}><LogOut size={17}/>{tr("Log out","تسجيل الخروج")}</button>}</div></header>
    <main className={s.main} id="main-content" aria-busy={loading||busy}>
      {loading?<div className={s.notice} role="status"><LoaderCircle className={s.spin} size={20}/> {tr("Loading your account…","جاري تحميل حسابك…")}</div>:!account?<><p className={s.error} role="alert">{error||tr("Sign in to continue.","سجّل الدخول للمتابعة.")}</p><div className="actions"><button className="btn outline" onClick={()=>void initial()}>{tr("Retry","حاول مجددًا")}</button><Link className="btn primary" href="/login">{tr("Sign in","تسجيل الدخول")}</Link></div></>:<>
      <div className={s.head}><div><h1>{admin?tr("Administration","إدارة النظام"):tr("Your workspace","مساحة عملك")}</h1><p>{account.name} · <bdi>{account.email}</bdi></p></div><Badge tone="good">{admin?tr("Administrator","مدير النظام"):orgs.some(o=>o.role!=="Visitor")?tr("Team member","عضو فريق"):tr("Visitor account","حساب زائر")}</Badge></div>
      <div className={s.notice}>{tr("Open an organization to work with your real role. Each has an isolated test event until Event Planning and Exhibitions are integrated.","افتح مؤسسة للعمل بصلاحيتك الحقيقية. لكل مؤسسة فعالية اختبار معزولة حتى ربط التخطيط والمعارض.")}</div>
      {error&&<p className={s.error} role="alert">{error}</p>}{notice&&<p className={s.success} role="status">{notice}</p>}
      {admin&&<nav className={s.tabs} aria-label={tr("Administration sections","أقسام الإدارة")}>
        <button className={tab==="users"?s.activeTab:""} aria-pressed={tab==="users"} onClick={()=>{setTab("users");setNotice("");setError("");}}>{tr("Users","المستخدمون")} <span>{accounts.length}</span></button>
        <button className={tab==="organizations"?s.activeTab:""} aria-pressed={tab==="organizations"} onClick={()=>{setTab("organizations");setNotice("");setError("");}}>{tr("Organizations & invitations","المؤسسات والدعوات")} <span>{orgs.length}</span></button>
        <button disabled={busy} onClick={()=>void action(async()=>{await load(detail?.id);await loadUsers();},tr("Refreshed.","تم التحديث."))}>{tr("Refresh","تحديث")}</button>
      </nav>}
      {admin&&tab==="users"?<AdminUsers accounts={accounts} orgs={orgs} refresh={loadUsers} refreshOrgs={()=>load(detail?.id)} />:<div className={s.layout}>
        <div className={s.column}>
          <Panel title={admin?tr("All organizations","كل المؤسسات"):tr("My organizations","مؤسساتي")}>
            <div className={s.orgList}>{orgs.length===0&&<p className={s.hint}>{admin?tr("No organizations yet. Create one below.","لا توجد مؤسسات. أنشئ مؤسسة بالأسفل."):tr("You are a visitor. Join with an invitation.","أنت زائر. انضم باستخدام دعوة.")}</p>}
              {orgs.map(o=><button key={o.id} className={s.org+" "+(detail?.id===o.id?s.selected:"")} disabled={busy} aria-pressed={detail?.id===o.id} onClick={()=>void action(async()=>{setInvite(null);setDetail(await identity<OrganizationDetail>("organizations/"+o.id));})}><Building2 size={18}/><strong>{o.name}</strong><Badge>{roleName(o.role)}</Badge></button>)}
            </div>
          </Panel>
          {admin&&<Panel title={tr("Create an organization","أنشئ مؤسسة")}><form className="stack" onSubmit={e=>{e.preventDefault();const form=e.currentTarget,n=text(e,"name");void action(async()=>{const o=await identity<Organization>("organizations","POST",{name:n});setInvite(null);await load(o.id);form.reset();},tr("Organization created.","تم إنشاء المؤسسة."));}}>
            <Field label={tr("Organization name","اسم المؤسسة")}><input name="name" minLength={2} maxLength={100} required disabled={busy}/></Field><button className="btn primary" disabled={busy}><Plus size={17}/>{buttonLabel(tr("Create","إنشاء"))}</button>
          </form></Panel>}
          {!admin&&<Panel title={tr("Join an organization","انضم إلى مؤسسة")}><form className="stack" onSubmit={e=>{e.preventDefault();const form=e.currentTarget,code=text(e,"code");void action(async()=>{const j=await identity<{organizationId:string}>("organizations/join","POST",{code});setInvite(null);await load(j.organizationId);form.reset();},tr("You joined the organization.","تم الانضمام للمؤسسة."));}}>
            <Field label={tr("Invitation code","كود الدعوة")}><input name="code" minLength={48} maxLength={48} pattern="[a-f0-9]{48}" dir="ltr" required disabled={busy}/></Field><button className="btn outline" disabled={busy}>{buttonLabel(tr("Join","انضمام"))}</button>
          </form></Panel>}
        </div>
        <div className={s.column}>
          {detail?<><Panel title={detail.name} description={roleName(detail.role)} action={<Link className="btn primary" href={process.env.NEXT_PUBLIC_ORQ_ORIGIN?"/events":"/operations/"+detail.id}>{tr("Open operations","افتح العمليات")}</Link>}>{owner?<form key={detail.id+detail.name} className="stack" onSubmit={e=>{e.preventDefault();const n=text(e,"name"),org=detail.id;void action(async()=>{await identity("organizations/"+org,"PATCH",{name:n});await load(org);},tr("Organization updated.","تم تحديث المؤسسة."));}}><Field label={tr("Organization name","اسم المؤسسة")}><input defaultValue={detail.name} name="name" minLength={2} maxLength={100} required disabled={busy}/></Field><button className="btn primary" disabled={busy}>{buttonLabel(tr("Save settings","حفظ التغييرات"))}</button></form>:<div className={s.notice}><Users size={18}/> {tr("Your membership is active. Only the platform administrator manages organizations and members.","عضويتك نشطة. مدير النظام فقط يدير المؤسسات والأعضاء.")}</div>}</Panel>
          {owner&&<><Panel title={tr("Invite a teammate","دعوة عضو")}>
            <p className={s.hint}>{tr("Generate a one-time code, share it privately with your teammate, then ask them to join from their account. It expires in 24 hours.","أنشئ كودًا يُستخدم مرة واحدة وأرسله بشكل خاص لزميلك لينضم من حسابه. صالح لمدة 24 ساعة.")}</p>
            <form className="stack" onSubmit={e=>{e.preventDefault();const role=text(e,"role"),org=detail.id;void action(async()=>{setInvite(await identity<Invitation&{code:string}>("organizations/"+org+"/invitations","POST",{role}));await load(org);},tr("Invitation created.","تم إنشاء الدعوة."));}}>
              <Field label={tr("Member role","صلاحية العضو")}><select name="role" disabled={busy} defaultValue="Staff">{memberRoles.map(r=><option key={r} value={r}>{roleName(r)}</option>)}</select></Field><button className="btn primary" disabled={busy}>{buttonLabel(tr("Generate invite","إنشاء الدعوة"))}</button>
            </form>
            {invite&&<div className="stack" style={{marginTop:14}}><label>{tr("Copy and share once","انسخ الكود وشاركه")}</label><code dir="ltr" className={s.inviteCode}>{invite.code}</code><button className="btn outline" onClick={()=>void action(async()=>{await navigator.clipboard.writeText(invite.code);},tr("Copied.","تم النسخ."))}><Copy size={17}/>{tr("Copy code","نسخ الكود")}</button></div>}
            {detail.invitations.map(v=><div className={s.member} key={v.id}><span>{roleName(v.role)} · {new Date(v.expiresAt).toLocaleDateString(locale)}</span><button className="btn subtle" disabled={busy} onClick={()=>void action(async()=>{await identity("organizations/"+detail.id+"/invitations/"+v.id,"DELETE");if(invite?.id===v.id)setInvite(null);await load(detail.id);},tr("Invitation revoked.","تم إلغاء الدعوة."))}>{tr("Revoke","إلغاء")}</button></div>)}
          </Panel><Panel title={tr("Team members","أعضاء الفريق")}>
            {detail.members.map(m=><div className={s.member} key={m.id}><span><strong>{accounts.find(x=>x.id===m.accountId)?.name||m.displayName}</strong>{!accounts.some(x=>x.id===m.accountId)&&<> · {tr("Inactive account","حساب غير نشط")}</>}</span>{!accounts.some(x=>x.id===m.accountId)?<button className="btn subtle" disabled={busy} onClick={()=>void action(async()=>{await identity("organizations/"+detail.id+"/members/"+m.id,"DELETE");await load(detail.id);},tr("Member removed.","تم حذف العضو."))}>{tr("Remove","حذف")}</button>:<div className={s.controls}><select aria-label={tr("Role for "+m.displayName,"صلاحية "+m.displayName)} disabled={busy} value={m.role} onChange={e=>{const role=e.target.value;void action(async()=>{await identity("organizations/"+detail.id+"/members/"+m.id,"PATCH",{role});await load(detail.id);},tr("Role updated.","تم تعديل الصلاحية."));}}>{memberRoles.map(r=><option key={r} value={r}>{roleName(r)}</option>)}</select><button className="btn subtle" disabled={busy} onClick={()=>{if(window.confirm(tr("Remove this member?","هل تريد حذف هذا العضو؟")))void action(async()=>{await identity("organizations/"+detail.id+"/members/"+m.id,"DELETE");await load(detail.id);},tr("Member removed.","تم حذف العضو."));}}>{tr("Remove","حذف")}</button></div>}</div>)}
          </Panel></>}</>:<Panel title={admin?tr("Create an organization","أنشئ مؤسسة"):tr("Join a team","انضم إلى فريق")}><p>{admin?tr("Create a new organization from the form.","أنشئ مؤسسة جديدة باستخدام النموذج."):tr("Ask the administrator for a code to join an organization or receive a new role.","اطلب كودًا من مدير النظام للانضمام لمؤسسة أو الحصول على صلاحية جديدة.")}</p></Panel>}
          <Panel title={tr("My profile","ملفي الشخصي")}><form key={account.id+account.name} className="stack" onSubmit={e=>{e.preventDefault();const n=text(e,"name");void action(async()=>{setAccount(await identity<Account>("users/me","PATCH",{name:n}));},tr("Profile updated.","تم تحديث الملف الشخصي."));}}>
            <Field label={tr("Name","الاسم")}><input name="name" defaultValue={account.name} required minLength={2} maxLength={80} disabled={busy}/></Field>
            <Field label={tr("Email address","البريد الإلكتروني")}><input readOnly value={account.email} dir="ltr"/></Field>
            <button className="btn outline" disabled={busy}><UserRound size={17}/>{buttonLabel(tr("Save profile","حفظ الملف"))}</button>
          </form></Panel>
        </div>
      </div>}
      </>}
    </main>
  </div>;
}
