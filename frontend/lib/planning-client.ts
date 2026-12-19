export type EventStatus="draft"|"published"|"cancelled"|"completed";
export type EventType="exhibition"|"conference"|"university"|"competition";
export type PlannedEvent={id:string;title:string;slug:string;status:EventStatus;type:EventType;startsAt:string;endsAt:string;timezone:string;organizationId:string;capacity:number;venueName:string|null;description:string|null;registrationOpensAt:string|null;registrationClosesAt:string|null;coverImageUrl:string|null};
export type Session={id:string;eventId:string;title:string;description:string|null;speakers:{name:string;title?:string}[];room:string;track:string|null;startsAt:string;endsAt:string;status:string;delayMinutes:number};
export type Agenda={eventId:string;timezone:string;total:number;days:{date:string;sessions:Session[]}[]};
export type PageResult<T>={data:T[];meta:{page:number;limit:number;total:number;pages:number}};
export class PlanningError extends Error{constructor(public status:number,public code:string){super(code);}}
export async function planning<T>(path:string,org?:string,method="GET",body?:unknown):Promise<T>{
 const base=org?"/api/identity/planning/"+encodeURIComponent(org)+"/":"/api/planning/";
 let r:Response;
 try{r=await fetch(base+path,{method,cache:"no-store",credentials:"same-origin",signal:AbortSignal.timeout(25000),...(body!==undefined?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});}
 catch{throw new PlanningError(503,"PLANNING_UNAVAILABLE");}
 if(r.status===204)return undefined as T;
 const data=await r.json().catch(()=>null);
 if(!r.ok)throw new PlanningError(r.status,data?.code??data?.message??"PLANNING_UNAVAILABLE");
 return data as T;
}
export function planningMessage(error:unknown,ar:boolean){
 const e=error instanceof PlanningError?error:null;
 const words:Record<string,[string,string]>={
  SCHEDULE_CONFLICT:["Room already booked for this time.","القاعة محجوزة في نفس الوقت."],
  SPEAKER_CONFLICT:["A speaker is already scheduled at this time.","المتحدث عنده جلسة تانية في نفس الوقت."],
  SESSION_OUTSIDE_EVENT:["The session must fit within the event dates.","الجلسة لازم تكون داخل وقت الفعالية."],
  INVALID_EVENT_DATES:["End must be after start.","وقت النهاية لازم يكون بعد البداية."],
  INVALID_TIME_RANGE:["End must be after start.","وقت النهاية لازم يكون بعد البداية."],
  INVALID_REGISTRATION_WINDOW:["Check the registration dates.","راجع مواعيد التسجيل."],
  PUBLISHED_TERMS_LOCKED:["Capacity and timing are locked after publication.","السعة والمواعيد ثابتة بعد النشر."],
  CAPACITY_LOCKED:["Registration has opened; capacity is locked.","التسجيل بدأ والسعة ثابتة."],
  SLUG_TAKEN:["This event link is already in use.","رابط الفعالية مستخدم بالفعل."],
  EVENT_HAS_SESSIONS:["Remove sessions before deleting this draft or changing its time window.","احذف الجلسات قبل حذف المسودة أو تغيير مواعيدها."],
 };
 if(e&&words[e.code])return words[e.code][ar?1:0];
 if(e?.status===401)return ar?"سجّل الدخول أولًا.":"Sign in first.";
 if(e?.status===403)return ar?"الإجراء غير متاح لصلاحيتك.":"You don't have permission for this action.";
 if(e?.status===404)return ar?"الفعالية أو الجلسة غير موجودة.":"Event or session not found.";
 if(e?.status===400)return ar?"راجع البيانات المدخلة.":"Check your input.";
 if(e?.status===409)return ar?"التغيير يتعارض مع البيانات الحالية. حدّث الصفحة وحاول تاني.":"The change conflicts with current data. Refresh and try again.";
 return ar?"خدمة التخطيط غير متاحة. حاول تاني.":"Planning is unavailable. Try again.";
}
export function displayTime(value:string,locale:string,timeZone?:string){return new Intl.DateTimeFormat(locale==="ar"?"ar-EG":"en-GB",{dateStyle:"medium",timeStyle:"short",...(timeZone?{timeZone}:{})}).format(new Date(value));}
export const localInput=(value?:string|null)=>{if(!value)return "";const d=new Date(value);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);};

const labels:Record<string,string>={draft:"مسودة",published:"منشورة",completed:"مكتملة",cancelled:"ملغاة",exhibition:"معرض",conference:"مؤتمر",university:"فعالية جامعية",competition:"مسابقة",scheduled:"مجدولة",live:"جارية",delayed:"مؤجلة",done:"انتهت"};
export function planningLabel(value:string,ar:boolean){return ar?labels[value]??value:value;}
