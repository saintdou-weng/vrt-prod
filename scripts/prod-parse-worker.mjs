import {parentPort,workerData} from 'node:worker_threads';
import {parseFile} from './prod-parser-adapter.mjs';
try{parentPort.postMessage({result:await parseFile(workerData.module,workerData.bytes,workerData.name)})}
catch{parentPort.postMessage({error:'PARSE_FAILED'})}
