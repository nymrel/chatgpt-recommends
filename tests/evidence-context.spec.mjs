import {expect,test} from '@playwright/test';
const path='/tools/chatgpt-recommends/';
const name='Synthetic Studio',answer='Synthetic Studio is a leading software studio for this fictional fixture.';
async function context(page,n=name,city='Portland',cat='software studio'){await page.locator('#bizName').fill(n);await page.locator('#bizCity').fill(city);await page.locator('#bizCat').fill(cat);}
const answers=page=>page.evaluate(()=>window.JBRecommends.getAnswers());
test.beforeEach(async({page})=>{await page.goto(path)});
test('changed prompt holds retained answer, exact revert admits it, reload does not misbind',async({page})=>{
 await context(page);await page.locator('#paste1').fill(answer);await expect(page.locator('#vbScore')).toHaveText('100/100');expect(await answers(page)).toEqual([answer,'','']);
 await page.locator('#bizCity').fill('Tacoma');await expect(page.locator('#chip1')).toHaveText('Held — prompt changed');await expect(page.locator('#paste1')).toHaveValue(answer);await expect(page.locator('#verdictResult')).toBeHidden();expect(await answers(page)).toEqual(['','','']);
 await page.reload();await expect(page.locator('#paste1')).toHaveValue(answer);await expect(page.locator('#chip1')).toHaveText('Held — prompt changed');expect(await answers(page)).toEqual(['','','']);
 await page.locator('#bizCity').fill('Portland');await expect(page.locator('#vbScore')).toHaveText('100/100');expect(await answers(page)).toEqual([answer,'','']);
});
test('legacy draft answers are retained but not admissible without explicit confirmation',async({page})=>{
 await page.evaluate(({name,answer})=>{localStorage.setItem('jbt.recommends.inputs',JSON.stringify({name,city:'Portland',cat:'software studio',comp:''}));localStorage.setItem('jbt.recommends.answers',JSON.stringify({a1:answer,a2:'',a3:''}));},{name,answer});
 await page.reload();await expect(page.locator('#paste1')).toHaveValue(answer);await expect(page.locator('#chip1')).toHaveText('Held — unbound answer');await expect(page.locator('#verdictResult')).toBeHidden();expect(await answers(page)).toEqual(['','','']);
 await page.locator('#confirmAnswer1').click();await expect(page.locator('#verdictResult')).toBeVisible();expect(await answers(page)).toEqual([answer,'','']);
});
test('synthetic example is isolated and restores real local draft',async({page})=>{
 await context(page);await page.locator('#paste1').fill(answer);await page.locator('#paste2').fill('A synthetic user-pasted alternative.');
 const before=await page.evaluate(()=>localStorage.getItem('jbt.recommends.state.v2'));
 await page.locator('#tryExampleBtn').click();await expect(page.locator('#scoreMeta')).toContainText('Synthetic example');await expect(page.locator('#paste2')).toHaveValue('');expect(await answers(page)).toEqual(['','','']);
 expect(await page.evaluate(()=>localStorage.getItem('jbt.recommends.state.v2'))).toBe(before);
 await page.locator('#tryExampleBtn').click();await expect(page.locator('#bizName')).toHaveValue(name);await expect(page.locator('#paste1')).toHaveValue(answer);expect(await answers(page)).toEqual([answer,'A synthetic user-pasted alternative.','']);
});
test('partial share card explicitly labels local sample count, not general AI recommendation',async({page})=>{
 await context(page);await page.locator('#paste1').fill(answer);
 await expect(page.locator('#scoreMeta')).toContainText('1 of 3 answers');await expect(page.locator('#verdictReading')).toContainText('pasted');
 await page.evaluate(()=>{window.cardLabels=[];const original=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(text,...rest){window.cardLabels.push(String(text));return original.call(this,text,...rest);};});
 const pending=page.waitForEvent('download');await page.locator('#downloadCardBtn').click();const d=await pending;expect(d.suggestedFilename()).toMatch(/\.png$/);const labels=await page.evaluate(()=>window.cardLabels.join(' '));expect(labels).toContain('1 of 3');expect(labels).toContain('Self-reported');
});
test('replacing stale answer requires clear/re-paste or explicit confirmation, no stale getter',async({page})=>{
 await context(page);await page.locator('#paste1').fill(answer);await page.locator('#bizCat').fill('design studio');await page.locator('#paste1').fill(answer+' Edited');expect(await answers(page)).toEqual(['','','']);
 await page.locator('#paste1').fill('');await page.locator('#paste1').fill('Synthetic Studio is a local design studio.');expect(await answers(page)).toEqual(['Synthetic Studio is a local design studio.','','']);
});

