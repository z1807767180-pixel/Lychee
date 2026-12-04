// Local notifications only wake an authorized storage read. A timeout covers writes from other instances.
export function createSocialWake(){
  const topics=new Map();
  function signal(topic){for(const finish of [...(topics.get(topic)||[])])finish();}
  function watch(topic,abort,timeout=12000){
    let done,closed=false,timer;
    const promise=new Promise(resolve=>{done=resolve;});
    let group=topics.get(topic);
    if(!group){group=new Set();topics.set(topic,group);}
    function cancel(){
      if(closed)return;closed=true;clearTimeout(timer);abort?.removeEventListener('abort',cancel);
      group.delete(cancel);if(!group.size)topics.delete(topic);done();
    }
    group.add(cancel);timer=setTimeout(cancel,timeout);abort?.addEventListener('abort',cancel,{once:true});
    if(abort?.aborted)cancel();
    return {promise,cancel};
  }
  function close(){for(const topic of topics.keys())signal(topic);}
  return {watch,signal,close};
}
