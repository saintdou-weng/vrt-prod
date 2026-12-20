/* Unchanged QC cloud validation shared with headless import. */
 let qcHeld=[];
 function qcCloudReady(r){if(!r||r._vrtEntity)return r;const n=x=>x==null||x===''?null:Number(x);const ins=n(r.inspected),rej=n(r.rejected),out=n(r.output);
  const bad=m=>{qcHeld.push((r.date||'')+' '+(r.line||'')+'：'+m);return null};
  if(ins==null||rej==null||out==null||!isFinite(ins+rej+out))return bad('檢驗／不良／產出缺數字');
  if([r.attendanceMinutes,r.producedMinutes].some(v=>v!=null&&v!==''&&Number(v)<0))return bad('分鐘是負數');
  const gap=ins-rej-out;if(gap<0)return bad('產出比「檢驗−不良」多 '+(-gap)+' 件');
  const x=Object.assign({},r,{reconciliationGap:gap});if(gap>0&&!String(r.notes||'').trim())x.notes='未完成產出 '+gap+' 件（報表未註明原因，系統上傳時自動標註）';return x}
