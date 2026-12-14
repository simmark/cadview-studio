import {defineConfig} from 'vite';
import {existsSync,readdirSync} from 'node:fs';
import path from 'node:path';
const root=path.resolve('node_modules/replicad-opencascadejs');
function files(d){return existsSync(d)?readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(d,e.name)):[path.join(d,e.name)]):[]}
const pairs=files(root).filter(p=>p.endsWith('.wasm')).map(w=>({w,j:w.replace(/\.wasm$/,'.js')})).filter(p=>existsSync(p.j));
const pair=pairs.find(p=>p.w.includes('with_exceptions'))??pairs.find(p=>p.w.includes('replicad_single'))??pairs[0];
if(!pair)throw Error('Missing OCCT wasm/js pair');
export default defineConfig({base:'./',resolve:{alias:[{find:/^@cad-occt$/,replacement:pair.j},{find:/^@cad-wasm(?=\?|$)/,replacement:pair.w}]},worker:{format:'es'},build:{target:'es2022',assetsInlineLimit:0}});
