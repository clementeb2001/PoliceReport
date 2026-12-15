const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),vm=require('node:vm'),{webcrypto}=require('node:crypto');
const win={},ctx={window:win,TextEncoder,TextDecoder,Uint8Array,crypto:webcrypto,btoa,atob};vm.runInNewContext(fs.readFileSync('vault.js','utf8'),ctx);
const V=win.PRVault;
test('password encryption, authenticated envelope and backup import',async()=>{
 const salt=webcrypto.getRandomValues(new Uint8Array(16)),password='fictional-test-passphrase';
 const key=await V.derive(password,salt),value={cases:[{id:'fictional',updated:1,state:{people:[],sections:[],studio:{meta:{title:'FIKTIV-TEST-SECRET'}}}}]};
 const one=await V.seal(value,key,salt),two=await V.seal(value,key,salt);
 assert.notEqual(one.iv,two.iv);assert.ok(!JSON.stringify(one).includes('FIKTIV-TEST-SECRET'));
 const opened=await V.open(one,password);assert.equal(opened.value.cases[0].state.studio.meta.title,'FIKTIV-TEST-SECRET');
 await assert.rejects(V.open(one,'incorrect-test-passphrase'));
 const cipher=V.unb64(one.data);cipher[0]^=1;await assert.rejects(V.open({...one,data:V.b64(cipher)},password));
});
test('precache inventory and local-only policy',()=>{
 let ctx={self:{}};vm.runInNewContext(fs.readFileSync('version.js','utf8'),ctx);
 const {v,assets}=ctx.self.PR_RELEASE;
 for(const asset of assets){let path=asset.replace(/^\.\//,'').split('?')[0];if(path)assert.ok(fs.existsSync(path),asset)}
 for(const html of ['index.html','formulare.html']){const text=fs.readFileSync(html,'utf8');assert.match(text,/connect-src 'none'/);assert.match(text,/form-action 'none'/);assert.ok(!/<script[^>]+src="https?:/i.test(text));for(const m of text.matchAll(/(?:src|href)="([^"]+)\?v=(\d+)"/g)){assert.equal(m[2],v,m[1]);assert.ok(assets.includes('./'+m[1]+'?v='+v),m[1])}}
 const sw=fs.readFileSync('sw.js','utf8');assert.match(sw,/request.method !== 'GET'/);assert.match(sw,/url.origin !== scope.origin/);assert.ok(!/\bfetch\(/.test(sw));
});
