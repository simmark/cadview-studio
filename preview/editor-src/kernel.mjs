import {validate,normal} from './model.mjs';
export function createKernel(R,oc){
const release=s=>{try{s?.delete?.()}catch{}};
function planar(s,plane,offset,track){let r=s;if(plane==='XZ')r=track(r.rotate(90,[0,0,0],[1,0,0]));if(plane==='YZ')r=track(r.rotate(120,[0,0,0],[1,1,1]));if(offset)r=track(r.translate(normal[plane].map(v=>v*offset)));return r}
function drawing(p){if(p.kind==='circle')return R.drawCircle(p.radius).translate(...p.center);let points=p.points;if(p.kind==='rect'){const [x,y]=p.center,w=p.width/2,h=p.height/2;points=[[x-w,y-h],[x+w,y-h],[x+w,y+h],[x-w,y+h]]}let pen=R.draw(points[0]);for(const pt of points.slice(1))pen=pen.lineTo(pt);return pen.close()}
const boolean=(a,b,m)=>m==='add'||m==='union'?a.fuse(b):m==='cut'||m==='subtract'?a.cut(b):a.intersect(b);
function checked(s){if(!s||typeof s.mesh!=='function')throw Error('Kein Volumenkörper');const volume=R.measureVolume(s);if(!Number.isFinite(volume)||volume<=1e-10)throw Error('Leeres oder ungültiges Volumen');let brepCheck='unavailable';if(oc?.BRepCheck_Analyzer_2&&s.wrapped){let c;try{c=new oc.BRepCheck_Analyzer_2(s.wrapped,true,false);const ok=c.IsValid_2?.()??c.IsValid?.();if(typeof ok==='boolean')brepCheck=ok?'passed':'failed'}catch{}finally{release(c)}}if(brepCheck==='failed')throw Error('BREP ungültig');return {volume,brepCheck}}
function mesh(s){const m=s.mesh({tolerance:.05,angularTolerance:.3}),positions=Float32Array.from(m.vertices),indices=Uint32Array.from(m.triangles),normals=m.normals?Float32Array.from(m.normals):null;if(!positions.length||!indices.length||positions.length%3||indices.length%3||!positions.every(Number.isFinite)||indices.some(i=>i>=positions.length/3))throw Error('Ungültiges Mesh');return {positions,indices,normals:normals?.length===positions.length&&normals.every(Number.isFinite)?normals:null,faceGroups:m.faceGroups??[],...edgeMesh(s)}}
function edgeMesh(s){try{const e=s.meshEdges({tolerance:.05,angularTolerance:.3});return {edgeLines:Float32Array.from(e.lines),edgeGroups:e.edgeGroups??[]}}catch{return {edgeLines:new Float32Array(),edgeGroups:[]}}}
let previous=[],snapshots=[{bodies:new Map(),sketches:new Map()}],owned=new Set(),revision=0;
const meshCache=new WeakMap(),properties=new WeakMap();
const stats={replayed:0,reused:0,meshed:0,imports:0,ms:0,operationMs:0,meshMs:0,transferred:0};
function describe(face){const c=face.center,n=face.normalAt();try{return {center:c.toTuple(),normal:n.toTuple()}}finally{release(c);release(n)}}
const faceHints=new WeakMap();
function faceEqual(d,ref){return Math.hypot(...d.center.map((v,i)=>v-ref.center[i]))<1e-4&&Math.hypot(...d.normal.map((v,i)=>v-ref.normal[i]))<1e-5}
function matchFace(s,ref){const faces=s.faces;let matches=[];try{const hint=faceHints.get(s)?.get(JSON.stringify(ref));if(hint!==undefined){const fast=faces.find(x=>x.hashCode===hint);if(fast&&fast.geomType==='PLANE'&&faceEqual(describe(fast),ref))return fast.clone()}for(const face of faces){if(face.geomType!=='PLANE')continue;const d=describe(face);if(faceEqual(d,ref))matches.push(face)}if(matches.length!==1)throw Error('Flächenreferenz nicht eindeutig – bitte Fläche neu wählen');return matches[0].clone()}finally{faces.forEach(release)}}
function faceInfo(id,hash){const s=snapshots.at(-1).bodies.get(id);if(!s)throw Error('Körper fehlt');const faces=s.faces;try{const face=faces.find(x=>x.hashCode===hash);if(!face||face.geomType!=='PLANE')throw Error('Nur ebene BREP-Flächen können extrudiert werden');const ref=describe(face);let hints=faceHints.get(s);if(!hints)faceHints.set(s,hints=new Map());hints.set(JSON.stringify(ref),hash);return ref}finally{faces.forEach(release)}}
function edgeDesc(e){const a=e.startPoint,b=e.endPoint,c=e.pointAt(.5);try{return {start:a.toTuple(),end:b.toTuple(),mid:c.toTuple(),kind:e.geomType}}finally{release(a);release(b);release(c)}}
const close=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))<1e-4;
function edgeEqual(d,r){return d.kind===r.kind&&close(d.mid,r.mid)&&((close(d.start,r.start)&&close(d.end,r.end))||(close(d.start,r.end)&&close(d.end,r.start)))}
function edgeInfo(id,hash){const s=snapshots.at(-1).bodies.get(id);if(!s)throw Error('Körper fehlt');const edges=s.edges;try{const edge=edges.find(x=>x.hashCode===hash);if(!edge)throw Error('Kante fehlt');return edgeDesc(edge)}finally{edges.forEach(release)}}
function edgeModify(s,p,op){if(!p.edge)return s[op](p.radius);const edges=s.edges;let found;try{const matches=edges.filter(e=>edgeEqual(edgeDesc(e),p.edge));if(matches.length!==1)throw Error('Kantenreferenz nicht eindeutig – Kante neu wählen');found=matches[0].hashCode}finally{edges.forEach(release)}return s[op](e=>e.hashCode===found?p.radius:0)}

