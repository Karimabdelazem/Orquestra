'use client';
import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import {useLocale} from './locale';
import {makeSeed} from './seed';
import type {State,Role} from './model';
const key='orquestra-demo-v1';
type Store={ready:boolean;state:State;setState:(fn:(s:State)=>State)=>void;role:Role;setRole:(r:Role)=>void;eventId:string;setEventId:(id:string)=>void;toast:string;notify:(s:string)=>void;reset:()=>void};
const Context=createContext<Store|null>(null);
export function DemoProvider({children}:{children:ReactNode}){const {t}=useLocale();const [state,setState]=useState(makeSeed);const [role,setRole]=useState<Role>('Organizer');const [eventId,setEventId]=useState('deep-minds');const [ready,setReady]=useState(false);const [toast,notify]=useState('');useEffect(()=>{try{const raw=localStorage.getItem(key);if(raw){const saved=JSON.parse(raw);if(Array.isArray(saved.state?.events)&&saved.state.events.length&&Array.isArray(saved.state.assignments)){setState(saved.state);setRole(saved.role??'Organizer');setEventId(saved.eventId??'deep-minds')}}}catch{}setReady(true)},[]);useEffect(()=>{if(ready)try{localStorage.setItem(key,JSON.stringify({state,role,eventId}))}catch{}},[state,role,eventId,ready]);useEffect(()=>{if(toast){const t=setTimeout(()=>notify(''),4500);return()=>clearTimeout(t)}},[toast]);function reset(){setState(makeSeed());setRole('Organizer');setEventId('deep-minds');notify('Demo reset')};return <Context.Provider value={{ready,state,setState,role,setRole,eventId,setEventId,toast,notify,reset}}>{children}{toast&&<div className="toast" role="status">{t(toast)}<button aria-label={t("Dismiss notification")} onClick={()=>notify('')}>×</button></div>}</Context.Provider>}
export function useDemo(){const ctx=useContext(Context);if(!ctx)throw Error('DemoProvider missing');return ctx}
export const uid=()=>crypto.randomUUID();
