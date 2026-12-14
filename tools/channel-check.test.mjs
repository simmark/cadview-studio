import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import vm from 'node:vm';
const read=p=>readFileSync(p,'utf8');
const root='https://example.test/cadview-studio/';
for(const [dir,channel,dest] of [['','stable',root+'preview/'],['preview/','preview',root]]){
  test(channel+' link and metadata',()=>{
    const html=read(dir+'index.html');
    const base=html.match(/<base href="([^"]+)"/)[1];
    const href=html.match(/id="channelSwitch"[^>]+href="([^"]+)"/)[1];
    assert.equal(new URL(href,new URL(base,root+dir)).href,dest);
    assert.equal(JSON.parse(read(dir+'CHANNEL.json')).channel,channel);
    const manifest=JSON.parse(read(dir+'manifest.webmanifest'));
    assert.equal(new URL(manifest.scope,root+dir).href,root+dir);
    assert.ok(existsSync(dir+'src/engine.js'));
    assert.ok(existsSync(dir+'vendor/occt-import-js/occt-import-js.wasm'));
  });
  test(channel+' worker excludes other channels and has valid precache',()=>{
    const code=read(dir+'sw.js');
    const listeners={};
    const context={URL,self:{registration:{scope:root+dir},addEventListener:(type,fn)=>listeners[type]=fn}};
    vm.runInNewContext(code,context);
    const intercept=(url,mode='navigate')=>{
      let called=false;
      listeners.fetch({request:{url,method:'GET',mode},respondWith:()=>{called=true}});
      return called;
    };
    for(const url of channel==='stable'?[root+'preview/',root+'preview/src/engine.js',root+'v1/',root+'v2/']:[root,root+'src/engine.js',root+'v1/']){
      assert.equal(intercept(url),false,url);
      assert.equal(intercept(url,'cors'),false,url);
    }
    const files=JSON.parse(code.match(/const PRECACHE = (\[.*?\]);/s)[1]);
    for(const file of files)assert.ok(existsSync(resolve(dir,file)),dir+file);
  });
}
test('distinct PWA identities and cache families',()=>{
  assert.notEqual(new URL(JSON.parse(read('manifest.webmanifest')).id,root).href,new URL(JSON.parse(read('preview/manifest.webmanifest')).id,root+'preview/').href);
  assert.match(read('sw.js'),/const CACHE = 'cadview-viewer-/);
  assert.match(read('preview/sw.js'),/const CACHE = 'cadview-preview-/);
  assert.doesNotMatch(read('sw.js'),/startsWith\('cadview-preview-/);
  assert.doesNotMatch(read('preview/sw.js'),/startsWith\('cadview-viewer-/);
});

test('Preview defaults to editor, viewer and file URLs remain reachable',()=>{
  const html=read('preview/index.html');
  const js=html.match(/<script id="preview-entry-route">([\s\S]*?)<\/script>/)[1];
  function route(path){let next=null;vm.runInNewContext(js,{URL,location:{href:root+path,replace:u=>next=u}});return next}
  assert.equal(route('preview/'),root+'preview/editor/');
  assert.equal(route('preview/index.html'),root+'preview/editor/');
  assert.equal(route('preview/?mode=viewer'),null);
  assert.equal(route('preview/?demo=fase'),null);
  assert.equal(route('preview/?file=sample.step'),null);
  for(const path of ['preview/editor/index.html','preview/editor-src/index.html']){
    assert.match(read(path),/href="\.\.\/\?mode=viewer"/);
  }
  const editor=read('preview/editor/index.html');
  assert.match(editor,/assets\/index-[^"]+\.js/);
  const jsAsset=editor.match(/src="(\.\/assets\/[^"]+\.js)"/)[1];
  assert.ok(existsSync(resolve('preview/editor',jsAsset)));
  assert.match(read('preview/editor/sw.js'),/cadview-light-editor-preview-/);
});
