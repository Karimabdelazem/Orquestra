"use client";

import {useEffect,useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {ArrowUpRight,Bell,CalendarDays,Building2,CheckCircle2,ClipboardCheck,Clock3,LayoutGrid,LogOut,MapPin,RefreshCw,ScanLine,Settings2,Ticket,Trophy,Users,UserRound, type LucideIcon} from "lucide-react";
import {BrandLink} from "./ui";
import {LanguageSwitch} from "./language-switch";
import {useLocale} from "@/lib/locale";
import {identity,IdentityError,identityMessage,type Account,type Organization} from "@/lib/identity-client";
import {accountApi,WorkspaceError,type AccountWorkspace,type Role,type Snapshot} from "@/app/operations/api";
import {operationLink,type OperationSection} from "@/lib/operations-sections";
import {Rhythm} from "@/app/operations/pending";
import s from "./role-dashboard.module.css";

type Translate=(en:string,ar:string)=>string;
type Action={title:string;description:string;icon:LucideIcon;section:OperationSection};
type Metric={label:string;value:string|number;icon:LucideIcon};
function roleName(role:Role,tr:Translate){
  return {Admin:tr("Administrator","مدير النظام"),Organizer:tr("Organizer","منظم"),Staff:tr("Staff","موظف"),Judge:tr("Judge","محكّم"),Exhibitor:tr("Exhibitor","عارض"),Visitor:tr("Visitor","زائر")}[role];
}
function roleActions(role:Role,tr:Translate):Action[]{
  const floor:Action={title:tr("Floor plan","خريطة القاعات"),description:tr("View halls, occupancy and booths.","شاهد القاعات والإشغال والأجنحة."),icon:MapPin,section:["Admin","Organizer","Exhibitor"].includes(role)?"home":"venue"};
  const inbox:Action={title:tr("Inbox","الإشعارات"),description:tr("Read updates for your account.","تابع التحديثات الخاصة بحسابك."),icon:Bell,section:"inbox"};
  const results:Action={title:tr("Results","النتائج"),description:tr("View the published results.","شاهد النتائج المنشورة."),icon:Trophy,section:"judging"};
  switch(role){
    case "Admin": case "Organizer":
      return [{...floor,title:tr("Manage halls & booths","إدارة القاعات والأجنحة"),description:tr("Create, edit and monitor event spaces.","أضف وعدّل وتابع مساحات الفعالية.")},{title:tr("Check-in desk","تسجيل الحضور"),description:tr("Record event and hall scans.","سجّل الدخول والخروج."),icon:ScanLine,section:"scan"},{...results,title:tr("Judging & results","التحكيم والنتائج"),description:tr("Assign judges and publish results.","وزّع التقييمات وانشر النتائج.")},inbox];
    case "Staff":return [{title:tr("Scan a pass","مسح التذكرة"),description:tr("Record arrivals and hall movements.","سجّل الحضور وحركة القاعات."),icon:ScanLine,section:"home"},floor,inbox];
    case "Judge":return [{title:tr("My scorecards","تقييماتي"),description:tr("Review assigned projects and submit scores.","راجع المشاريع المسندة وقدّم التقييمات."),icon:ClipboardCheck,section:"home"},floor,inbox];
    case "Exhibitor":return [floor,results,inbox];
    case "Visitor":return [{title:tr("My pass","تذكرتي"),description:tr("Reserve or manage your event pass.","احجز أو أدِر تذكرتك."),icon:Ticket,section:"home"}, {...floor,description:tr("Join a queue or check out of your hall.","انضم لطابور أو سجّل خروجك من القاعة.")},results,inbox];
  }
}
function roleMetrics(role:Role,data:Snapshot,tr:Translate):Metric[]{
  const occupied=data.zones.reduce((n,z)=>n+z.occupied,0);
  const boothCount=data.halls.reduce((n,h)=>n+h.booths.length,0);
  const unread=data.notices.filter(n=>!n.read).length;
  const notice:Metric={label:tr("Unread updates","إشعارات غير مقروءة"),value:unread,icon:Bell};
  if(role==="Admin"||role==="Organizer")return data.stats?[
    {label:tr("Registrations","الحجوزات"),value:data.stats.registered,icon:Ticket},
    {label:tr("Arrived","الحضور"),value:data.stats.arrived,icon:ScanLine},
    {label:tr("Inside event","داخل الفعالية"),value:data.stats.inside,icon:Users},
    {label:tr("Evaluations","التقييمات"),value:data.stats.evaluations,icon:ClipboardCheck}
  ]:[{label:tr("Halls","القاعات"),value:data.zones.length,icon:MapPin},notice];
  if(role==="Judge"){
    const cards=data.judging?.items;
    const done=cards?.filter(x=>!!x.evaluation).length;
    return cards&&done!==undefined?[
      {label:tr("Assigned","مسند إليك"),value:cards.length,icon:ClipboardCheck},
      {label:tr("Submitted","تم التقييم"),value:done,icon:CheckCircle2},
      {label:tr("Remaining","المتبقي"),value:cards.length-done,icon:Clock3},notice
    ]:[notice];
  }
  if(role==="Visitor"){
    const here=data.zones.find(z=>z.id===data.visit?.zoneId);
    const queue=data.zones.find(z=>z.myPlace>0);
    return [
      {label:tr("Event pass","تذكرة الفعالية"),value:data.ticket?tr("Reserved","محجوزة"):tr("Not reserved","غير محجوزة"),icon:Ticket},
      {label:tr("Location","المكان"),value:here?.name??(data.visit?.inside?tr("Inside event","داخل الفعالية"):tr("Outside event","خارج الفعالية")),icon:MapPin},
      {label:tr("Queue","الطابور"),value:queue&&!here?"#"+queue.myPlace:tr("Not waiting","لا يوجد انتظار"),icon:Clock3},notice
    ];
  }
  if(role==="Staff")return [
    {label:tr("People in halls","زوار داخل القاعات"),value:occupied,icon:Users},
    {label:tr("Halls","القاعات"),value:data.zones.length,icon:MapPin},
    {label:tr("Waiting","في الانتظار"),value:data.zones.reduce((n,z)=>n+z.waiting,0),icon:Clock3},notice
  ];
  return [{label:tr("Halls","القاعات"),value:data.zones.length,icon:MapPin},{label:tr("Total booths","إجمالي الأجنحة"),value:boothCount,icon:LayoutGrid},{label:tr("Results","النتائج"),value:data.board?.published?tr("Published","منشورة"):tr("Not published","غير منشورة"),icon:Trophy},notice];
}
export type DashboardIdentity = {account:Pick<Account,"id"|"name"|"platformRole">;organizations:Organization[]};
export function RoleDashboard({identityAtRender}:{identityAtRender?:DashboardIdentity}={}){
  const {locale}=useLocale(),ar=locale==="ar";
  const tr:Translate=(en,arabic)=>ar?arabic:en;
  const router=useRouter();
  const [account,setAccount]=useState<DashboardIdentity["account"]|null>(identityAtRender?.account??null),[orgs,setOrgs]=useState<Organization[]>(identityAtRender?.organizations??[]);
  const [selected,setSelected]=useState(identityAtRender?.organizations[0]?.id??""),[generation,setGeneration]=useState(0);
  const [initial,setInitial]=useState(!identityAtRender),[loading,setLoading]=useState(false),[loggingOut,setLoggingOut]=useState(false);
  const [identityError,setIdentityError]=useState<unknown>(null),[snapshotError,setSnapshotError]=useState<unknown>(null);
  const [snapshot,setSnapshot]=useState<AccountWorkspace|null>(null);
  const [identityReload,setIdentityReload]=useState(0);
  useEffect(()=>{
    let active=true;
    if(identityReload>0||!identityAtRender)setInitial(true);
    setIdentityError(null);
    Promise.all([identity<Account>("users/me"),identity<Organization[]>("organizations")])
      .then(([me,list])=>{
        if(!active)return;
        setAccount(me);setOrgs(list);setSelected(id=>list.some(o=>o.id===id)?id:list[0]?.id??"");
      }).catch(e=>{
        if(!active)return;
        setAccount(null);setSnapshot(null);
        if(e instanceof IdentityError&&e.status===401){router.replace("/login");return;}
        setIdentityError(e);
      }).finally(()=>{if(active)setInitial(false);});
    return()=>{active=false;};
  },[router,identityReload,identityAtRender]);
  useEffect(()=>{
    if(process.env.NEXT_PUBLIC_ORQ_ORIGIN||!selected||!account||initial)return;
    let active=true;
    setLoading(true);setSnapshot(null);setSnapshotError(null);
    accountApi<AccountWorkspace>(selected,"snapshot").then(value=>{
      if(active&&value.context.organizationId===selected)setSnapshot(value);
    }).catch(e=>{
      if(!active)return;
      if(e instanceof WorkspaceError&&e.status===401){router.replace("/login");return;}
      setSnapshotError(e);
    }).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[selected,account,initial,generation,router]);
  const current=snapshot?.context.organizationId===selected?snapshot:null;
  const org=orgs.find(o=>o.id===selected);
  const admin=account?.platformRole==="Admin";
  const actionList=current?roleActions(current.context.role,tr):[];
  const metrics=current?roleMetrics(current.context.role,current.data,tr):[];
  const halls=current?.data.zones??[];
  const showHalls=current&&["Admin","Organizer","Staff","Exhibitor"].includes(current.context.role);
  async function logout(){
    if(loggingOut)return;
    setLoggingOut(true);
    try{await identity("auth/logout","POST");router.replace("/login");}
    catch(e){if(e instanceof IdentityError&&e.status===401)router.replace("/login");else{setIdentityError(e);setLoggingOut(false);}}
  }
  return <div className={s.shell}>
    <header className={s.header}><BrandLink/><nav aria-label={tr("Account navigation","التنقل في الحساب")}>
      <Link href="/account"><UserRound size={17}/>{tr("My account","حسابي")}</Link>
      {admin&&<Link href="/admin"><Settings2 size={17}/>{tr("Administration","الإدارة")}</Link>}
      <LanguageSwitch/>
      <button type="button" className="btn outline" disabled={loggingOut||!account} onClick={()=>void logout()}><LogOut size={17}/>{tr("Log out","خروج")}</button>
    </nav></header>
    <main id="main-content" className={s.main} aria-busy={initial||loading}>
    {initial?<div className={s.wait} role="status"><Rhythm/>{tr("Loading your dashboard","جاري تحميل لوحة التحكم")}</div>:!account?<section className={s.wait}><p role="alert">{identityMessage(identityError,ar)}</p><button className="btn outline" onClick={()=>setIdentityReload(n=>n+1)}>{tr("Retry","حاول مجدداً")}</button><Link href="/login">{tr("Sign in","تسجيل الدخول")}</Link></section>:<>
      <div className={s.heading}><div><h1>{tr("Your dashboard","لوحة تحكمك")}</h1><p>{tr("Welcome,","أهلاً،")} {account.name}</p></div><span className={s.identity}><UserRound size={16}/>{admin?tr("Administrator","مدير النظام"):tr("My organizations","مؤسساتي")} · {orgs.length}</span></div>
      {identityError&&<p className={s.error} role="alert">{identityMessage(identityError,ar)}</p>}
      {(admin||orgs.some(o=>o.role==="Organizer"))&&<Link className={s.manage} href={"/planning"+(selected?"?organization="+selected:"")}><div><CalendarDays size={21}/><span><strong>{tr("Event planning","تخطيط الفعاليات")}</strong><small>{tr("Create events, sessions and publish the agenda","أنشئ الفعاليات والجلسات وانشر الجدول")}</small></span></div><ArrowUpRight size={22}/></Link>}
      <Link className={s.manage} href="/events"><div><CalendarDays size={21}/><span><strong>{tr("Browse published events","تصفح الفعاليات المنشورة")}</strong><small>{tr("Open the real event workspace and agenda","افتح مساحة الفعالية الحقيقية والجدول")}</small></span></div><ArrowUpRight size={22}/></Link>
      {admin&&<Link className={s.manage} href="/admin"><div><Settings2 size={21}/><span><strong>{tr("System administration","إدارة النظام")}</strong><small>{tr("Users, organizations, invitations and permissions","المستخدمون والمؤسسات والدعوات والصلاحيات")}</small></span></div><ArrowUpRight size={22}/></Link>}
      {!orgs.length?<section className={s.empty}><Building2 size={38}/><h2>{admin?tr("Create your first organization","أنشئ أول مؤسسة"):tr("Join an organization","انضم لمؤسسة")}</h2><p>{admin?tr("Create an organization to start event operations.","أنشئ مؤسسة لتبدأ عمليات الفعاليات."):tr("Use an invitation code from the administrator to access your event workspace.","استخدم كود دعوة من مدير النظام للوصول لمساحة الفعالية.")}</p><Link className="btn primary" href={admin?"/admin":"/account"}>{admin?tr("Open administration","افتح الإدارة"):tr("My account & invitation","حسابي وكود الدعوة")}</Link></section>:<>
        <section className={s.banner}><div className={s.bannerText}><span className={s.eyebrow}><Building2 size={17}/>{tr("Organization","المؤسسة")}</span><h2>{org?.name??tr("Select an organization","اختار مؤسسة")}</h2>{current?<span className={s.role}>{roleName(current.context.role,tr)}</span>:null}<p>{process.env.NEXT_PUBLIC_ORQ_ORIGIN?tr("Select a published event to manage its operations.","اختار فعالية منشورة لإدارة عملياتها."):tr("Test event · real operation records","فعالية اختبار · سجلات عمليات حقيقية")}</p></div>
          <div className={s.selector}><label htmlFor="dashboard-org">{tr("Switch organization","تغيير المؤسسة")}</label><select id="dashboard-org" value={selected} onChange={e=>{if(e.target.value===selected)return;setSnapshot(null);setSnapshotError(null);setSelected(e.target.value);}}>{orgs.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select><button className="btn outline" disabled={loading} onClick={()=>setIdentityReload(n=>n+1)}><RefreshCw size={17}/>{tr("Refresh dashboard","تحديث اللوحة")}</button></div>
        </section>
        {process.env.NEXT_PUBLIC_ORQ_ORIGIN?<section className={s.empty}><CalendarDays size={32}/><h2>{tr("Open a real event","افتح فعالية حقيقية")}</h2><Link className="btn primary" href="/events">{tr("Browse events","تصفح الفعاليات")}</Link></section>:loading||(!current&&!snapshotError)?<div className={s.wait} role="status"><Rhythm/>{tr("Loading organization activity","جاري تحميل نشاط المؤسسة")}</div>:!current?<div className={s.error} role="alert"><p>{tr("Event operations are unavailable or your access changed.","عمليات الفعالية غير متاحة أو تغيّرت صلاحياتك.")}</p><button className="btn outline" onClick={()=>setGeneration(n=>n+1)}>{tr("Retry","حاول مجدداً")}</button></div>:<>
          <section className={s.metrics} aria-label={tr("Overview","نظرة عامة")}>{metrics.map(m=><article key={m.label}><m.icon size={19}/><strong>{typeof m.value==="number"?new Intl.NumberFormat(locale).format(m.value):m.value}</strong><span>{m.label}</span></article>)}</section>
          <section className={s.section}><h2>{tr("Quick actions","إجراءات سريعة")}</h2><div className={s.actions}>{actionList.map(a=><Link key={a.title} href={operationLink(selected,a.section)} className={s.action}><div className={s.actionIcon}><a.icon size={23}/></div><div><strong>{a.title}</strong><p>{a.description}</p></div><ArrowUpRight className={s.arrow} size={20}/></Link>)}</div></section>
          {showHalls&&<section className={s.section}><div className={s.sectionTitle}><h2>{tr("Hall occupancy","إشغال القاعات")}</h2><Link href={operationLink(selected,current.context.role==="Staff"?"venue":"home")}>{tr("Open floor plan","فتح خريطة القاعات")} <ArrowUpRight size={15}/></Link></div>{halls.length?<div className={s.halls}>{halls.map(h=><article key={h.id}><div><MapPin size={17}/><strong>{h.name}</strong></div><bdi>{h.occupied} / {h.capacity}</bdi><progress aria-label={h.name} max={h.capacity} value={h.occupied}/><span>{h.waiting} {tr("waiting","انتظار")}</span></article>)}</div>:<p className={s.muted}>{tr("No halls have been created yet.","لسه مفيش قاعات.")}</p>}</section>}
          <p className={s.muted}>{tr("Counts reflect the last successful refresh. Your role is verified on every operation.","الأعداد حسب آخر تحديث ناجح. صلاحيتك يتم التحقق منها مع كل عملية.")}</p>
        </>}
      </>}
    </>}
    </main>
  </div>;
}
