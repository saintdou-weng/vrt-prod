import {Worker} from 'node:worker_threads';
export function parseBounded(module,bytes,name,{timeoutMs=120000,receivedAt,sourceName='',detailed=false}={}){
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./prod-parse-worker.mjs',import.meta.url),{execArgv:[],workerData:{module,bytes,name,receivedAt,sourceName},resourceLimits:{maxOldGenerationSizeMb:768}});
  const timer=setTimeout(()=>{worker.terminate();reject(Error('PARSE_TIMEOUT'))},timeoutMs);
  worker.once('message',r=>{clearTimeout(timer);worker.terminate();if(r.error)reject(Error(r.error));else resolve(detailed?r.result:r.result.rows)});
  worker.once('error',()=>{clearTimeout(timer);reject(Error('PARSE_WORKER_FAILED'))});
  worker.once('exit',code=>{clearTimeout(timer);if(code!==0)reject(Error('PARSE_WORKER_FAILED'))});
 });
}
