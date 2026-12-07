/* Focused export integration check. Uses local fixture paths only; never writes cloud data. */
const {chromium}=require('playwright');
const fs=require('fs'),path=require('path'),assert=require('assert');
(async()=>{
 const out=process.env.VRT_TEST_OUTPUT||'/tmp/vrt-management-report';fs.mkdirSync(out,{recursive:true});
 const root=path.resolve(__dirname,'../..');const server=require('http').createServer((req,res)=>{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);const file=path.resolve(root,'.'+name);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end()}res.setHeader('Content-Type',file.endsWith('.js')?'application/javascript':file.endsWith('.html')?'text/html':'text/plain');res.end(fs.readFileSync(file))});await new Promise(resolve=>server.listen(8768,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.VRT_CHROMIUM_PATH||(fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined)});
 try{
 const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:8768/')?route.continue():route.abort());
 await page.goto('http://127.0.0.1:8768/vrt_production_weekly_report_generator_v3.html');
 await page.waitForFunction(()=>globalThis.VRTReportCore&&globalThis.VRTManagementReport&&globalThis.VRTReportStyle);
 const paths=JSON.parse(process.env.VRT_TEST_FILES||'[]');
 assert.equal(paths.length,4,'provide four local source files');
 await page.locator('#fileInput').setInputFiles(paths);
 await page.waitForFunction(()=>globalThis.VRTReportState?.analysis,{timeout:60000});
 const result=await page.evaluate(async()=>{
  const a=VRTReportState.analysis,M=VRTManagementReport,pkg=M.draftPackage(a,{lang:'中英相參'});
  const before=JSON.stringify(a,(k,v)=>v instanceof Map?Object.fromEntries(v):v);
  const m=M.model(a); const blob=await VRTReportCore.makeWord(a);
  const detailed=await VRTReportCore.makeWord(a,{layout:'detail'});
  const b64=await new Promise(resolve=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.readAsDataURL(blob)});
  const after=JSON.stringify(a,(k,v)=>v instanceof Map?Object.fromEntries(v):v);
  return {immutable:before===after,version:pkg.standardVersion,prompt:pkg.prompt.system,planTotal:m.totals.planned,openCustomers:m.customers.length,blobBytes:blob.size,detailBytes:detailed.size,rows:pkg.facts.analysis.plan.byCustomer,b64,layout:document.getElementById('reportLayout').value,guideLink:document.querySelector('a[href="PROD_REPORT_STANDARD.md"]').getAttribute('href')};
 });
 assert(result.immutable,'read-only projections');assert.equal(result.version,'2026.12.07');assert(result.prompt.includes('先給有證據'));assert.equal(result.layout,'management');assert(result.blobBytes>20000);assert(result.detailBytes>result.blobBytes);assert(Object.keys(result.rows).length);
 fs.writeFileSync(path.join(out,'management.docx'),Buffer.from(result.b64,'base64'));delete result.b64;delete result.prompt;
 // UI download must use the default management layout and preserve independent source state.
 await page.waitForFunction(()=>!document.getElementById('wordBtn').disabled);
 const downloadPromise=page.waitForEvent('download');await page.locator('#wordBtn').click();const dl=await downloadPromise;await dl.saveAs(path.join(out,'ui-management.docx'));
 const factsPromise=page.waitForEvent('download');await page.locator('#managementFactsBtn').click();const fd=await factsPromise;await fd.saveAs(path.join(out,'facts.json'));
 const facts=JSON.parse(fs.readFileSync(path.join(out,'facts.json'),'utf8'));assert(facts.requiresReview);assert.equal(facts.facts.analysis.plan.total,result.planTotal);
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:path.join(out,'mobile.png'),fullPage:true});
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2);assert(!overflow,'mobile horizontal overflow');assert.deepEqual(errors,[]);
 result.pageErrors=errors;result.mobileOverflow=overflow;fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)});
