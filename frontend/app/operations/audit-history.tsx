"use client";
import { useEffect, useState } from "react";
import { History, RefreshCw } from "lucide-react";
import { Panel, Empty } from "@/components/ui";
import { accountApi } from "./api";
import { useCopy } from "./view";
import { Rhythm } from "./pending";
import s from "./styles.module.css";
import a from "./audit-history.module.css";

const labels: Record<string,[string,string]> = {
  "event.published":["Event published","نشر الفعالية"],
  "event.updated":["Event updated","تعديل الفعالية"],
  "event.cancelled":["Event cancelled","إلغاء الفعالية"],
  "project.published":["Project published","نشر المشروع"],
  "registration.confirmed":["Reservation confirmed","تأكيد الحجز"],
  "registration.cancelled":["Reservation cancelled","إلغاء الحجز"],
  "visitor.checked_in":["Event entry","دخول الفعالية"],
  "visitor.checked_out":["Event exit","خروج الفعالية"],
  "visitor.zone_entered":["Hall entry","دخول القاعة"],
  "visitor.zone_exited":["Hall exit","خروج القاعة"],
  "evaluation.submitted":["Evaluation submitted","إرسال التقييم"],
  "awards.published":["Awards published","نشر النتائج"],
};
type Entry={id:string;kind:string;source:string;subjectId:string|null;zoneId:string|null;occurredAt:string};
type Result={items:Entry[];page:number;hasMore:boolean};
export function AuditHistory({organizationId,eventId}:{organizationId:string;eventId:string}) {
  const {tr,ar}=useCopy();
  const [category,setCategory]=useState("all");
  const [page,setPage]=useState(1);
  const [version,setVersion]=useState(0);
  const [result,setResult]=useState<Result>();
  const [loading,setLoading]=useState(true);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    let active=true;
    setLoading(true);setFailed(false);setResult(undefined);
    accountApi<Result>(organizationId,"audit?"+new URLSearchParams({category,page:String(page)}),"GET",undefined,eventId)
      .then(r=>{if(active)setResult(r);})
      .catch(()=>{if(active)setFailed(true);})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[organizationId,eventId,category,page,version]);
  const refresh=()=>setVersion(n=>n+1);
  return <Panel title={tr("Audit & access history","سجل العمليات والدخول")}>
    <div className={s.row}>
      <p className={a.description}>{tr("Recorded activity for this event. Entries arrive after the services confirm their operations.","العمليات المسجلة للفعالية دي. السجلات بتظهر بعد تأكيد الخدمات للعملية.")}</p>
      <button type="button" className="btn outline" disabled={loading} onClick={refresh}>{loading?<Rhythm/>:<RefreshCw size={16}/>} {tr("Refresh history","تحديث السجل")}</button>
    </div>
    <div className={a.filters}>
      <label htmlFor="audit-type">{tr("Activity type","نوع العملية")}</label>
      <select id="audit-type" value={category} onChange={e=>{setCategory(e.target.value);setPage(1);}}>
        <option value="all">{tr("All activity","كل العمليات")}</option>
        <option value="access">{tr("Entries & exits","الدخول والخروج")}</option>
        <option value="activity">{tr("Event activity","عمليات الفعالية")}</option>
      </select>
    </div>
    <div aria-busy={loading} className={a.results}>
      {loading?<div className={s.wait} role="status"><Rhythm/>{tr("Loading history…","جاري تحميل السجل…")}</div>:
      failed?<div role="alert"><p>{tr("Could not load history. Check your access or try again.","تعذر تحميل السجل. راجع الصلاحيات أو حاول تاني.")}</p><button className="btn outline" onClick={refresh}>{tr("Retry","حاول تاني")}</button></div>:
      !result?.items.length?<Empty>{tr("No recorded activity yet. Try a new reservation or check-in.","لسه مفيش عمليات مسجلة. جرّب حجز أو تسجيل دخول جديد.")}</Empty>:
      <ul className={a.list}>{result.items.map(item=><li key={item.id}>
        <div className={a.icon}><History size={19}/></div>
        <div className={a.details}><strong>{labels[item.kind]?.[ar?1:0]??item.kind}</strong><small dir="ltr">{item.source}</small>
          {item.subjectId&&<small>{tr("Reference","المرجع")}: <code dir="ltr">{item.subjectId}</code></small>}
          {item.zoneId&&<small>{tr("Hall reference","مرجع القاعة")}: <code dir="ltr">{item.zoneId}</code></small>}
        </div>
        <time dateTime={item.occurredAt}>{new Date(item.occurredAt).toLocaleString(ar?"ar-EG":"en-GB")}</time>
      </li>)}</ul>}
    </div>
    <div className={s.row}>
      <button type="button" className="btn outline" disabled={loading||page===1} onClick={()=>setPage(n=>n-1)}>{tr("Previous","السابق")}</button>
      <span>{tr("Page","صفحة")} {page}</span>
      <button type="button" className="btn outline" disabled={loading||!result?.hasMore||page>=1000} onClick={()=>setPage(n=>n+1)}>{tr("Next","التالي")}</button>
    </div>
  </Panel>;
}
