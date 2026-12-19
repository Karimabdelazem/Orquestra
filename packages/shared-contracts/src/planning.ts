// Shared allowlists; stable planning URLs are separate from operations writes.
const id="[a-zA-Z0-9-]{1,120}";
const event="events/"+id;
const agenda="schedules/events/"+id;
const session="schedules/sessions/"+id;
const publicReads=new RegExp("^(events|events/slug/"+id+"|"+event+"|"+agenda+"(?:/now|/stream)?|"+session+")$");
const scoped:Record<string,RegExp>={
 GET:new RegExp("^(events/mine|events/slug/"+id+"|"+event+"|"+agenda+"(?:/now|/stream)?|"+session+")$"),
 POST:new RegExp("^(events|"+event+"/(?:publish|cancel|complete)|"+agenda+"/sessions|"+session+"/(?:delay|cancel))$"),
 PATCH:new RegExp("^("+event+"|"+session+")$"),
 DELETE:new RegExp("^("+event+"|"+session+")$"),
};
export function publicPlanningPath(path:string,method:string){return method==="GET"&&publicReads.test(path)&&path!=="events/mine";}
export function scopedPlanningPath(path:string,method:string){return !!scoped[method]?.test(path);}
