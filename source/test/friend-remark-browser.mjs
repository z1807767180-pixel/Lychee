import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp, realpath, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename, dirname, join, resolve} from 'node:path';
import {listen} from '../server/index.mjs';
import {Browser, until} from './browser.mjs';

const [site]=process.argv.slice(2);
if(!site)throw Error('Pass the built mobile www directory.');
const dataDir=await mkdtemp(join(tmpdir(),'lychee-remarks-'));
const browser=new Browser();
let app;

async function api(account,path,body,status=200){
  const res=await fetch(app.url+path,{method:body?'POST':'GET',
    headers:{origin:app.url,cookie:account.cookie||'','content-type':'application/json'},
    body:body&&JSON.stringify(body)});
  const data=await res.json();
  assert.equal(res.status,status,JSON.stringify(data));
  account.cookie=res.headers.getSetCookie()[0]?.split(';')[0]||account.cookie;
  return data;
}
async function session(name,password=randomUUID(),mode='register'){
  const account={name,password};
  await api(account,'/api/v640/account',{mode,name,password});
  const workspace=await api(account,'/api/v640/workspace?client=mobile-web');
  account.id=workspace.account.id;
  for(const notice of workspace.notices.filter(n=>!n.read)){
    await api(account,'/api/v640/workspace',{action:'read',noticeId:notice.id});
  }
  return account;
}
const social=(account,params={},body,status)=>api(account,
  '/api/v8/social?'+new URLSearchParams({accountId:account.id,...params}),body,status);
