"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {ExhibitionsLive} from "@/features/exhibitions-live";
import type {Role} from "@/lib/model";
import {PublicNav,Footer} from "./public-nav";
import {useLocale} from "@/lib/locale";
import {Rhythm} from "@/app/operations/pending";
import styles from "./planning.module.css";
export function ExhibitionWorkspace({organizationId,eventId}:{organizationId:string;eventId:string}){
 const {locale}=useLocale(),ar=locale==="ar";
 const scope=organizationId+"/"+eventId;
 const [role,setRole]=useState<Role>(),[title,setTitle]=useState(""),[status,setStatus]=useState<number>();
 useEffect(()=>{let current=true;fetch("/api/identity/exhibitions/"+scope+"/context",{cache:"no-store"}).then(async r=>{if(!current)return;setStatus(r.status);if(r.ok){const c=await r.json();if(current){setRole(c.role);setTitle(c.eventTitle);}}}).catch(()=>{if(current)setStatus(503)});return()=>{current=false;};},[scope]);
 return <><PublicNav/><main className={styles.shell}><Link href={"/events/"+eventId}>{ar?"العودة للفعالية":"Back to event"}</Link><h1>{title}</h1>{role?<ExhibitionsLive role={role} eventId={eventId} scope={scope}/>:status===401?<p>{ar?"سجل الدخول أولاً":"Sign in to continue"} · <Link href="/login">{ar?"تسجيل الدخول":"Sign in"}</Link></p>:status&&status!==200?<p role="alert">{ar?"تعذر فتح المعرض. تأكد من صلاحياتك ومن تشغيل الخدمات.":"Unable to open exhibitions. Check access and service availability."}</p>:<p className={styles.wait}><Rhythm/>{ar?"جاري التحميل":"Loading exhibitions"}</p>}</main><Footer/></>;
}
