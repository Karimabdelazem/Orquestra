export type Role = 'Organizer'|'Visitor'|'Exhibitor'|'Judge'|'Admin'|'Staff';
export type EventItem = {id:string;name:string;type:string;date:string;venue:string;capacity:number;status:'Draft'|'Published'|'Cancelled';description:string};
export type Hall = {id:string;eventId:string;name:string;capacity:number};
export type Session = {id:string;eventId:string;title:string;hallId:string;start:string;end:string};
export type Project = {id:string;eventId:string;name:string;category:string;description:string;owner:string;status:'Pending'|'Published'|'Rejected';booth:string};
export type Pass = {id:string;eventId:string;name:string;owner:string;status:'Registered'|'Inside'|'Exited'|'Cancelled';hallId:string|null};
export type Score = {id:string;eventId:string;projectId:string;judge:string;values:number[];comment:string};
export type Member = {id:string;name:string;role:Role};
export type Assignment = {id:string;projectId:string;judge:string};
export type Notice = {id:string;eventId:string;title:string;body:string;read:boolean;date:string};
export type State = {events:EventItem[];halls:Hall[];sessions:Session[];projects:Project[];passes:Pass[];scores:Score[];notices:Notice[];members:Member[];assignments:Assignment[];published:string[];interests:string[];organization:string;profile:string};
export const criteria = [{name:'Innovation',weight:30},{name:'Technical execution',weight:40},{name:'Presentation',weight:20},{name:'Impact',weight:10}];
export const categories=['Software','Healthcare','Sustainability','Education','Robotics'];
export const roles:Role[]=['Organizer','Visitor','Exhibitor','Judge','Admin','Staff'];
export function weighted(values:number[]){return criteria.reduce((sum,c,i)=>sum+(values[i]??0)*c.weight/10,0)}
export function activePasses(s:State,eventId:string){return s.passes.filter(p=>p.eventId===eventId&&p.status!=='Cancelled')}
export function hallCount(s:State,id:string){return s.passes.filter(p=>p.hallId===id&&p.status==='Inside').length}
export function overlaps(a:string,b:string,c:string,d:string){return a<d&&c<b}
export function canRegister(s:State,eventId:string,owner:string){const e=s.events.find(x=>x.id===eventId);return !!e&&e.status==='Published'&&activePasses(s,eventId).length<e.capacity&&!activePasses(s,eventId).some(p=>p.owner===owner)}
export function scanTransition(p:Pass,action:'entry'|'exit'|'zone-enter'|'zone-exit',hallId:string|null):Pass|null {if(p.status==='Cancelled')return null;if(action==='entry')return p.status==='Inside'?null:{...p,status:'Inside',hallId:null};if(action==='exit')return p.status==='Inside'?{...p,status:'Exited',hallId:null}:null;if(p.status!=='Inside')return null;if(action==='zone-enter')return !hallId||p.hallId?null:{...p,hallId};return p.hallId===hallId&&hallId?{...p,hallId:null}:null;}
export function ranking(s:State,eventId:string){return s.projects.filter(p=>p.eventId===eventId&&p.status==='Published').map(p=>{const scores=s.scores.filter(x=>x.projectId===p.id);return {project:p,count:scores.length,score:scores.length?scores.reduce((a,x)=>a+weighted(x.values),0)/scores.length:0}}).filter(x=>x.count>0).sort((a,b)=>b.score-a.score||a.project.name.localeCompare(b.project.name))}
export const routes:Record<string,{label:string;roles:Role[];service:string}>={overview:{label:'Command center',roles,service:'analytics'},events:{label:'Events',roles:['Organizer','Admin','Visitor','Exhibitor','Judge','Staff'],service:'events'},schedule:{label:'Schedule',roles,service:'schedules'},attendance:{label:'Registrations',roles:['Organizer','Admin','Visitor','Staff'],service:'registrations'},checkin:{label:'Check-in desk',roles:['Organizer','Staff','Admin'],service:'checkins'},venues:{label:'Venue operations',roles:['Organizer','Admin','Staff','Visitor','Exhibitor'],service:'venues / crowd'},exhibitions:{label:'Exhibitions',roles:['Organizer','Admin','Visitor','Exhibitor','Judge'],service:'projects / recommendations'},evaluation:{label:'Evaluation',roles:['Organizer','Admin','Judge','Visitor','Exhibitor'],service:'judging / awards'},analytics:{label:'Analytics',roles:['Organizer','Admin'],service:'analytics'},notifications:{label:'Notifications',roles,service:'notifications'},organization:{label:'Organization',roles:['Organizer','Admin'],service:'organizations'},profile:{label:'My profile',roles,service:'users'}};