const act=(account,action,fields,status)=>social(account,{}, {action,...fields},status);
const profile=(account,id,groupId)=>social(account,{view:'friendProfile',id,...(groupId?{groupId}:{})});
const js=str=>JSON.stringify(str);
const wait=(expression,label)=>until(()=>browser.js(expression),label);
async function click(selector,label=''){
  await wait('(()=>{const el=[...document.querySelectorAll('+js(selector)+')].find(e=>e.offsetWidth&&!e.disabled&&(!'+
    js(label)+'||e.getAttribute("aria-label")==='+js(label)+'||e.textContent.trim()==='+js(label)+'));if(!el)return false;el.click();return true})()',label||selector);
}
async function enter(account){
  const [name,value]=account.cookie.split('=');
  assert.ok((await browser.call('Network.setCookie',{name,value,url:app.url+'/',path:'/',secure:true,httpOnly:true})).success);
  await browser.call('Page.navigate',{url:app.url+'/mobile/'});
  await wait('!!document.querySelector(".s8[data-view=home] .s8-card")&&!document.querySelector("#lychee-launch")','进入首页');
}
async function openContacts(){
  await click('.s8-nav button','我');
  await click('.s8-row strong','我的好友');
}
const alias='追云姐', nickname='晚风';
const heading=name=>wait('document.querySelector(".s8[data-view=friendProfile] .s8-identity b")?.textContent==='+js(name),'名片显示 '+name);
try{
  app=await listen({webRoot:resolve(site),dataDir,storage:'sqlite',host:'127.0.0.1'});
  const owner=await session('清霁'),friend=await session(nickname),stranger=await session('果园访客');
  await act(owner,'friendRequest',{accountId:friend.id});
  await act(owner,'friendRemark',{accountId:friend.id,remark:alias},403);
  await act(friend,'friendAccept',{accountId:owner.id});
  await act(owner,'friendRequest',{accountId:stranger.id});
  await act(stranger,'friendAccept',{accountId:owner.id});
  const group=(await act(owner,'groupCreate',{name:'果园小组',friendIds:[friend.id,stranger.id],clientId:randomUUID()})).id;
  await act(stranger,'friendRemark',{accountId:friend.id,remark:alias},403);
  await act(owner,'friendRemark',{accountId:friend.id,remark:'字'.repeat(25)},400);
  await act(owner,'friendRemark',{accountId:friend.id,remark:'两行\n备注'},400);
  await act(friend,'message',{friendId:owner.id,body:'晚安',clientId:randomUUID()});
  await act(friend,'message',{groupId:group,body:'大家好',clientId:randomUUID()});
  await browser.open();await browser.size(320,844,true);
  await enter(owner);await openContacts();await click('.s8-row strong',nickname);await heading(nickname);
  await click('.s8-remark-edit','设置备注');
  await browser.js('document.querySelector(".s8-remark-dialog input").value='+js(' '+alias+' '));
  await click('.s8-remark-dialog button','保存备注');await heading(alias);
  assert.equal(await browser.js('document.querySelector(".s8-original-nickname").textContent'),'昵称：'+nickname);
  assert.ok(await browser.js('(()=>{const a=document.querySelector(".s8-remark-edit").getBoundingClientRect(),b=document.querySelector(".s8-hero").getBoundingClientRect();return a.right<b.right&&a.bottom<b.bottom})()'));
  assert.equal((await profile(owner,friend.id)).person.remark,alias);
  assert.equal((await profile(stranger,friend.id,group)).person.remark,undefined);
  assert.equal((await profile(friend,friend.id)).person.remark,undefined);
  assert.ok(!JSON.stringify(await social(stranger,{view:'group',id:group})).includes(alias));
  assert.ok(!JSON.stringify(await social(friend)).includes(alias));

  const newDevice=await session(owner.name,owner.password,'login');
  assert.notEqual(newDevice.cookie,owner.cookie);
  assert.equal((await social(newDevice)).friends.find(p=>p.id===friend.id).remark,alias);
  await enter(newDevice);
  await click('.s8-row[data-conversation]',alias);
  await wait('document.querySelector(".s8[data-view=dm] .s8-room-name")?.textContent==='+js(alias),'私聊标题显示备注');
  await click('.s8-back');
  await click('.s8-row[data-conversation]','果园小组');
  await wait('document.querySelector(".s8[data-view=group] .s8-composer textarea")','群聊输入框');
  await wait('[...document.querySelectorAll(".s8-sender")].some(e=>e.textContent==='+js(alias)+')','群聊发信人显示备注');
  await browser.js('(()=>{const e=document.querySelector(".s8-composer textarea");e.focus();e.value="@追云";e.setSelectionRange(3,3);e.dispatchEvent(new Event("input",{bubbles:true}));})()');
  await click('.s8-mention-picker button',alias);
  assert.equal(await browser.js('document.querySelector(".s8-composer textarea").value'),'@'+nickname+' ');
  await click('.s8-composer button','发送');
  await wait('[...document.querySelectorAll(".s8-msg.mine p")].some(e=>e.textContent==='+js('@'+nickname)+')','发送公开昵称');
  const otherView=await social(friend,{view:'group',id:group});
  assert.ok(otherView.messages.some(p=>p.body==='@'+nickname&&p.mentionedMe));
  assert.ok(!JSON.stringify(otherView).includes(alias));

  await click('.s8-back');
  await openContacts();await click('.s8-row strong',alias);await heading(alias);
  await click('.s8-remark-edit','修改备注');
  await browser.js('document.querySelector(".s8-remark-dialog input").value="风姐"');
  await click('.s8-remark-dialog button','保存备注');await heading('风姐');
  assert.equal((await profile(owner,friend.id)).person.remark,'风姐');
  await click('.s8-remark-edit','修改备注');
  await click('.s8-remark-dialog button','清空备注');await heading(nickname);
  assert.equal(await browser.js('!!document.querySelector(".s8-original-nickname")'),false);
  assert.equal((await profile(owner,friend.id)).person.remark,undefined);
  assert.equal((await social(owner)).friends.find(p=>p.id===friend.id).remark,null);
  console.log('好友备注 320×844 设置、编辑、清空、独立会话同步、群聊 @ 和账号隔离通过');
}finally{
  try{await browser.close();}
  finally{
    try{await app?.close();}
    finally{
      const path=await realpath(dataDir);
      assert.equal(dirname(path),await realpath(tmpdir()));
      assert.match(basename(path),/^lychee-remarks-[A-Za-z0-9]{6}$/);
      await rm(path,{recursive:true,force:true,maxRetries:6,retryDelay:150});
    }
  }
}
