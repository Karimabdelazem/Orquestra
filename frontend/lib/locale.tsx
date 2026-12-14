'use client';
import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import {translate,type Locale} from './translate';
export type {Locale} from './translate';
const LocaleContext=createContext<{locale:Locale;setLocale:(v:Locale)=>void;t:(text:string)=>string}>({locale:'en',setLocale:()=>{},t:s=>s});
export function LocaleProvider({children}:{children:ReactNode}){
  const [locale,setValue]=useState<Locale>('en');
  useEffect(()=>{try{const stored=localStorage.getItem('orquestra-language');if(stored==='ar'||stored==='en')setValue(stored)}catch{}},[]);
  useEffect(()=>{document.documentElement.lang=locale;document.documentElement.dir=locale==='ar'?'rtl':'ltr'},[locale]);
  function setLocale(v:Locale){setValue(v);try{localStorage.setItem('orquestra-language',v)}catch{}}
  return <LocaleContext.Provider value={{locale,setLocale,t:text=>translate(locale,text)}}>{children}</LocaleContext.Provider>;
}
export const useLocale=()=>useContext(LocaleContext);
