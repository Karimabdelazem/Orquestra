"use client";
import Link from "next/link";
import {PublicNav,Footer} from "./public-nav";
import {useLocale} from "@/lib/locale";
import {displayTime,type PlannedEvent} from "@/lib/planning-client";
import s from "./planning.module.css";
export function EventArchive({events,available}:{events:PlannedEvent[];available:boolean}){
 const {locale}=useLocale(),ar=locale==="ar",tr=(en:string,a:string)=>ar?a:en;
 return <><PublicNav/><main className={s.shell} id="main-content"><div className={s.heading}><div><h1>{tr("Event archive","أرشيف الفعاليات")}</h1><p>{tr("Completed events included in this site's build.","الفعاليات المكتملة وقت بناء الموقع.")}</p></div><Link className="btn outline" href="/events">{tr("Upcoming events","الفعاليات القادمة")}</Link></div>
 {!available?<p className={s.error}>{tr("The event service was unavailable at build time. Browse the live event list instead.","خدمة الفعاليات لم تكن متاحة وقت بناء الموقع. يمكنك تصفح القائمة المباشرة.")}</p>:!events.length?<p>{tr("No completed events at build time.","لا توجد فعاليات مكتملة وقت البناء.")}</p>:<div className={s.stack}>{events.map(e=><article className={s.card} key={e.id}><h2>{e.title}</h2><p>{displayTime(e.endsAt,locale,e.timezone)}</p><Link href={"/events/"+e.id}>{tr("View event","عرض الفعالية")}</Link></article>)}</div>}
 </main><Footer/></>;
}
