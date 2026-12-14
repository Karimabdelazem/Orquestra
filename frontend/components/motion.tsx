'use client';
import {motion,useReducedMotion,useMotionValue,useSpring,useTransform} from 'framer-motion';
import {usePathname} from 'next/navigation';
import type {ReactNode,PointerEvent} from 'react';

const ease=[.22,1,.36,1] as const;
export function Reveal({children,className,delay=0}:{children:ReactNode;className?:string;delay?:number}) {
  const reduced=useReducedMotion();
  return <motion.article className={className} initial={reduced?false:{opacity:.72,y:22}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:.15}} transition={{duration:reduced?0:.55,delay:reduced?0:Math.min(delay,.18),ease}}>{children}</motion.article>;
}

// Visual response only; no state updates on pointer movement and no global listeners.
export function HeroMotion({children}:{children:ReactNode}) {
  const reduced=useReducedMotion();
  const x=useMotionValue(0),y=useMotionValue(0);
  const springX=useSpring(x,{stiffness:145,damping:24,mass:.8});
  const springY=useSpring(y,{stiffness:145,damping:24,mass:.8});
  const rotateY=useTransform(springX,[-1,1],[-3,3]);
  const rotateX=useTransform(springY,[-1,1],[3,-3]);
  const reset=()=>{x.set(0);y.set(0)};
  function move(event:PointerEvent<HTMLDivElement>){
    if(reduced||event.pointerType!=='mouse')return;
    const rect=event.currentTarget.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    x.set(Math.max(-1,Math.min(1,2*(event.clientX-rect.left)/rect.width-1)));
    y.set(Math.max(-1,Math.min(1,2*(event.clientY-rect.top)/rect.height-1)));
  }
  return <div className="hero-motion-shell" onPointerMove={move} onPointerLeave={reset} onPointerCancel={reset}><motion.div className="hero-art" style={reduced?undefined:{rotateX,rotateY,transformPerspective:1100}}>{children}</motion.div></div>;
}

// Preserve the existing route boundary; animations do not hold up navigation.
export function RouteContent({children}:{children:ReactNode}) {
  const path=usePathname();
  return <div className="route-content" key={path}>{children}</div>;
}
