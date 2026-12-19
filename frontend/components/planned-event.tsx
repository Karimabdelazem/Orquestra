"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {useLocale} from "@/lib/locale";
import {PublicNav,Footer} from "./public-nav";
import {planning,planningMessage,planningLabel,displayTime,type Agenda,type PlannedEvent} from "@/lib/planning-client";
import {Rhythm} from "@/app/operations/pending";
import s from "./planning.module.css";
export function PlannedEventPage({id}:{id:string}){
 const {locale}=useLocale(),ar=locale==="ar",tr=(en:string,a:string)=>ar?a:en;
 const [event,setEvent]=useState<PlannedEvent>(),[agenda,setAgenda]=useState<Agenda>(),[error,setError]=useState<unknown>(),[live,setLive]=useState(false);
 useEffect(()=>{let active=true,stream:EventSource|undefined,timer:ReturnType<typeof setTimeout>,busy=false,again=false;
   async function refresh(){if(!active)return;if(busy){again=true;return;}busy=true;try{const [e,a]=await Promise.all([planning<PlannedEvent>("events/"+id),planning<Agenda>("schedules/events/"+id)]);if(active){setEvent(e);setAgenda(a);setError(undefined);}}catch(e){if(active)setError(e);}finally{busy=false;if(active&&again){again=false;void refresh();}}}
   void refresh();
   stream=new EventSource("/api/planning/schedules/events/"+encodeURIComponent(id)+"/stream");
   stream.onopen=()=>{if(active){setLive(true);void refresh();}};
   stream.onerror=()=>{if(active)setLive(false);};
   for(const type of ["session.created","session.updated","session.delayed","session.cancelled","session.deleted"])stream.addEventListener(type,()=>{clearTimeout(timer);timer=setTimeout(()=>void refresh(),120);});
   return()=>{active=false;clearTimeout(timer);stream?.close();};
 },[id]);
 return <><PublicNav/><main className={s.shell} id="main-content">
 <Link href="/events">{tr("← All events","كل الفعاليات")}</Link>
 {error!==undefined&&<p className={s.error} role="alert">{planningMessage(error,ar)}</p>}
 {!event?error===undefined&&<p className={s.wait}><Rhythm/>{tr("Loading event","جاري تحميل الفعالية")}</p>:<div className={s.stack}><section className={s.hero}><span>{planningLabel(event.status,ar)}</span><h1>{event.title}</h1><p>{event.description}</p><p>{displayTime(event.startsAt,locale,event.timezone)} — {displayTime(event.endsAt,locale,event.timezone)}</p><p>{event.venueName} · {tr("Capacity","السعة")} {event.capacity}</p><div className={s.actions}><Link className="btn primary" href={"/operations/"+event.organizationId+"?event="+event.id}>{tr("Open event & my pass","دخول الفعالية والتذكرة")}</Link><Link className="btn outline" href={"/exhibitions/"+event.organizationId+"/"+event.id}>{tr("Projects & exhibitions","المشروعات والمعارض")}</Link></div></section>
 <section className={s.card}><div className={s.row}><h2>{tr("Live agenda","الجدول المباشر")}</h2><span className={s.pill}>{live?tr("Live","مباشر"):tr("Reconnecting","إعادة الاتصال")}</span></div>
 {!agenda?<p className={s.wait}><Rhythm/>{tr("Loading agenda","جاري تحميل الجدول")}</p>:!agenda.total?<p>{tr("No sessions announced yet.","لم يتم الإعلان عن جلسات بعد.")}</p>:agenda.days.map(d=><div key={d.date}><h3>{d.date}</h3>{d.sessions.map(session=><article className={s.session} key={session.id}><div className={s.row}><h3>{session.title}</h3><span className={s.pill}>{planningLabel(session.status,ar)}</span></div><p>{displayTime(session.startsAt,locale,event.timezone)} — {displayTime(session.endsAt,locale,event.timezone)}</p><p>{session.room} · {session.speakers.map(sp=>sp.name).join(", ")}</p>{session.description&&<p>{session.description}</p>}</article>)}</div>)}
 </section></div>}
 </main><Footer/></>;
}
