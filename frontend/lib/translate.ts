import {arabic} from './translations.ts';
export type Locale='en'|'ar';
export function translate(locale:Locale,text:string):string {
  if(locale==='en')return text;
  if(Object.hasOwn(arabic,text))return arabic[text];
  let m:RegExpMatchArray|null;
  if((m=text.match(/^Good to see you, (.+)\.$/)))return `أهلًا بك، ${m[1]}.`;
  if((m=text.match(/^Your (\w+) workspace$/)))return `مساحة عمل ${translate(locale,m[1][0].toUpperCase()+m[1].slice(1))}`;
  if((m=text.match(/^(\d+) places available$/)))return `${m[1]} مكان متاح`;
  if((m=text.match(/^(\d+) currently inside$/)))return `${m[1]} بالداخل حاليًا`;
  if((m=text.match(/^(.+) · (\d+) \/ (\d+) reservations$/)))return `${m[1]} · ${m[2]} / ${m[3]} حجز`;
  if((m=text.match(/^Your pass for (.+) is ready\.$/)))return `بطاقتك لفعالية ${m[1]} جاهزة.`;
  if((m=text.match(/^(.+) · (entry|exit|zone-enter|zone-exit) accepted$/)))return `${m[1]} · تم قبول ${translate(locale,m[2])}`;
  if((m=text.match(/^(.+): (entry|exit|zone-enter|zone-exit)$/)))return `${m[1]}: ${translate(locale,m[2])}`;
  if((m=text.match(/^(.+) overview$/)))return `نظرة عامة على ${translate(locale,m[1])}`;
  return text;
}
