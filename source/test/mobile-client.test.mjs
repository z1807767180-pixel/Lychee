import assert from 'node:assert/strict';
import test from 'node:test';
import {androidWebAudience,mobileClientPath,mobileNoticeAudience} from '../server/mobile-client.mjs';

const entry='/mobile/index.html';
const previous='/mobile-android-8.2.8/';
const android='Mozilla/5.0 (Linux; Android 12; Device Build/S; wv) Chrome/120.0 Mobile Safari/537.36';
const request={
  'user-agent':android,
  'x-requested-with':'dev.lychee.friends',
  cookie:'lychee_mobile_edition=android',
};
const get=(path,headers={},query='')=>mobileClientPath(path,new URL(path+query,'https://lychee.invalid'),headers);
const notices=(headers,client='mobile-web')=>mobileNoticeAudience(
  new URL('/api/v640/workspace?client='+client,'https://lychee.invalid'),new Headers(headers));

test('the upgraded Android app receives the current client even with its old WebView cookie',()=>{
  const headers={...request,'user-agent':android+' LycheeFriends/8.3.0'};
  assert.equal(get(entry,headers),entry);
  assert.equal(get('/mobile/version.txt',headers),'/mobile/version.txt');
  const painter='/mobile/assets-8.3.0/client/painter.js';
  assert.equal(get(painter,headers),painter);
  assert.equal(notices(headers),'mobile-web');
  assert.equal(get('/mobile/chat.js',headers,'?v=8.2.8'),previous+'chat.js');
  const later={...headers,'user-agent':android+' LycheeFriends/8.10.0'};
  assert.equal(get(entry,later),entry);
});

test('the prior Android app and its versioned resources stay on the compatible client',()=>{
  assert.equal(get(entry,request),previous+'index.html');
  assert.equal(get('/mobile/version.txt',request),previous+'version.txt');
  assert.equal(notices(request),androidWebAudience);
  const old={...request,'user-agent':android+' LycheeFriends/8.2.8'};
  assert.equal(get(entry,old),previous+'index.html');
  assert.equal(get('/mobile/assets-8.2.8/client/garden.js'),previous+'assets-8.2.8/client/garden.js');
  assert.equal(get('/mobile/lychee-run/index.html',old),'/mobile/lychee-run/index.html');
});

test('the bootstrap distinguishes public Android browsers from native callbacks',()=>{
  const mobile={'user-agent':android};
  assert.equal(get(entry,mobile),'/mobile/android-entry.html');
  assert.equal(get(entry,{...mobile,cookie:'lychee_mobile_edition=web'}),entry);
  assert.equal(get(entry,mobile,'?lychee_mobile_edition=web'),entry);
  assert.equal(get(entry,mobile,'?lychee_mobile_edition=android-current'),entry);
  assert.equal(get(entry,mobile,'?lychee_mobile_edition=android'),previous+'index.html');
  const current={...mobile,cookie:'lychee_mobile_edition=android-current'};
  assert.equal(get(entry,current),entry);
  assert.equal(notices(current),'mobile-web');
  assert.equal(notices(current,'windows-8.3.0'),'windows-8.3.0');
  assert.equal(get(entry),entry);
});