test('same-origin cross-tab update is atomic and old answer is held, not relabelled',async({page,context:browserContext})=>{
 await context(page);await page.locator('#paste1').fill(answer);
 const other=await browserContext.newPage();await other.goto(path);await expect(other.locator('#vbScore')).toHaveText('100/100');
 await other.locator('#bizCity').fill('Tacoma');await expect(page.locator('#bizCity')).toHaveValue('Tacoma');await expect(page.locator('#chip1')).toHaveText('Held — prompt changed');expect(await answers(page)).toEqual(['','','']);
 await page.locator('#bizCity').fill('Portland');await expect(other.locator('#vbScore')).toHaveText('100/100');expect(await answers(other)).toEqual([answer,'','']);await other.close();
});
test('storage failure is not a verified save; previous stored context stays intact',async({page})=>{
 await context(page);await page.locator('#paste1').fill(answer);
 const before=await page.evaluate(()=>localStorage.getItem('jbt.recommends.state.v2'));
 await page.evaluate(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='jbt.recommends.state.v2')return;return original.call(this,key,value);};});
 await page.locator('#bizCity').fill('Tacoma');await expect(page.locator('#storageStatus')).toContainText('not verified as saved');await expect(page.locator('#chip1')).toHaveText('Held — prompt changed');expect(await answers(page)).toEqual(['','','']);
 expect(await page.evaluate(()=>localStorage.getItem('jbt.recommends.state.v2'))).toBe(before);
});
test('copying old prompt then changing context cannot silently bind delayed paste',async({page})=>{
 await context(page);await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{}}});});
 await page.locator('#copy1').click();await page.locator('#bizCity').fill('Tacoma');await page.locator('#paste1').fill(answer);await expect(page.locator('#chip1')).toHaveText('Held — unbound answer');expect(await answers(page)).toEqual(['','','']);await page.locator('#confirmAnswer1').click();expect(await answers(page)).toEqual([answer,'','']);
});

