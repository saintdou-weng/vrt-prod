import {parentPort,workerData} from 'node:worker_threads';
import {parseFile,parseClassifiedFile} from './prod-parser-adapter.mjs';
import {SNAPSHOT_ERRORS} from './prod-snapshot-modules.mjs';
import {REPORT_ERRORS} from './prod-report-modules.mjs';
try{parentPort.postMessage({result:workerData.module==='auto'?await parseClassifiedFile(workerData.bytes,workerData.receivedAt,workerData.sourceName):await parseFile(workerData.module,workerData.bytes,workerData.name)})}
catch(e){parentPort.postMessage({error:/^(NEW_FORMAT_REQUIRES_APPROVAL|SNAPSHOT_HISTORY_ADAPTER_PENDING|BUSINESS_DATE_MISSING|SOURCE_SHEETS_HELD|CUTTING_DATE_TABS_REQUIRES_REVIEW|PERIOD_REPORT_REFERENCE_ONLY|QC_KPI_DATE_OUTLIER|PARSE_ZERO_ROWS|PLAN_TOTAL_MISMATCH)$/.test(e.message)||SNAPSHOT_ERRORS.test(e.message)||REPORT_ERRORS.test(e.message)?e.message:'PARSE_FAILED'})}
