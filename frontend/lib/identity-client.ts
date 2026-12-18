export type Account={id:string;name:string;email:string;createdAt:string;platformRole:"Admin"|"Visitor"};
export type Role="Admin"|"Owner"|"Organizer"|"Staff"|"Judge"|"Exhibitor"|"Visitor";
export const memberRoles=["Organizer","Staff","Judge","Exhibitor","Visitor"] as const;
export type Organization={id:string;name:string;createdAt:string;role:Role};
export type Member={id:string;accountId:string;displayName:string;role:Role};
export type Invitation={id:string;role:Role;expiresAt:string;createdAt:string};
export type OrganizationDetail=Organization & {members:Member[];invitations:Invitation[]};
export class IdentityError extends Error {
  constructor(public status:number,public code:string){super(code);}
}
export async function identity<T>(path:string,method="GET",body?:unknown):Promise<T> {
  let response:Response;
  try {
    response=await fetch("/api/identity/"+path,{method,credentials:"same-origin",cache:"no-store",
      ...(body!==undefined?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{}),
      signal:AbortSignal.timeout(30000),
    });
  } catch {throw new IdentityError(503,"IDENTITY_UNAVAILABLE");}
  const data=await response.json().catch(()=>null);
  if(!response.ok) throw new IdentityError(response.status, typeof data?.message==="string"?data.message:"INVALID_INPUT");
  return data as T;
}
export function identityMessage(error:unknown,ar:boolean) {
  const e=error instanceof IdentityError?error:null;
  if(e?.status===401)return ar?"البيانات غير صحيحة أو انتهت الجلسة.":"Invalid credentials or expired session.";
  if(e?.status===403)return ar?"ليس لديك الصلاحية لتنفيذ هذا الإجراء.":"You don't have permission for this action.";
  if(e?.code==="EMAIL_ALREADY_EXISTS")return ar?"البريد الإلكتروني مسجل بالفعل.":"This email is already registered.";
  if(e?.code==="ALREADY_MEMBER")return ar?"أنت عضو بالفعل في المؤسسة.":"You already belong to this organization.";
  if(e?.code==="INVITATION_INVALID")return ar?"الدعوة غير صالحة أو انتهت أو استُخدمت.":"This invitation is invalid, expired or used.";
  if(e?.status===404)return ar?"العنصر غير موجود أو غير متاح لحسابك.":"This item isn't available to your account.";
  if(e?.status===409)return ar?"تعذر حفظ التغيير لأنه يتعارض مع بيانات موجودة.":"The change conflicts with existing data.";
  if(e?.status===429)return ar?"محاولات كثيرة، انتظر قليلًا وحاول مرة أخرى.":"Too many requests. Try again shortly.";
  if(e?.status===400)return ar?"راجع البيانات المدخلة وحاول مرة أخرى.":"Check your details and try again.";
  return ar?"تعذر الاتصال بخدمة الهوية. حاول مرة أخرى.":"Identity is unavailable. Please try again.";
}