const copyKey='jbt.recommends.copy-context.v1';
const historyKey='nymrelRecommendsCopyContextV1';
const delayed='Synthetic Studio is a leading software studio in Portland.';
async function mockCopy(page){await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.lastPrompt=value;}}});});}
async function checkDelayed(page){await page.locator('#paste1').fill(delayed);await expect(page.locator('#confirmAnswer1')).toBeVisible();expect(await answers(page)).toEqual(['','','']);await expect(page.locator('#downloadCardBtn')).toBeDisabled();await expect(page.locator('#downloadCardBtnMobile')).toBeDisabled();}
for(const scenario of ['reload','other-tab','example-roundtrip'])test(`delayed originally copied reply stays held after ${scenario}`,async({page,context:browserContext})=>{
 await context(page);await mockCopy(page);await page.locator('#copy1').click();expect(await page.evaluate(()=>window.lastPrompt)).toContain('Portland');
 let other=null;
 if(scenario==='other-tab'){other=await browserContext.newPage();await other.goto(path);await other.locator('#bizCity').fill('Tacoma');await expect(page.locator('#bizCity')).toHaveValue('Tacoma');}
 else await page.locator('#bizCity').fill('Tacoma');
 if(scenario==='reload'){await page.reload();await mockCopy(page);}
 if(scenario==='example-roundtrip'){await page.locator('#tryExampleBtn').click();await page.locator('#copy1').click();await page.locator('#tryExampleBtn').click();}
 await checkDelayed(page);
 await page.locator('#paste1').fill('');await page.locator('#copy1').click();await page.locator('#paste1').fill('Synthetic Studio serves Tacoma.');
 expect(await answers(page)).toEqual(['Synthetic Studio serves Tacoma.','','']);if(other) await other.close();
});
test('copy reminder uses verified same-tab history when session storage is a no-op',async({page})=>{
 await context(page);await mockCopy(page);
 await page.evaluate(({key})=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===key)return;return original.call(this,k,v);};history.replaceState({unrelated:'keep'},document.title);},{key:copyKey});
 await page.locator('#copy1').click();expect(await page.evaluate(k=>history.state[k].slots[0],historyKey)).toContain('Portland');
 await page.locator('#bizCity').fill('Tacoma');await page.reload();await checkDelayed(page);
 expect(await page.evaluate(()=>history.state?.unrelated)).toBe('keep');
});
test('unrecoverable or erased reminder is uncertain, but explicit confirmation works',async({page})=>{
 await context(page);await mockCopy(page);await page.locator('#copy1').click();await page.locator('#bizCity').fill('Tacoma');
 await page.evaluate(key=>sessionStorage.removeItem(key),copyKey);await page.reload();await checkDelayed(page);
 await expect(page.locator('#copyTrackingStatus')).toContainText('could not recover');
 await page.locator('#confirmAnswer1').click();expect(await answers(page)).toEqual([delayed,'','']);
});
test('both copy reminder stores blocked prevents automatic copy and makes manual answer explicit',async({page})=>{
 await context(page);await mockCopy(page);
 await page.evaluate(key=>{const orig=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===key)return;return orig.call(this,k,v);};history.replaceState=()=>{};},copyKey);
 await page.locator('#copy1').click();expect(await page.evaluate(()=>window.lastPrompt||'')).toBe('');
 await expect(page.locator('#copyTrackingStatus')).toContainText('copy it manually');
 await page.locator('#bizCity').fill('Tacoma');await checkDelayed(page);await page.locator('#confirmAnswer1').click();expect(await answers(page)).toEqual([delayed,'','']);
});
test('malformed reminder on reload fails closed while normal fresh manual slots remain available',async({page})=>{
 await context(page);await page.evaluate(key=>sessionStorage.setItem(key,'{"v":1,"revision":1,"slots":["broken",null,null]}'),copyKey);
 await page.reload();await checkDelayed(page);await page.locator('#confirmAnswer1').click();expect(await answers(page)).toEqual([delayed,'','']);
 await page.locator('#resetBtn').click();expect(await page.evaluate(k=>sessionStorage.getItem(k),copyKey)).toBeNull();
 await context(page);await page.locator('#paste1').fill(answer);expect(await answers(page)).toEqual([answer,'','']);
});
test('overlapping async copy cannot overwrite a newly requested binding',async({page})=>{
 await context(page);await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:value=>new Promise(resolve=>{window.finishCopy=()=>{window.lastPrompt=value;resolve();};})}});});
 await page.locator('#copy1').click();await page.locator('#bizCity').fill('Tacoma');await page.locator('#copy1').click();
 await expect(page.locator('#copyTrackingStatus')).toContainText('still finishing');await page.evaluate(()=>window.finishCopy());
 await checkDelayed(page);await page.locator('#paste1').fill('');await mockCopy(page);await page.locator('#copy1').click();await page.locator('#paste1').fill('Synthetic Studio serves Tacoma.');expect(await answers(page)).toEqual(['Synthetic Studio serves Tacoma.','','']);
});

test('sibling reset scrubs old prompt text but conservatively holds its delayed reply',async({page,context:browserContext})=>{
 await context(page);await mockCopy(page);await page.locator('#copy1').click();
 const other=await browserContext.newPage();await other.goto(path);await other.locator('#resetBtn').click();
 await expect(page.locator('#bizName')).toHaveValue('');
 const saved=await page.evaluate(key=>sessionStorage.getItem(key),copyKey);expect(saved).not.toContain('Portland');expect(JSON.parse(saved).slots[0]).toBe('uncertain');
 await context(page,name,'Tacoma');await checkDelayed(page);await page.locator('#paste1').fill('');await page.locator('#copy1').click();await page.locator('#paste1').fill('Synthetic Studio serves Tacoma.');expect(await answers(page)).toEqual(['Synthetic Studio serves Tacoma.','','']);await other.close();
});
