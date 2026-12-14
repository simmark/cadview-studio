import {validate,normal} from './model.mjs';
export function createKernel(R,oc){
const release=s=>{try{s?.delete?.()}catch{}};
function planar(s,plane,offset,track){let r=s;if(plane==='XZ')r=track(r.rotate(90,[0,0,0],[1,0,0]));if(plane==='YZ')r=track(r.rotate(120,[0,0,0],[1,1,1]));if(offset)r=track(r.translate(normal[plane].map(v=>v*offset)));return r}
function drawing(p){if(p.kind==='circle')return R.drawCircle(p.radius).translate(...p.center);let points=p.points;if(p.kind==='rect'){const [x,y]=p.center,w=p.width/2,h=p.height/2;points=[[x-w,y-h],[x+w,y-h],[x+w,y+h],[x-w,y+h]]}let pen=R.draw(points[0]);for(const pt of points.slice(1))pen=pen.lineTo(pt);return pen.close()}
const boolean=(a,b,m)=>m==='add'||m==='union'?a.fuse(b):m==='cut'||m==='subtract'?a.cut(b):a.intersect(b);
function checked(s){if(!s||typeof s.mesh!=='function')throw Error('Kein Volumenkörper');const volume=R.measureVolume(s);if(!Number.isFinite(volume)||volume<=1e-10)throw Error('Leeres oder ungültiges Volumen');let brepCheck='unavailable';if(oc?.BRepCheck_Analyzer_2&&s.wrapped){let c;try{c=new oc.BRepCheck_Analyzer_2(s.wrapped,true,false);const ok=c.IsValid_2?.()??c.IsValid?.();if(typeof ok==='boolean')brepCheck=ok?'passed':'failed'}catch{}finally{release(c)}}if(brepCheck==='failed')throw Error('BREP ungültig');return {volume,brepCheck}}
function mesh(s){const m=s.mesh({tolerance:.03,angularTolerance:.15}),positions=Float32Array.from(m.vertices),indices=Uint32Array.from(m.triangles),normals=m.normals?Float32Array.from(m.normals):null;if(!positions.length||!indices.length||positions.length%3||indices.length%3||!positions.every(Number.isFinite)||indices.some(i=>i>=positions.length/3))throw Error('Ungültiges Mesh');return {positions,indices,normals:normals?.length===positions.length&&normals.every(Number.isFinite)?normals:null}}
async function build(doc){validate(doc);const bodies=new Map(),sketches=new Map(),all=new Set(),track=s=>(all.add(s),s),put=(id,s)=>{track(s);checked(s);bodies.set(id,s)};try{for(const f of doc.features){const p=f.p,t=()=>bodies.get(p.target);try{let s;switch(f.type){
case 'sketch':sketches.set(f.id,p);break;
case 'box':put(f.id,track(R.makeBox(p.at,p.at.map((x,i)=>x+[p.w,p.d,p.h][i]))));break;
case 'cylinder':put(f.id,track(R.makeCylinder(p.r,p.h,p.at,[0,0,1])));break;
case 'sphere':s=track(R.makeSphere(p.r));put(f.id,track(s.translate(p.at)));break;
case 'import':put(f.id,track(await R.importSTEP(new Blob([p.step]))));break;
case 'extrude':case 'revolve':{const k=sketches.get(p.sketch),d=drawing(k.profile),sk=d.sketchOnPlane('XY');s=track(f.type==='extrude'?sk.extrude(p.distance):sk.revolve([0,1,0],{origin:[p.axisX,0,0],angle:p.angle}));s=track(planar(s,k.plane,k.offset,track));if(p.mode==='new')put(f.id,s);else put(p.target,track(boolean(t(),s,p.mode)));break}
case 'move':put(p.target,track(t().translate(p.delta)));break;
case 'rotate':put(p.target,track(t().rotate(p.angle,p.origin,p.axis)));break;
case 'union':case 'subtract':case 'intersect':put(p.target,track(boolean(t(),bodies.get(p.tool),f.type)));if(!p.keepTool)bodies.delete(p.tool);break;
case 'fillet':put(p.target,track(t().fillet(p.radius)));break;
case 'chamfer':put(p.target,track(t().chamfer(p.radius)));break;
case 'hole':s=track(R.makeCylinder(p.radius,p.depth,p.at,normal[p.plane].map(x=>-x)));put(p.target,track(t().cut(s)));break;
}}catch(e){throw Error(f.type+' ['+f.id+']: '+(e.message??e))}}
return {bodies,result:[...bodies].map(([id,s])=>({id,...checked(s),...mesh(s)})),dispose(){all.forEach(release)}}}catch(e){all.forEach(release);throw e}}
async function exportBody(doc,id,format){const r=await build(doc);try{const s=r.bodies.get(id);if(!s)throw Error('Körper auswählen');if(format==='step')return await s.blobSTEP();if(format==='stl')return await s.blobSTL();throw Error('Unbekanntes Format')}finally{r.dispose()}}
return {build,exportBody}
}
