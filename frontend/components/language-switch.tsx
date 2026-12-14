'use client';
import {Globe2} from 'lucide-react';
import {useLocale} from '@/lib/locale';
export function LanguageSwitch(){const {locale,setLocale,t}=useLocale();return <div className="language-switch" role="group" aria-label={t('Language')}><Globe2 size={15} aria-hidden="true"/><button type="button" lang="en" aria-pressed={locale==='en'} onClick={()=>setLocale('en')}>EN</button><button type="button" lang="ar" aria-pressed={locale==='ar'} onClick={()=>setLocale('ar')}>عربي</button></div>}
export function SkipLink(){const {t}=useLocale();return <a className="skip" href="#main-content">{t('Skip to content')}</a>}
