import test from 'node:test';import assert from 'node:assert/strict';import{readFileSync,existsSync,mkdtempSync,mkdirSync,copyFileSync,readdirSync}from'node:fs';import{tmpdir}from'node:os';import{join}from'node:path';import{spawnSync}from'node:child_process';import vm from'node:vm';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8'),url='https://chameleonjp-lab.github.io/kanijan/',tags='#カニジャン #ゲーム制作';
const data=JSON.parse(html.match(/<script id="localeData" type="application\/json">([\s\S]*?)<\/script>/)[1]);
function weight(s){return[...s.replace(/https?:\/\/[^\s]+/gu,'a'.repeat(23))].reduce((n,c)=>n+(c.codePointAt(0)<=0x10ff?1:2),0)}
test('actual home/result text keeps current values and exact two tags in 15 locales',async()=>{
  const funcs=html.slice(html.indexOf('function shareText(text)'),html.indexOf('/* 16. デバッグ */'))
    .replace(/function drawResultImage\(data\)\{[\s\S]*?\n\}(?=\nfunction prepareResultImage)/, "function drawResultImage(data){return {toBlob(callback){callback({type:'image/png'})}}}");
  for(const [lang,catalog] of Object.entries(data.catalogs)){
    let actual, downloads=0;
    const t=(s,...args)=>(catalog[data.source.indexOf(s)]||s).replace(/\{(\d+)\}/g,(_,i)=>args[i]);
    const game={finalScore:5100,finalHeight:20,finalCombo:20,playerName:'DO NOT SHARE'};
    const elements=Object.fromEntries(['resultImageSave','resultImageMessage','resultTitle','resultText','resultScore','resultHeight','resultCombo'].map(id=>[id,{
      textContent:id==='resultScore'?'5100':id==='resultHeight'||id==='resultCombo'?'20':'test',
      download:'kanijan-result.png',classList:{add(){},remove(){}},removeAttribute(){},click(){downloads++}
    }]));
    const ctx={t,game,GAME_URL:url,window:{openGameShareX:s=>actual=s},document:{},navigator:{},$:(id)=>elements[id],
      gameLocale:{language:()=>lang},state:{current:'RESULT'},STATES:{RESULT:'RESULT'},URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},File:class{}};
    vm.createContext(ctx);vm.runInContext(funcs,ctx);
    ctx.prepareResultImage();await Promise.resolve();
    for(const fn of ['shareHome','shareResult']){
      await ctx[fn]();
      assert.ok(actual.endsWith(tags),lang);assert.deepEqual(actual.match(/#[^\s]+/gu),['#カニジャン','#ゲーム制作']);assert.ok(actual.includes(url));assert.ok(!actual.includes('DO NOT SHARE'));
      if(fn==='shareResult')assert.ok(actual.includes('5100'));assert.ok(weight(actual)<=280,lang);
    }
    assert.equal(downloads,1,lang);
  }
});

test('OG and Twitter use exact 1200x630 fixed image',()=>{for(const attr of ['property="og:image"','name="twitter:image"'])assert.ok(html.includes(`<meta ${attr} content="${url}assets/social-card.png"`));assert.ok(html.includes('name="twitter:card" content="summary_large_image"'));const p=new URL('../assets/social-card.png',import.meta.url);assert.ok(existsSync(p));const b=readFileSync(p);assert.equal(b.subarray(1,4).toString(),'PNG');assert.equal(b.readUInt32BE(16),1200);assert.equal(b.readUInt32BE(20),630);});
test('staging preserves original image bytes, only intended release files',()=>{const root=mkdtempSync(join(tmpdir(),'beku-card-'));for(const d of ['tools','assets'])mkdirSync(join(root,d));for(const f of ['index.html','tools/check-site.py','assets/social-card.png']){const src=new URL('../'+f,import.meta.url);assert.ok(existsSync(src),f);copyFileSync(src,join(root,f));}const p=spawnSync('python3',[join(root,'tools/check-site.py'),'--out',join(root,'_site')],{encoding:'utf8'});assert.equal(p.status,0,p.stderr);assert.deepEqual(readdirSync(join(root,'_site')).sort(),['.nojekyll','assets','index.html']);assert.deepEqual(readFileSync(join(root,'_site/assets/social-card.png')),readFileSync(new URL('../assets/social-card.png',import.meta.url)));});

test('GitHub Pages is the only canonical and runtime share destination',()=>{const home="https://chameleonjp-lab.github.io/kanijan/";const tag=(k,v)=>html.match(new RegExp('<(?:meta|link)[^>]+(?:property|name|rel)="'+k+'"[^>]+(?:content|href)="([^\"]+)"','g'))?.join('');for(const k of ['canonical','og:url']){const found=tag(k);assert.ok(found?.includes(home),k);assert.equal(found.split(home).length,2,k)};for(const k of ['og:image','twitter:image']){const found=tag(k);assert.ok(found?.includes(home+"assets/social-card.png"),k);assert.equal(found.split(home).length,2,k)};assert.match(html,new RegExp('\\bGAME_URL\\s*=\\s*[\'\"]'+home));assert.ok(!html.includes("https://chameleonjp.codeberg.page/kanijan/"));});
