import {parentPort,workerData} from 'node:worker_threads';
import {parseFile,parseClassifiedFile} from './prod-parser-adapter.mjs';
try{parentPort.postMessage({result:workerData.module==='auto'?await parseClassifiedFile(workerData.bytes,workerData.receivedAt):await parseFile(workerData.module,workerData.bytes,workerData.name)})}
catch(e){parentPort.postMessage({error:/^(NEW_FORMAT_REQUIRES_APPROVAL|SNAPSHOT_HISTORY_ADAPTER_PENDING|BUSINESS_DATE_MISSING|SOURCE_SHEETS_HELD|CUTTING_DATE_TABS_REQUIRES_REVIEW)$/.test(e.message)?e.message:'PARSE_FAILED'})}
