// Read-only diagnostic. Writes private evidence outside the repository only when requested.
import fs from 'node:fs';
import {makeClient} from './prod-inbox-import.mjs';
const url=process.env.VRT_GAS_URL;
if(!url)throw Error('VRT_GAS_URL_MISSING');
const call=makeClient(url,'');
const queue=await call('inboxList',{status:'all',limit:2000});
if(!Array.isArray(queue.rows))throw Error('INBOX_LIST_SCHEMA_MISMATCH');
const sources={},pending={};
for(const r of queue.rows){sources[r.source||'unknown']=(sources[r.source||'unknown']||0)+1;if(r.status==='pending')pending[r.module]=(pending[r.module]||0)+1;}
const status={checkedAt:new Date().toISOString(),total:queue.total,sources,pending};
console.log(JSON.stringify(status));
if(process.env.VRT_PRIVATE_PROBE_PATH)fs.writeFileSync(process.env.VRT_PRIVATE_PROBE_PATH,JSON.stringify(status,null,2));
