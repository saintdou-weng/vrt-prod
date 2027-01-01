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
