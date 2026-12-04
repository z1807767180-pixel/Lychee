// The official A8.2.8 shell and browsers share /mobile/. Keep their assets
// and announcement audience separate until the native release is approved.
export const androidWebVersion='8.2.8';
export const androidWebAudience='mobile-web-'+androidWebVersion;
export const mobileVary='Cookie, User-Agent, X-Requested-With';
const old='/mobile-android-'+androidWebVersion+'/';
const selection='lychee_mobile_edition';
const valueFor=(headers,key)=>typeof headers.get==='function'?headers.get(key):headers[key];
const appRequest=headers=>valueFor(headers,'x-requested-with')==='dev.lychee.friends';
const chosen=headers=>(valueFor(headers,'cookie')||'').split(';').map(part=>part.trim())
  .find(part=>part.startsWith(selection+'='))?.slice(selection.length+1);

export function mobileClientPath(page,url,headers){
  if(!page.startsWith('/mobile/')||page.startsWith('/mobile/lychee-run/'))return page;
  const entry=page==='/mobile/index.html';
  if(!entry&&(page.startsWith('/mobile/assets-'+androidWebVersion+'/')||url.searchParams.get('v')===androidWebVersion))
    return old+page.slice('/mobile/'.length);
  const explicit=entry&&url.searchParams.get(selection);
  const preference=explicit==='web'||explicit==='android'?explicit:chosen(headers);
  const native=appRequest(headers)||preference==='android';
  if(native)return old+page.slice('/mobile/'.length);
  if(entry&&preference!=='web'&&/Android/i.test(valueFor(headers,'user-agent')||''))
    return '/mobile/android-entry.html';
  return page;
}

export function mobileNoticeAudience(url,headers){
  const intended=url.searchParams.get('client');
  if(intended==='mobile-web'&&(appRequest(headers)||chosen(headers)==='android'))return androidWebAudience;
  return intended;
}
