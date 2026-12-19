"use client";
import {useEffect,useState,useRef,type FormEvent} from "react";
import Link from "next/link";
import {CalendarDays,Plus,ArrowUpRight} from "lucide-react";
import {BrandLink} from "./ui";
import {LanguageSwitch} from "./language-switch";
import {useLocale} from "@/lib/locale";
import {identity,type Organization} from "@/lib/identity-client";
import {planning,planningMessage,displayTime,localInput,type PlannedEvent,type Session,type Agenda,type PageResult,type EventType} from "@/lib/planning-client";
import {Rhythm} from "@/app/operations/pending";
import s from "./planning.module.css";

type Tr=(en:string,ar:string)=>string;
const types:EventType[]=["exhibition","conference","university","competition"];
const typeAr:Record<string,string>={exhibition:"معرض",conference:"مؤتمر",university:"فعالية جامعية",competition:"مسابقة",draft:"مسودة",published:"منشورة",cancelled:"ملغاة",completed:"مكتملة",scheduled:"مجدولة",live:"جارية",delayed:"مؤجلة",done:"انتهت"};
const styleStatus=(value:string,tr:Tr)=>tr(value,typeAr[value]??value);
function Field({label,name,value,type="text",required=false,disabled=false}:{label:string;name:string;value?:string|number|null;type?:string;required?:boolean;disabled?:boolean}){
 return <label>{label}<input type={type} name={name} defaultValue={value??""} required={required} disabled={disabled} min={type==="number"?1:undefined}/></label>;
}
function eventPayload(form:HTMLFormElement,event?:PlannedEvent){
 const f=new FormData(form),value=(k:string)=>String(f.get(k)??"").trim();
 const body:Record<string,unknown>={title:value("title"),type:value("type"),description:value("description")||null,venueName:value("venueName")||null};
 if(!event||event.status==="draft"){
  const date=(k:string)=>value(k)?new Date(value(k)).toISOString():null;
  Object.assign(body,{capacity:Number(value("capacity")),startsAt:date("startsAt"),endsAt:date("endsAt"),registrationOpensAt:date("registrationOpensAt"),registrationClosesAt:date("registrationClosesAt"),timezone:event?.timezone??"Africa/Cairo"});
 }
 return body;
}
function EventForm({event,busy,tr,save,hasSessions}:{event?:PlannedEvent;busy:boolean;tr:Tr;save:(body:unknown)=>void;hasSessions:boolean}){
 const editable=!event||event.status==="draft"||event.status==="published";
 const locked=!!event&&(event.status!=="draft"||hasSessions);
 return <form className={s.form} onSubmit={e=>{e.preventDefault();const body=eventPayload(e.currentTarget,event);if(locked)for(const k of ["startsAt","endsAt","timezone","capacity","registrationOpensAt","registrationClosesAt"])delete body[k];save(body);}}>
  <fieldset disabled={busy||!editable}>
   <Field label={tr("Event title","اسم الفعالية")} name="title" value={event?.title} required/>
   <div className={s.fields}><label>{tr("Event type","نوع الفعالية")}<select name="type" defaultValue={event?.type??"conference"}>{types.map(t=><option value={t} key={t}>{styleStatus(t,tr)}</option>)}</select></label><Field label={tr("Capacity","السعة")} name="capacity" type="number" value={event?.capacity??100} required disabled={locked}/></div>
   <Field label={tr("Venue","المكان")} name="venueName" value={event?.venueName}/>
   <label>{tr("Description","الوصف")}<textarea name="description" defaultValue={event?.description??""}/></label>
   <p className={s.muted}>{tr("Times are entered in your device's local timezone.","المواعيد حسب التوقيت المحلي على جهازك.")}</p>
   <div className={s.fields}><Field label={tr("Starts at","بداية الفعالية")} name="startsAt" type="datetime-local" value={localInput(event?.startsAt)} required disabled={locked}/><Field label={tr("Ends at","نهاية الفعالية")} name="endsAt" type="datetime-local" value={localInput(event?.endsAt)} required disabled={locked}/></div>
   <div className={s.fields}><Field label={tr("Registration opens (optional)","فتح التسجيل (اختياري)")} name="registrationOpensAt" type="datetime-local" value={localInput(event?.registrationOpensAt)} disabled={locked}/><Field label={tr("Registration closes (optional)","غلق التسجيل (اختياري)")} name="registrationClosesAt" type="datetime-local" value={localInput(event?.registrationClosesAt)} disabled={locked}/></div>
   {locked&&<p className={s.muted}>{tr("Timing and capacity are locked while sessions exist or after publication.","المواعيد والسعة ثابتة أثناء وجود جلسات أو بعد النشر.")}</p>}
   {editable&&<button className="btn primary" disabled={busy}>{busy?<Rhythm/>:null}{event?tr("Save changes","حفظ التعديلات"):tr("Create draft","إنشاء مسودة")}</button>}
  </fieldset>
 </form>;
}
function SessionForm({session,busy,tr,save,cancel}:{session?:Session;busy:boolean;tr:Tr;save:(body:unknown)=>void;cancel?:()=>void}){
 function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget),v=(k:string)=>String(f.get(k)??"").trim();save({title:v("title"),room:v("room"),description:v("description")||null,track:v("track")||null,speakers:v("speakers").split(",").map(x=>x.trim()).filter(Boolean).map(name=>({name})),startsAt:new Date(v("startsAt")).toISOString(),endsAt:new Date(v("endsAt")).toISOString()});}
 return <form className={s.form} onSubmit={submit}><fieldset disabled={busy}>
  <Field label={tr("Session title","اسم الجلسة")} name="title" value={session?.title} required/>
  <div className={s.fields}><Field label={tr("Room","القاعة")} name="room" value={session?.room} required/><Field label={tr("Track","المسار")} name="track" value={session?.track}/></div>
  <Field label={tr("Speakers (comma separated)","المتحدثون (مفصولين بفاصلة)")} name="speakers" value={session?.speakers.map(sp=>sp.name).join(", ")}/>
  <label>{tr("Description","الوصف")}<textarea name="description" defaultValue={session?.description??""}/></label>
  <div className={s.fields}><Field label={tr("Starts at","البداية")} name="startsAt" type="datetime-local" value={localInput(session?.startsAt)} required/><Field label={tr("Ends at","النهاية")} name="endsAt" type="datetime-local" value={localInput(session?.endsAt)} required/></div>
  <div className={s.actions}><button className="btn primary" disabled={busy}>{busy?<Rhythm/>:null}{session?tr("Save session","حفظ الجلسة"):tr("Add session","إضافة جلسة")}</button>{cancel&&<button type="button" className="btn outline" onClick={cancel}>{tr("Cancel edit","إلغاء التعديل")}</button>}</div>
 </fieldset></form>;
}
export type PlanningInitial={orgs:Organization[];org:string;events:PageResult<PlannedEvent>};
export function PlanningManager({initialOrg,initialData}:{initialOrg?:string;initialData?:PlanningInitial}){
 const {locale}=useLocale(),ar=locale==="ar",tr:Tr=(en,a)=>ar?a:en;
 const [orgs,setOrgs]=useState<Organization[]>(initialData?.orgs??[]),[org,setOrg]=useState(initialData?.org??""),[events,setEvents]=useState<PlannedEvent[]>(initialData?.events.data??[]),[selected,setSelected]=useState(""),[agenda,setAgenda]=useState<Agenda|null>(null);
 const [loading,setLoading]=useState(!initialData),[initial,setInitial]=useState(!initialData),[busy,setBusy]=useState(false),[error,setError]=useState<unknown>(),[notice,setNotice]=useState(false),[editing,setEditing]=useState<string>(),[version,setVersion]=useState(0),[page,setPage]=useState(1),[pages,setPages]=useState(initialData?.events.meta.pages??1);
 const lock=useRef(false);
 const current=events.find(e=>e.id===selected);
 useEffect(()=>{let alive=true;identity<Organization[]>("organizations").then(list=>{if(!alive)return;const allowed=list.filter(o=>["Admin","Organizer"].includes(o.role));setOrgs(allowed);setOrg(allowed.find(o=>o.id===initialOrg)?.id??allowed[0]?.id??"");}).catch(e=>alive&&setError(e)).finally(()=>alive&&setInitial(false));return()=>{alive=false;};},[initialOrg]);
 useEffect(()=>{if(!org){setLoading(false);return;}let alive=true;setLoading(true);planning<PageResult<PlannedEvent>>("events/mine?page="+page,org).then(result=>{if(!alive)return;setEvents(result.data);setPages(result.meta.pages);setSelected(prev=>result.data.some(e=>e.id===prev)?prev:"");}).catch(e=>alive&&setError(e)).finally(()=>alive&&setLoading(false));return()=>{alive=false;};},[org,version,page]);
 useEffect(()=>{let alive=true;setAgenda(null);setEditing(undefined);if(selected&&org)planning<Agenda>("schedules/events/"+selected,org).then(a=>alive&&setAgenda(a)).catch(e=>alive&&setError(e));return()=>{alive=false;};},[selected,org,version]);
 async function mutate(path:string,method:string,body?:unknown,selectNew=false){
   if(lock.current)return;lock.current=true;setBusy(true);setNotice(false);setError(undefined);
   try{const result=await planning<PlannedEvent>(path,org,method,body);if(selectNew&&result?.id)setSelected(result.id);setNotice(true);setVersion(n=>n+1);}
   catch(e){setError(e);}finally{lock.current=false;setBusy(false);}
 }
 const editable=current&&["draft","published"].includes(current.status);
 const sessions=agenda?.days.flatMap(d=>d.sessions)??[];
 return <main className={s.shell} id="main-content">
  <header className={s.header}><BrandLink/><div className={s.actions}><Link className="btn outline" href="/dashboard">{tr("Dashboard","لوحة التحكم")}</Link><Link href="/events">{tr("Public events","الفعاليات العامة")}</Link><LanguageSwitch/></div></header>
  <div className={s.heading}><div><h1>{tr("Event planning","تخطيط الفعاليات")}</h1><p>{tr("Create events, coordinate rooms and publish the agenda.","أنشئ الفعاليات ونظّم القاعات وانشر الجدول.")}</p></div>
  {!!orgs.length&&<label className={s.label}>{tr("Organization","المؤسسة")}<select className={s.select} disabled={busy} value={org} onChange={e=>{setOrg(e.target.value);setSelected("");setEvents([]);setPage(1);setError(undefined);}}>{orgs.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>}</div>
  {error!==undefined&&<p className={s.error} role="alert">{planningMessage(error,ar)} <Link href="/login">{tr("Sign in","تسجيل الدخول")}</Link></p>}
  {notice&&<p className={s.notice} role="status">{tr("Changes saved.","تم حفظ التعديلات.")}</p>}
  {initial?<p className={s.wait}><Rhythm/>{tr("Loading organizations","جاري تحميل المؤسسات")}</p>:!orgs.length?<section className={s.card}><h2>{tr("Organizer access required","تحتاج صلاحية منظم")}</h2><Link href="/dashboard">{tr("Back to dashboard","العودة للوحة التحكم")}</Link></section>:<div className={s.layout}>
    <aside className={s.card}><div className={s.row}><h2>{tr("Your events","فعالياتك")}</h2><button className="btn primary" disabled={busy} onClick={()=>{setSelected("");setNotice(false);}}><Plus size={16}/>{tr("New","جديدة")}</button></div>
     {loading?<p className={s.wait}><Rhythm/>{tr("Loading events","جاري تحميل الفعاليات")}</p>:<div className={s.list}>{events.map(e=><button key={e.id} className={s.item} aria-pressed={e.id===selected} disabled={busy} onClick={()=>{setSelected(e.id);setNotice(false);}}><strong>{e.title}</strong><span className={s.pill}>{styleStatus(e.status,tr)}</span><small>{displayTime(e.startsAt,locale,e.timezone)}</small></button>)}{!events.length&&<p>{tr("No events yet.","لا توجد فعاليات بعد.")}</p>}</div>}
     {pages>1&&<div className={s.actions}><button className="btn outline" disabled={page<=1||loading||busy} onClick={()=>setPage(n=>n-1)}>{tr("Previous","السابق")}</button><span>{page}/{pages}</span><button className="btn outline" disabled={page>=pages||loading||busy} onClick={()=>setPage(n=>n+1)}>{tr("Next","التالي")}</button></div>}
    </aside>
    <div className={s.stack}><section className={s.card}><div className={s.row}><h2>{current?.title??tr("Create an event","إنشاء فعالية")}</h2>{current&&<span className={s.pill}>{styleStatus(current.status,tr)}</span>}</div>
      <EventForm key={(current?.id??"new")+":"+version+":"+(!current?"":String(!!agenda&&agenda.total>0))} event={current} busy={busy||(!!current&&!agenda)} tr={tr} hasSessions={!!agenda&&agenda.total>0} save={body=>void mutate(current?"events/"+current.id:"events",current?"PATCH":"POST",body,!current)}/>
      {current&&<div className={s.actions}>
       {current.status==="draft"&&<><button className="btn primary" disabled={busy||!agenda} onClick={()=>{if(window.confirm(tr("Publish this event publicly?","انشر الفعالية للجمهور؟")))void mutate("events/"+current.id+"/publish","POST",{});}}>{tr("Publish event","نشر الفعالية")}</button><button className={"btn outline "+s.danger} disabled={busy||!agenda||!!sessions.length} onClick={()=>{if(window.confirm(tr("Delete this draft?","حذف المسودة؟")))void mutate("events/"+current.id,"DELETE");}}>{tr("Delete draft","حذف المسودة")}</button></>}
       {current.status==="published"&&<><button className="btn outline" disabled={busy} onClick={()=>{if(window.confirm(tr("Complete this event?","إنهاء الفعالية؟")))void mutate("events/"+current.id+"/complete","POST",{});}}>{tr("Complete","إنهاء")}</button><button className={"btn outline "+s.danger} disabled={busy} onClick={()=>{if(window.confirm(tr("Cancel this event?","إلغاء الفعالية؟")))void mutate("events/"+current.id+"/cancel","POST",{});}}>{tr("Cancel event","إلغاء الفعالية")}</button></>}
       {current.status!=="draft"&&<><Link href={"/events/"+current.id} className="btn outline">{tr("Public page","الصفحة العامة")}<ArrowUpRight size={16}/></Link><Link href={"/operations/"+org+"?event="+current.id} className="btn outline">{tr("Event operations","إدارة الفعالية")}<ArrowUpRight size={16}/></Link></>}
      </div>}
    </section>
    {current&&<section className={s.card}><div className={s.row}><h2><CalendarDays size={20}/> {tr("Agenda","الجدول")}</h2><span>{agenda?.total??"—"} {tr("sessions","جلسة")}</span></div>
      {!agenda?<p className={s.wait}><Rhythm/>{tr("Loading schedule","جاري تحميل الجدول")}</p>:<>{agenda.days.map(day=><div key={day.date}><h3>{day.date}</h3>{day.sessions.map(session=><article className={s.session} key={session.id}><div className={s.row}><h3>{session.title}</h3><span className={s.pill}>{styleStatus(session.status,tr)}</span></div><p>{displayTime(session.startsAt,locale,current.timezone)} — {displayTime(session.endsAt,locale,current.timezone)}</p><p className={s.muted}>{session.room} · {session.speakers.map(sp=>sp.name).join(", ")}</p>
       {editable&&<>{editing===session.id?<SessionForm key={session.id+version} session={session} busy={busy} tr={tr} save={body=>void mutate("schedules/sessions/"+session.id,"PATCH",body)} cancel={()=>setEditing(undefined)}/>:<div className={s.actions}>{session.status!=="cancelled"&&<><button className="btn outline" disabled={busy} onClick={()=>setEditing(session.id)}>{tr("Edit","تعديل")}</button>{session.status!=="done"&&<button className="btn outline" disabled={busy} onClick={()=>void mutate("schedules/sessions/"+session.id,"PATCH",{status:session.status==="live"?"done":"live"})}>{session.status==="live"?tr("Mark done","إنهاء الجلسة"):tr("Go live","بدء الجلسة")}</button>}<button className={"btn outline "+s.danger} disabled={busy} onClick={()=>{if(window.confirm(tr("Cancel this session?","إلغاء الجلسة؟")))void mutate("schedules/sessions/"+session.id+"/cancel","POST",{});}}>{tr("Cancel","إلغاء")}</button></>}<button className={"btn outline "+s.danger} disabled={busy} onClick={()=>{if(window.confirm(tr("Delete this session?","حذف الجلسة؟")))void mutate("schedules/sessions/"+session.id,"DELETE");}}>{tr("Delete","حذف")}</button></div>}
       {!["cancelled","done"].includes(session.status)&&<form className={s.form} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void mutate("schedules/sessions/"+session.id+"/delay?cascade="+String(f.has("cascade")),"POST",{minutes:Number(f.get("minutes"))});}}><div className={s.actions}><label>{tr("Delay (minutes)","التأخير (دقائق)")}<input name="minutes" type="number" min={1} max={240} defaultValue={15} required disabled={busy}/></label><label><input type="checkbox" name="cascade" disabled={busy}/> {tr("Move following sessions","حرّك الجلسات التالية")}</label><button className="btn outline" disabled={busy}>{tr("Apply delay","تطبيق التأخير")}</button></div></form>}
       </>}</article>)}</div>)}
       {editable&&<><h3>{tr("Add a session","إضافة جلسة")}</h3><SessionForm key={current.id+":"+version} busy={busy} tr={tr} save={body=>void mutate("schedules/events/"+current.id+"/sessions","POST",body)}/></>}
      </>}
    </section>}
    </div>
  </div>}
 </main>;
}
