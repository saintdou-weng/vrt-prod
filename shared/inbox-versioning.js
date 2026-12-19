/* Pure version policies. Native platform adapters must supply content business keys. */
(function(g){
 'use strict';
 const copy=x=>JSON.parse(JSON.stringify(x));
 const iso=s=>/^\d{4}-\d{2}-\d{2}$/.test(String(s||''))&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
 function snapshot(state,rows,meta,keyOf){
  if(typeof keyOf!=='function')throw Error('NATIVE_SNAPSHOT_KEY_REQUIRED');
  if(!meta.contentHash||!iso(meta.reportDate))throw Error('SNAPSHOT_CONTENT_DATE_REQUIRED');
  const before=copy(state||{versions:[],activeVersion:null}),versions=before.versions||[];
  if(versions.some(v=>v.contentHash===meta.contentHash))return {...before,added:0,overwritten:0,skipped:rows.length,duplicate:true};
  const keys=rows.map(keyOf);if(keys.some(k=>!k)||new Set(keys).size!==keys.length)throw Error('SNAPSHOT_BUSINESS_KEY_INVALID');
  const prior=versions.find(v=>v.contentHash===before.activeVersion);
  const activate=!prior||meta.reportDate>=prior.reportDate;
  const old=new Map((prior?.rows||[]).map(r=>[keyOf(r),r]));
  const version={...copy(meta),number:versions.length+1,rows:copy(rows)};
  versions.push(version);
  return {versions,activeVersion:activate?meta.contentHash:before.activeVersion,added:activate?rows.filter(r=>!old.has(keyOf(r))).length:0,overwritten:activate?rows.filter(r=>old.has(keyOf(r))).length:0,skipped:activate?0:rows.length,version:version.number};
 }
 function poRevision(state,document,meta,keyOf){
  if(!document.poNumber||meta.poNumberSource!=='content')throw Error('PO_NUMBER_REQUIRES_CONTENT');
  if(!meta.contentHash||typeof keyOf!=='function')throw Error('PO_NATIVE_ADAPTER_REQUIRED');
  const previous=copy(state||{poNumber:String(document.poNumber),revisions:[]});
  if(String(document.poNumber)!==String(previous.poNumber))throw Error('PO_NUMBER_MISMATCH');
  if(previous.revisions.some(v=>v.contentHash===meta.contentHash))return {...previous,added:0,overwritten:0,skipped:document.lines.length,duplicate:true};
  const keys=document.lines.map(keyOf);if(keys.some(k=>!k)||new Set(keys).size!==keys.length)throw Error('PO_LINE_KEY_INVALID');
  const last=previous.revisions.at(-1),changes=[],old=new Map((last?.document.lines||[]).map(r=>[keyOf(r),r]));
  for(const r of document.lines){const key=keyOf(r),before=old.get(key);if(!before){changes.push({line:key,change:'added',after:copy(r)});continue;}for(const field of new Set([...Object.keys(before),...Object.keys(r)]))if(JSON.stringify(before[field])!==JSON.stringify(r[field]))changes.push({line:key,field,before:before[field]??null,after:r[field]??null});old.delete(key);}
  for(const [key,r]of old)changes.push({line:key,change:'removed-in-revision',before:copy(r)});
  if(last)for(const field of new Set([...Object.keys(last.document.header||{}),...Object.keys(document.header||{})]))if(JSON.stringify(last.document.header?.[field])!==JSON.stringify(document.header?.[field]))changes.push({header:true,field,before:last.document.header?.[field]??null,after:document.header?.[field]??null});
  const revision={...copy(meta),number:previous.revisions.length+1,document:copy(document),changes};
  return {poNumber:previous.poNumber,revisions:previous.revisions.concat(revision),added:last?0:1,overwritten:last?1:0,skipped:0,version:revision.number,changes};
 }
 const api={snapshot,poRevision};if(typeof module!=='undefined'&&module.exports)module.exports=api;else g.VRTInboxVersions=api;
})(typeof globalThis!=='undefined'?globalThis:this);
