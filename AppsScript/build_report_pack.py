#!/usr/bin/env python3
"""把報告模組組成線上檔 v412_compact_daily_report 的內容（沒有 Token）：engine → 蓋到 DR → scen → learn → scenario block → v450 auto block。"""
import os
H=os.path.dirname(os.path.abspath(__file__));R=os.path.join(H,'..');rd=lambda *p:open(os.path.join(*p),encoding='utf-8').read().rstrip()+'\n'
old=rd(H,'v448_paste_v412_compact_daily_report.gs')
out=('/* ═══ GAS 檔 v412_compact_daily_report（2027-01-01，build_report_pack.py 產生）＝ daily-report 2.4 ＋ scen 1.3 ＋ learn 1.0 ＋ scenario_report_block ＋ v450_report_auto_block ═══ */\n'
 +rd(R,'vrt-daily-report-v1.js')
 +"/* 把新版函式蓋到主檔的 DR（const DR = VRTDailyReport 在主檔，綁的是舊物件） */\ntry{ if(typeof DR!=='undefined'&&DR!==VRTDailyReport)Object.assign(DR,VRTDailyReport); }catch(e){}\n"
 +rd(R,'vrt-report-scen-v1.js')+rd(R,'vrt-report-learn-v1.js')+rd(H,'scenario_report_block.gs')
 +'/* v4.48：上週效率週報預覽（只印不發） */\nfunction previewEffLastWeekV448(){ return previewScenarioReport(DR.helpers.addDays(todayYmd_(),-7),\'week\',\'eff\'); }\n'
 +"function checkDrV448(){ console.log('DR', DR.version, 'global', VRTDailyReport.version, 'same', DR===VRTDailyReport); }\n"
 +rd(H,'v450_report_auto_block.gs'))
open(os.path.join(H,'v450_paste_v412_compact_daily_report.gs'),'w',encoding='utf-8').write(out);print(len(out))
# 第二份：v445_aps_block（AI 排單比對＋到廠推算）
aps=rd(H,'v445_aps_block.gs');tail=aps[aps.index('function apsText_'):]
a="var B=VRTAPS.build({sewing:sew,plan:data.prodplan||[],styles:[],today:today,from:VRTAPS.addD(today,-80)});"
assert tail.count(a)==1
tail=tail.replace(a,"""/* 2027-01-01：PSJERP 每天由 ERP 採購單推算的到廠日（tool=fabriceta）；排單表備註有寫料況的以備註為準 */
  var eta=[]; try{ eta=VRTFabricEta.forAps(drRowsMonths_('fabriceta',['all'],[today.slice(0,7)]).rows); }catch(e){ console.warn('fabriceta skipped: '+e); }
  var B=VRTAPS.build({sewing:sew,plan:data.prodplan||[],styles:[],today:today,from:VRTAPS.addD(today,-80),fabric:eta});""")
out2=('/* ═══ GAS 檔 v445_aps_block（2027-01-01，build_report_pack.py 產生）＝ vrt-aps-v1.js 1.3 ＋ vrt-fabric-eta-v1.js 1.0 ＋ 日週報後面那一則「AI 排單比對」。關掉：指令碼屬性 APS_REPORT=0 ═══ */\n'
 +rd(R,'vrt-aps-v1.js')+rd(R,'vrt-fabric-eta-v1.js')+tail)
open(os.path.join(H,'v450_paste_v445_aps_block.gs'),'w',encoding='utf-8').write(out2);print(len(out2))

# 第三份：v451_dept_report（各部門日週報）
out3=rd(R,'vrt-dept-report-v1.js')+rd(H,'v451_dept_report_block.gs')
open(os.path.join(H,'v451_paste_dept_report.gs'),'w',encoding='utf-8').write(out3);print(len(out3))
