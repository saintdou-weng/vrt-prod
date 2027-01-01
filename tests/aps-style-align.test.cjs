/* 2027-01-01 款號對齊（排單帶色碼 ↔ 車縫日報不帶）、排單表備註的到布日 */
const test=require('node:test'),assert=require('node:assert');globalThis.window=globalThis;require('../vrt-daily-report-v1.js');require('../vrt-aps-v1.js');const A=globalThis.VRTAPS;
test('colour codes are stripped, real style differences stay',()=>{
  const same=[['RES1200BK','RES1200'],['RES1200CB','RES1200'],['1450WHTMH','1450MH'],['1450WHTMHS','1450MHS'],['1450WHTMHSP','1450MHSP'],['0882GWHT','0882G'],['0882KWHT','0882K'],['O1114KCMX15WHT','O1114KCMX15'],['1619GNBL','1619G'],['HA1521WBL','HA1521'],['A1535BWHT','A1535B'],['7095GCINBL','7095GCI'],['2675WHT','2675'],['1505SH44WHT','1505SH44'],['T3539WPKWHT','T3539WPK'],['LS2683WH','LS2683'],['188WPL','188'],['TO52S120R','T052S120R'],['T052S120RWH','T052S120R'],['2048GWHTVR','2048G'],['A2487BLAK','A2487'],['C1478RED','C1478'],['DI 876 WHITE-SM','DI876'],['3269SWH','3269S'],['1037GFGN','1037G']];
  same.forEach(([a,b])=>assert.equal(A.canon(a),A.canon(b),a+' vs '+b+' → '+A.canon(a)));
  [['0882G','0882K'],['O1544','O1544G'],['HA1521','1521G'],['1450MH','1450MHS'],['A230-W-SP','A230-BK-SP'],['P230-W-SP','A230-W-SP'],['RES1200','RES1300'],['GPPC398VT-BK-M','GPPC399']].forEach(([a,b])=>assert.notEqual(A.canon(a),A.canon(b),a+' must differ from '+b));
});
test('plan remark gives fabric status',()=>{
  assert.deepEqual(A.remarkMat('面料预计1月6日左右到','2027-01-21'),{ready:false,eta:'2027-01-06'});
  assert.equal(A.remarkMat('面料预计12月28日左右到','2027-01-04').eta,'2026-12-28');
  assert.equal(A.remarkMat('Fabric will arrive around July 12','2026-07-20').eta,'2026-07-12');
  assert.deepEqual(A.remarkMat('物料齐全, 使用库存面料','2026-10-01'),{ready:true,eta:''});
});
