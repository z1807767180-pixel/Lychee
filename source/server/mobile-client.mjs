// Older Android shells keep their compatible snapshot and its announcements.
export const androidWebVersion='8.2.8';
export const androidWebAudience='mobile-web-'+androidWebVersion;
export const mobileVary='Cookie, User-Agent, X-Requested-With';
const old='/mobile-android-'+androidWebVersion+'/';
const selection='lychee_mobile_edition';
const valueFor=(headers,key)=>typeof headers.get==='function'?headers.get(key):headers[key];
const appRequest=headers=>valueFor(headers,'x-requested-with')==='dev.lychee.friends';
const userAgent=headers=>valueFor(headers,'user-agent')||'';
function currentApp(headers){
  const match=/(?:^|\s)LycheeFriends\/(\d{1,2})\.(\d{1,2})\.\d{1,2}(?:\s|$)/.exec(userAgent(headers));
  return !!match&&(Number(match[1])>8||Number(match[1])===8&&Number(match[2])>=3);
}
const chosen=headers=>(valueFor(headers,'cookie')||'').split(';').map(part=>part.trim())
  .find(part=>part.startsWith(selection+'='))?.slice(selection.length+1);

export function mobileClientPath(page,url,headers){
  if(!page.startsWith('/mobile/')||page.startsWith('/mobile/lychee-run/'))return page;
  const entry=page==='/mobile/index.html';
  if(!entry&&(page.startsWith('/mobile/assets-'+androidWebVersion+'/')||url.searchParams.get('v')===androidWebVersion))
    return old+page.slice('/mobile/'.length);
  const explicit=entry&&url.searchParams.get(selection);
  const preference=['web','android','android-current'].includes(explicit)?explicit:chosen(headers);
  if(currentApp(headers)||preference==='android-current')return page;
  const native=appRequest(headers)||preference==='android';
  if(native)return old+page.slice('/mobile/'.length);
  if(entry&&preference!=='web'&&/Android/i.test(userAgent(headers)))
    return '/mobile/android-entry.html';
  return page;
}

export function mobileNoticeAudience(url,headers){
  const intended=url.searchParams.get('client');
  const preference=chosen(headers);
  if(intended==='mobile-web'&&!currentApp(headers)&&preference!=='android-current'&&
      (appRequest(headers)||preference==='android'))return androidWebAudience;
  return intended;
}
