export const FORMAT='org.simonlation.cad.light', PLANES=['XY','XZ','YZ'], normal={XY:[0,0,1],XZ:[0,-1,0],YZ:[1,0,0]};
export const empty=()=>({format:FORMAT,version:1,unit:'mm',features:[]});
const num=(v,min=-1e6,max=1e6)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw Error('Ungültiger Zahlenwert');return v};
const pos=v=>num(v,1e-5),vec=(a,n=3)=>{if(!Array.isArray(a)||a.length!==n)throw Error('Ungültiger Vektor');a.forEach(v=>num(v));return a};
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const on=(a,b,c)=>Math.abs(cross(a,b,c))<1e-8&&c[0]>=Math.min(a[0],b[0])-1e-8&&c[0]<=Math.max(a[0],b[0])+1e-8&&c[1]>=Math.min(a[1],b[1])-1e-8&&c[1]<=Math.max(a[1],b[1])+1e-8;
export function polygon(p){if(!Array.isArray(p)||p.length<3||p.length>512)throw Error('3–512 Punkte erforderlich');p.forEach(a=>vec(a,2));let area=0;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];if(Math.hypot(a[0]-b[0],a[1]-b[1])<1e-5)throw Error('Doppelter Punkt');area+=a[0]*b[1]-a[1]*b[0];for(let j=i+1;j<p.length;j++){if(j===i+1||i===0&&j===p.length-1)continue;const c=p[j],d=p[(j+1)%p.length];if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b))throw Error('Selbstüberschneidung')}}if(Math.abs(area)<1e-8)throw Error('Kontur ohne Fläche');}
export function profile(p){if(p.kind==='polygon')polygon(p.points);else if(p.kind==='circle'){vec(p.center,2);pos(p.radius)}else if(p.kind==='rect'){vec(p.center,2);pos(p.width);pos(p.height)}else throw Error('Unbekannte Kontur');}
export function validate(doc){if(doc?.format!==FORMAT||doc.version!==1||doc.unit!=='mm'||!Array.isArray(doc.features)||doc.features.length>250)throw Error('Ungültiges Projekt');const ids=new Set(),sketches=new Set(),bodies=new Set();for(const f of doc.features){const p=f.p;if(!p||typeof f.id!=='string'||!/^[-a-zA-Z0-9_]{1,80}$/.test(f.id)||ids.has(f.id))throw Error('Ungültige Feature-ID');ids.add(f.id);const body=k=>{if(!bodies.has(p[k]))throw Error('Körperreferenz fehlt: '+k)};const plane=()=>{if(!PLANES.includes(p.plane))throw Error('Ungültige Ebene')};switch(f.type){
case 'sketch':plane();num(p.offset);profile(p.profile);sketches.add(f.id);break;
case 'box':pos(p.w);pos(p.d);pos(p.h);vec(p.at);bodies.add(f.id);break;
case 'cylinder':pos(p.r);pos(p.h);vec(p.at);bodies.add(f.id);break;
case 'sphere':pos(p.r);vec(p.at);bodies.add(f.id);break;
case 'import':if(typeof p.step!=='string'||p.step.length>12e6||!p.step.includes('ISO-10303-21'))throw Error('Ungültiges STEP');bodies.add(f.id);break;
case 'extrude':case 'revolve':if(!sketches.has(p.sketch))throw Error('Skizze fehlt');if(f.type==='extrude'){num(p.distance);if(Math.abs(p.distance)<1e-5)throw Error('Extrusion ist null')}else{num(p.angle,1e-5,360);num(p.axisX)}if(p.mode==='new')bodies.add(f.id);else{if(!['add','cut','intersect'].includes(p.mode))throw Error('Ungültiger Modus');body('target')}break;
case 'face-extrude':body('target');vec(p.face?.center);vec(p.face?.normal);num(p.distance);if(Math.abs(p.distance)<1e-5||Math.abs(Math.hypot(...p.face.normal)-1)>1e-4)throw Error('Ungültige Fläche oder Distanz');break;
case 'remove':body('target');bodies.delete(p.target);break;
case 'move':body('target');vec(p.delta);break;
case 'rotate':body('target');vec(p.axis);if(Math.hypot(...p.axis)<1e-5)throw Error('Nullachse');vec(p.origin);num(p.angle,-360,360);break;
case 'union':case 'subtract':case 'intersect':body('target');body('tool');if(p.target===p.tool||typeof p.keepTool!=='boolean')throw Error('Zwei unterschiedliche Körper wählen');if(!p.keepTool)bodies.delete(p.tool);break;
case 'fillet':case 'chamfer':body('target');pos(p.radius);if(p.edge){vec(p.edge.start);vec(p.edge.end);vec(p.edge.mid);if(typeof p.edge.kind!=='string')throw Error('Kantenreferenz fehlt')}break;
case 'hole':body('target');plane();vec(p.at);pos(p.radius);pos(p.depth);break;
default:throw Error('Unbekannte Operation: '+f.type);
}}return doc}
export function append(doc,type,p){const d=structuredClone(doc);d.features.push({id:crypto.randomUUID(),type,p:structuredClone(p)});return validate(d)}
export class History{constructor(){this.current=empty();this.past=[];this.future=[]}commit(d){validate(d);this.past.push(this.current);if(this.past.length>100)this.past.shift();this.current=structuredClone(d);this.future=[]}undo(){if(this.past.length){this.future.push(this.current);this.current=this.past.pop()}}redo(){if(this.future.length){this.past.push(this.current);this.current=this.future.pop()}}}
