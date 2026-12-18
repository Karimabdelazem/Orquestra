'use client';
import {LanguageSwitch} from './language-switch';
import {useLocale} from '@/lib/locale';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useState,type FormEvent} from 'react';
import {BrandLink,Field} from './ui';
import {ArrowUpRight,Eye,EyeOff,LoaderCircle} from 'lucide-react';
import {identity,identityMessage,type Account} from '@/lib/identity-client';
import s from './identity.module.css';

export function AuthPage({register=false}:{register?:boolean}){
  const {t,locale}=useLocale();const ar=locale==="ar";
  const tr=(en:string,arabic:string)=>ar?arabic:en;
  const router=useRouter();
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[visible,setVisible]=useState(false);
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(busy)return;
    const f=new FormData(e.currentTarget),email=String(f.get("email")||"").trim(),password=String(f.get("password")||"");
    setBusy(true);setError("");
    let registered=false;
    try{
      if(register){await identity("auth/register","POST",{name:String(f.get("name")||"").trim(),email,password});registered=true;}
      await identity("auth/login","POST",{email,password});
      const me=await identity<Account>("users/me");
      router.replace(me.platformRole==="Admin"?"/admin":"/account");
    }catch(err){if(registered){router.replace("/login");}else setError(identityMessage(err,ar));}
    finally{setBusy(false);}
  }
  return <main id="main-content" className="auth-layout">
    <aside className="auth-art"><BrandLink/><div><div className="eyebrow">{t("YOUR EVENT. YOUR RHYTHM.")}</div><h1>{t("Behind every")}<br/>{t("great moment.")}</h1><p>{t("Everything in Sync.")}</p></div><span>{tr("Your account. Your team.","حسابك. فريقك.")}</span></aside>
    <section className="auth-form"><div className="auth-language"><LanguageSwitch/></div><BrandLink/>
      <h1>{register?tr("Create your account","أنشئ حسابك"):tr("Welcome back.","أهلًا بك من جديد.")}</h1>
      <p>{register?tr("Get started with your Orquestra account.","ابدأ باستخدام حسابك على أوركسترا."):tr("Sign in to manage your organizations.","سجّل دخولك لإدارة مؤسساتك.")}</p>
      <form onSubmit={submit} aria-busy={busy}>
        {register&&<Field label={tr("Full name","الاسم بالكامل")}><input autoComplete="name" name="name" minLength={2} maxLength={80} required disabled={busy}/></Field>}
        <Field label={tr("Email address","البريد الإلكتروني")}><input type="email" name="email" autoComplete="email" maxLength={254} required disabled={busy} dir="ltr"/></Field>
        <div className={s.password}><Field label={tr("Password","كلمة المرور")}><input name="password" type={visible?"text":"password"} autoComplete={register?"new-password":"current-password"} minLength={register?12:1} maxLength={128} required disabled={busy} dir="ltr"/></Field><button type="button" className={s.reveal} onClick={()=>setVisible(v=>!v)} aria-label={visible?tr("Hide password","إخفاء كلمة المرور"):tr("Show password","إظهار كلمة المرور")}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button></div>
        {register&&<p className={s.hint}>{tr("Use at least 12 characters.","استخدم 12 حرفًا على الأقل.")}</p>}
        {error&&<p className={s.error} role="alert">{error}</p>}
        <button disabled={busy} className="btn primary wide">{busy?<><LoaderCircle className={s.spin} size={18}/>{tr("Please wait…","جاري التنفيذ…")}</>:<>{register?tr("Create account","إنشاء حساب"):tr("Sign in","تسجيل الدخول")}<ArrowUpRight size={18}/></>}</button>
      </form>
      <p>{register?tr("Already have an account?","لديك حساب بالفعل؟"):tr("New to Orquestra?","أول مرة تستخدم أوركسترا؟")} <Link href={register?"/login":"/register"}>{register?tr("Log in","تسجيل الدخول"):tr("Create an account","أنشئ حسابًا")}</Link></p>
      <Link href="/">{t("← Back to homepage")}</Link>
    </section>
  </main>
}
