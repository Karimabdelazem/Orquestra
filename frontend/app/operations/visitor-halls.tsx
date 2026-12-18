"use client";

import { useState } from "react";
import { CheckCircle2, LogOut, MapPin } from "lucide-react";
import { Panel, Empty } from "@/components/ui";
import { Booths } from "./booths";
import { ActionButton } from "./pending";
import { useCopy, type ViewProps } from "./view";
import s from "./styles.module.css";

export function VisitorHalls({ data, demo, write, clearFeedback }: Omit<ViewProps,"role"> & { clearFeedback: () => void }) {
  const { tr,t }=useCopy();
  const visit=data.visit;
  const current=data.zones.find(z=>z.id===visit?.zoneId);
  const queued=data.zones.find(z=>z.myPlace>0);
  const [chosen,setChosen]=useState("");
  const [confirm,setConfirm]=useState<number|null>(null);
  const zone=data.zones.find(z=>z.id===chosen)??current??data.zones[0];
  const inside=!!visit?.zoneId;
  const leaving=confirm===visit?.revision;
  return <div className={s.grid}>
    <Panel title={tr("Hall occupancy","إشغال القاعات")} description={tr("Based on confirmed entrance and exit scans.","حسب تسجيل الدخول والخروج.")}>
      {data.zones.length ? <div className={s.floor}>
        {data.zones.map(z=><button key={z.id} type="button" aria-pressed={zone?.id===z.id} onClick={()=>{setChosen(z.id);setConfirm(null);}}>
          <span><MapPin size={17}/>{z.name}</span>
          <strong dir="ltr">{z.occupied} / {z.capacity}</strong>
          <progress aria-label={z.name} value={z.occupied} max={z.capacity}/>
          <span>{t(z.level==="full"?"Full":z.level==="busy"?"Busy":"Normal")} · {z.waiting} {tr("waiting","انتظار")}</span>
          {visit?.zoneId===z.id && <span><CheckCircle2 size={16}/>{tr("You are here","أنت هنا")}</span>}
        </button>)}
      </div> : <Empty>{tr("No halls yet.","لسه مفيش قاعات.")}</Empty>}
      {zone&&<>
        <h3>{zone.name}</h3>
        <Booths key={zone.id} booths={data.halls.find(h=>h.id===zone.id)?.booths??[]} halls={data.halls} projects={demo.projects} admin={false} write={write} clearFeedback={clearFeedback}/>
      </>}
    </Panel>
    <Panel title={tr("Your hall status","حالة دخولك للقاعة")}>
      {!visit ? <p role="status">{tr("Refresh to check your current location.","حدّث الصفحة لمعرفة مكانك الحالي.")}</p>
      : inside ? <div className="stack">
        <div className={s.good} role="status"><CheckCircle2 size={20}/>{tr("Already inside","أنت بالفعل داخل القاعة")}: {current?.name??tr("Hall","القاعة")}</div>
        <p>{tr("Leave only when you physically exit. Your event pass stays active.","سجّل خروجك بعد خروجك فعليًا من القاعة. تذكرتك للفعالية ستظل سارية.")}</p>
        {leaving?<div className="stack">
          <p>{tr("Have you left the hall?","هل خرجت من القاعة بالفعل؟")}</p>
          <ActionButton path="checkins/self-exit" className="btn primary" onClick={async()=>{
            if(await write("checkins/self-exit",{zoneId:visit.zoneId,revision:visit.revision}))setConfirm(null);
          }}><LogOut size={17}/> {tr("Confirm hall exit","تأكيد الخروج من القاعة")}</ActionButton>
          <ActionButton path="checkins/self-exit" className="btn outline" onClick={()=>setConfirm(null)}>{tr("Cancel","إلغاء")}</ActionButton>
        </div>:<ActionButton path="checkins/self-exit" className="btn outline" onClick={()=>setConfirm(visit.revision)}><LogOut size={17}/>{tr("Leave hall","تسجيل الخروج من القاعة")}</ActionButton>}
        {queued && <ActionButton path="crowd/queue" method="DELETE" className="btn outline" onClick={()=>write("crowd/queue",undefined,"DELETE")}>{tr("Cancel remaining queue","إلغاء الطابور المتبقي")} · {queued.name}</ActionButton>}
      </div> : queued ? <div className="stack">
        <div className={s.good} role="status">{tr("Waiting for","مستني دخول")} {queued.name} · {tr("Position","الدور")} {queued.myPlace}</div>
        <p>{tr("Staff will scan your pass to admit you.","مسؤول الدخول هيسجل تذكرتك عند دخول القاعة.")}</p>
        <ActionButton path="crowd/queue" method="DELETE" className="btn outline" onClick={()=>write("crowd/queue",undefined,"DELETE")}>{tr("Leave queue","مغادرة الطابور")}</ActionButton>
      </div> : zone ? <div className="stack">
        <p>{visit.inside?tr("Inside the event, not in a hall.","داخل الفعالية، مش داخل قاعة."):tr("Not checked in to the event yet.","لسه مدخلتش الفعالية.")}</p>
        <ActionButton path="crowd/queue" className="btn primary" onClick={()=>write("crowd/queue",{zoneId:zone.id})}>{tr("Join queue","انضم للطابور")} · {zone.name}</ActionButton>
      </div> : <Empty>{tr("Choose a hall when available.","اختار قاعة لما تتوفر.")}</Empty>}
    </Panel>
  </div>;
}
