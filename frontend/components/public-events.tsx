"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {CalendarDays,MapPin,ArrowUpRight,Search} from "lucide-react";
import {PublicNav,Footer} from "@/components/public-nav";
import {useLocale} from "@/lib/locale";
import {planning,displayTime,planningMessage,planningLabel,type PlannedEvent,type PageResult} from "@/lib/planning-client";
import {Rhythm} from "@/app/operations/pending";
import s from "@/components/planning.module.css";
export function PublicEvents({initial}:{initial?:PageResult<PlannedEvent>}){
 const {locale}=useLocale(),ar=locale==="ar",tr=(en:string,a:string)=>ar?a:en;
 const [events,setEvents]=useState<PlannedEvent[]>(initial?.data??[]),[q,setQ]=useState(""),[page,setPage]=useState(1),[pages,setPages]=useState(initial?.meta.pages??1),[loading,setLoading]=useState(!initial),[error,setError]=useState<unknown>();
 useEffect(()=>{let active=true;const timer=setTimeout(()=>{setLoading(true);setError(undefined);planning<PageResult<PlannedEvent>>("events?limit=12&page="+page+"&q="+encodeURIComponent(q)).then(r=>{if(active){setEvents(r.data);setPages(r.meta.pages);}}).catch(e=>active&&setError(e)).finally(()=>active&&setLoading(false));},200);return()=>{active=false;clearTimeout(timer);};},[q,page]);
 return <><PublicNav/><main className="wrap section-space" id="main-content"><div className={s.heading}><div><h1 className="display-heading">{tr("Find your next experience.","اكتشف فعاليتك القادمة.")}</h1><p>{tr("Explore published events and their live agendas.","اكتشف الفعاليات المنشورة وجداولها المباشرة.")}</p></div><div className={s.actions}><Link href="/events/archive" className="btn outline">{tr("Event archive","أرشيف الفعاليات")}</Link><Link href="/planning" className="btn outline">{tr("Plan an event","تخطيط فعالية")}</Link></div></div>
 <label className="search public-search"><Search size={19}/><input aria-label={tr("Search events","ابحث عن فعالية")} placeholder={tr("Search events","ابحث عن فعالية")} value={q} onChange={e=>{setQ(e.target.value);setPage(1);}}/></label>
 {error!==undefined?<p className={s.error} role="alert">{planningMessage(error,ar)}</p>:loading?<p className={s.wait}><Rhythm/>{tr("Loading events","جاري تحميل الفعاليات")}</p>:<><div className="public-event-grid">{events.map((e,i)=><article className="public-event" key={e.id}><div className={"event-poster poster-"+i%3}><strong>{e.title}</strong><small>{planningLabel(e.type,ar)}</small></div><div className="event-body"><h2>{e.title}</h2><p>{e.description}</p><p className="meta"><CalendarDays size={16}/>{displayTime(e.startsAt,locale,e.timezone)}</p>{e.venueName&&<p className="meta"><MapPin size={16}/>{e.venueName}</p>}<Link className="btn primary" href={"/events/"+e.id}>{tr("View event","عرض الفعالية")}<ArrowUpRight size={16}/></Link></div></article>)}</div>{!events.length&&<p>{tr("No published events match your search.","لا توجد فعاليات منشورة تطابق بحثك.")}</p>}{pages>1&&<div className={s.actions}><button className="btn outline" disabled={page<=1} onClick={()=>setPage(n=>n-1)}>{tr("Previous","السابق")}</button><span>{page}/{pages}</span><button className="btn outline" disabled={page>=pages} onClick={()=>setPage(n=>n+1)}>{tr("Next","التالي")}</button></div>}</>}
 </main><Footer/></>;
}
