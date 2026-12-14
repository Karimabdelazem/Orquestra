'use client';
import {useEffect,useRef} from 'react';
import {Logo} from './ui';
import {useLocale} from '@/lib/locale';

export function BrandLoading({workspace=false}:{workspace?:boolean}) {
  const {t,locale}=useLocale();
  const ref=useRef<HTMLElement>(null);
  useEffect(()=>{
    const element=ref.current;
    if(!element)return;
    let visible=true;
    const sync=()=>{element.dataset.paused=String(document.hidden||!visible)};
    const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()});
    observer?.observe(element);
    document.addEventListener('visibilitychange',sync);
    sync();
    return()=>{observer?.disconnect();document.removeEventListener('visibilitychange',sync)};
  },[]);
  return <section ref={ref} className={`brand-loading orq-loading ${workspace?'workspace-loading':'public-loading'}`} aria-busy="true" role="status">
    <div className="conductor-stage">
      <div className="conductor-caption" aria-hidden="true"><span>ORQ / SYNC</span><span>01 — 04</span></div>
      <div className="conductor-center">
        <svg className="conductor-mark" viewBox="0 0 240 140" aria-hidden="true" fill="none">
          <g stroke="#F6E9DD" strokeOpacity=".18" strokeWidth="1"><path d="M8 28H232M8 56H232M8 84H232M8 112H232"/><path d="M40 12V128M120 12V128M200 12V128" strokeDasharray="2 6"/></g>
          <g className="conductor-voice voice-one"><path d="M16 100L68 32H89L37 100Z" fill="#E07A3F"/></g>
          <g className="conductor-voice voice-two"><path d="M62 119L128 33H150L84 119Z" fill="#F6E9DD"/></g>
          <g className="conductor-voice voice-three"><path d="M116 106L174 30H195L137 106Z" fill="#3B9A91"/></g>
          <g className="conductor-voice voice-four"><path d="M173 109L209 62H230L194 109Z" fill="#D294BD"/></g>
          <g className="conductor-cue"><path d="M18 70H222" stroke="#F6E9DD" strokeWidth="1.4" strokeDasharray="4 5"/><circle cx="120" cy="70" r="4" fill="#E07A3F"/></g>
        </svg>
        <div className="conductor-wordmark"><Logo/></div>
        <p className="conductor-slogan" aria-hidden="true">{locale==='ar'?'كل التفاصيل في تناغم.':'Every moving part. One rhythm.'}</p>
      </div>
      <div className="conductor-footer"><span className="conductor-wait-dot" aria-hidden="true"/><p>{t(workspace?'Loading workspace…':'Loading Orquestra…')}</p><div className="conductor-track" aria-hidden="true"><i/></div></div>
    </div>
    {workspace&&<div className="skeleton-layout" aria-hidden="true"><div className="skeleton sk-heading"/><div className="skeleton sk-subheading"/><div className="sk-grid">{[1,2,3,4].map(i=><div key={i} className="skeleton sk-stat"/>)}</div><div className="sk-grid sk-panels"><div className="skeleton sk-panel"/><div className="skeleton sk-panel"/></div></div>}
  </section>;
}