function resultFor(id,s,known){let m=meshCache.get(s);if(!m){m={...mesh(s),revision:++revision};meshCache.set(s,m);stats.meshed++}const props={id,...properties.get(s),revision:m.revision};if(known?.[id]===m.revision)return {...props,unchanged:true};stats.transferred++;return {...props,...m,positions:m.positions.slice(),indices:m.indices.slice(),normals:m.normals?.slice()??null,edgeLines:m.edgeLines.slice()}}
async function build(doc,known={}){validate(doc);const started=performance.now();stats.replayed=0;stats.reused=0;stats.meshed=0;stats.imports=0;stats.transferred=0;stats.operationMs=0;stats.meshMs=0;
function same(a,b){if(a.id!==b.id||a.type!==b.type)return false;if(a.type==='import')return a.p.step===b.p.step;return JSON.stringify(a.p)===JSON.stringify(b.p)}
let common=0;while(common<previous.length&&common<doc.features.length&&same(previous[common],doc.features[common]))common++;
// Retain only the last 16 snapshots and the empty baseline. Older edits replay from zero.
while(common>0&&!snapshots[common])common--;
const anchor=snapshots[common],bodies=new Map(anchor.bodies),sketches=new Map(anchor.sketches),next=snapshots.slice(0,common+1),all=new Set(),track=s=>(all.add(s),s),put=(id,s)=>{track(s);properties.set(s,checked(s));bodies.set(id,s)};stats.reused=common;
try{for(const f of doc.features.slice(common)){stats.replayed++;const p=f.p,t=()=>bodies.get(p.target);try{let s;switch(f.type){
case 'sketch':sketches.set(f.id,p);break;
case 'box':put(f.id,track(R.makeBox(p.at,p.at.map((x,i)=>x+[p.w,p.d,p.h][i]))));break;
case 'cylinder':put(f.id,track(R.makeCylinder(p.r,p.h,p.at,[0,0,1])));break;
case 'sphere':s=track(R.makeSphere(p.r));put(f.id,track(s.translate(p.at)));break;
case 'import':stats.imports++;put(f.id,track(await R.importSTEP(new Blob([p.step]))));break;
case 'extrude':case 'revolve':{const k=sketches.get(p.sketch),d=drawing(k.profile),sk=d.sketchOnPlane('XY');s=track(f.type==='extrude'?sk.extrude(p.distance):sk.revolve([0,1,0],{origin:[p.axisX,0,0],angle:p.angle}));s=track(planar(s,k.plane,k.offset,track));if(p.mode==='new')put(f.id,s);else put(p.target,track(boolean(t(),s,p.mode)));break}
case 'move':put(p.target,track(track(t().clone()).translate(p.delta)));break;
case 'rotate':put(p.target,track(track(t().clone()).rotate(p.angle,p.origin,p.axis)));break;
case 'union':case 'subtract':case 'intersect':put(p.target,track(boolean(t(),bodies.get(p.tool),f.type)));if(!p.keepTool)bodies.delete(p.tool);break;
case 'face-extrude':{const face=track(matchFace(t(),p.face)),v=track(new R.Vector(p.face.normal.map(n=>n*p.distance)));s=track(R.basicFaceExtrusion(face,v));const before=properties.get(t()).volume;const out=track(boolean(t(),s,p.distance>0?'add':'cut'));put(p.target,out);const after=properties.get(out).volume;if(p.distance>0?after<=before+1e-8:after>=before-1e-8)throw Error('Flächenoperation ändert das Volumen nicht');break}
case 'remove':bodies.delete(p.target);break;
case 'fillet':case 'chamfer':put(p.target,track(edgeModify(t(),p,f.type)));break;
case 'hole':s=track(R.makeCylinder(p.radius,p.depth,p.at,normal[p.plane].map(x=>-x)));put(p.target,track(t().cut(s)));break;
}}catch(e){throw Error(f.type+' ['+f.id+']: '+(e.message??e))}
next.push({bodies:new Map(bodies),sketches:new Map(sketches)})}
stats.operationMs=performance.now()-started;const meshStart=performance.now();const result=[...bodies].map(([id,s])=>resultFor(id,s,known));stats.meshMs=performance.now()-meshStart;
for(let i=1;i<next.length-16;i++)next[i]=null;
const live=new Set(next.filter(Boolean).flatMap(x=>[...x.bodies.values()]));
for(const s of new Set([...owned,...all]))if(!live.has(s))release(s);
owned=live;snapshots=next;previous=doc.features;stats.ms=performance.now()-started;
return {bodies,result,dispose(){}}
}catch(e){all.forEach(release);throw e}}
async function exportBody(doc,id,format){if(JSON.stringify(doc.features)!==JSON.stringify(previous))await build(doc);const s=snapshots.at(-1).bodies.get(id);if(!s)throw Error('Körper auswählen');if(format==='step')return await s.blobSTEP();if(format==='stl')return await s.blobSTL();throw Error('Unbekanntes Format')}
return {build,exportBody,faceInfo,edgeInfo,stats:()=>({...stats})}
}
