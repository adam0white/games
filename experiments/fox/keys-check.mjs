// Run against the coordinator's local static site. The kit takes a callback,
// not a list of pages. Exercise native button activation and focus in Chromium.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {statSync} from 'node:fs';
import {keyPlay,playFocus,keyShown,tabTo} from '../kit/check/keys.mjs';
const base=process.argv[2];
if(!base || !process.env.PLAYWRIGHT)throw Error('Provide the Fox URL and PLAYWRIGHT path');
const path=resolve(process.env.PLAYWRIGHT);
const req=createRequire(statSync(path).isDirectory()?join(path,'package.json'):path);
const {chromium}=req(/\.m?js$/.test(path)?path:'playwright');
for(const click of [false,true])await keyPlay(chromium,base,async page=>{
  await page.locator('#begin').waitFor({state:'visible'});
  await playFocus(page,'#begin','#stage',{click});
  if(click)return;
  const press=key=>page.keyboard.press(key);
  await tabTo(page,'#skip');
  await press('Enter');
  await keyShown(page,'#stage');
  await press('Space');
  assert.equal(await page.getAttribute('#latch','aria-pressed'),'true');
  await press('ArrowRight');
  await press('Escape');
  await page.locator('#sheet[open]').waitFor({state:'visible'});
  await press('Escape');
  await keyShown(page,'#stage');
  assert.ok(await page.isVisible('#countIn'));
  await press('p');
  await tabTo(page,'#back');
  await press('Enter');
  await keyShown(page,'#stage');
  await press('Space');
  assert.ok(!await page.isVisible('#sheet'));
});
console.log('PASS native keyboard and pointer focus, hold and pause');
