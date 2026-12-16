# 生產平台持續優化清單（2026-11-26 起）

Paul 11/26 22:36：「生產平台持續優化各項功能，有缺的改掉，數據不對的調整，卡片連接數據不到位或該按的卡片沒得按、按了沒出相關資料或圖表，
手機擠／電腦散都調到最適，該有照片卻沒出現、點了員工沒相關資料等都要想辦法連接到 Admin OS 或 PSJ 系統補強，直到 100% 完整再跟我說。
分頁大概就這樣了；樣品組每日打樣／生產記錄（可 Excel 匯入）是之後可加的，現在不急。」

做法：每晚排程「生產平台每晚優化」（trig_01A5XfUpF23oTFGPUoeq45vz，週一～六 21:41，綁 Paul 筆電）用 Paul 筆電 Chrome 開真實頁面（雲端資料）檢查 → 在 repo 改 → 推上去 → 回真實頁面再驗。
一次做 1–3 項，做完在下面打勾並寫驗證方式。只有全部打勾（或卡在需要 Paul 的事）才通知他。

## 稽核方法（每晚先跑一次，結果記在「最新稽核」）
1. 入口 vrt_hub_v1.html：`VRT_REF` 每一種（parts, needle, defect, fabric, bom, po, machine, accessory, style, line, customer, date, popro, fabtype, sewer…）
   - 卡片數、前 10 張 detail() 有沒有錯／空、有照片欄的有幾張沒照片。
   - 用 `VRTHubOpen(kind,key)` 隨機開 5 張：KPI、圖表、分頁、相關項目能不能點、點了有沒有資料。
2. 每個分頁（VRT_HUBS 裡的 html）：載入有沒有 console error、表格裡款號／PO／線別／機台有沒有變成可點（.vl）、點了有沒有開卡片。
3. 版面：手機 390×844 與桌面 1440×900 各看一次（chrome resize_window 或 headless 對照）；太擠（文字被截、按鈕重疊、表格超出）或太散（一行一個大卡片、空白一大片）都要改。
4. 數字：和原始報表對（車縫日報件數、效率口徑 Σ標準分鐘÷Σ投入分鐘、裁剪件數、出貨箱數）；不對要找出原因再改，不能改數字湊。
5. 員工：車縫員工卡（sewer）讀 PSJHR（同網域 IndexedDB psjhr / db_v1 ＋ photo|id）；沒有資料時要提示「到 PSJHR 打開一次同步」，不要空白。

## 2026-11-27 夜間排程
- ⚠️ Chrome：帳號同時連著 2 個 Chrome（Browser 1、Browser 2，都是 Windows），這個排程沒有指定用哪一個，工具要求先問人選 → 無人可問，這晚**沒用 Chrome**，只做 repo 內的事（第 1 晚）。要 Paul 處理：在筆電 Chrome 擴充功能裡把這台設成這個排程用的瀏覽器（或關掉另一台的連線）。連續 3 晚連不上才通知他。
- 做了：🧪 樣品組打樣＋馬克頁、車縫每日彙總表款號可點、header 避開右上 ERP/PROD 徽章（樣品頁）。

## 2026-12-08 夜間排程
- ⚠️ Chrome：還是同時連著 2 個 Chrome（Browser 1、Browser 2，都是 Windows），排程沒指定用哪一台，工具要求先問人選 → 無人可問，這晚**沒用 Chrome**（有紀錄的第 2 晚；11/28–12/07 這個排程沒留下紀錄）。要 Paul 處理：在筆電 Chrome 的 Claude 擴充功能把這台設成這個排程用的瀏覽器（或中斷另一台的連線）。連續第 3 晚就通知他。
- 做了（只在 repo 內、headless 驗）：器具工具頁 header 被右上 ERP/PROD 徽章蓋到、樣品頁手機 KPI 太大＋標題列換行、22+ 個分頁 console error 掃描。

## 2026-12-09 夜間排程
- ⚠️ Chrome：仍同時連著 2 個 Chrome（Browser 1、Browser 2，都是 Windows），排程沒指定用哪一台，工具要求先問人選 → 無人可問，這晚**沒用 Chrome**（有紀錄的連續第 3 晚：11/27、12/08、12/09）→ 已推播通知 Paul 處理。
- 做了（只在 repo 內、headless 驗）：器具頁支援 ?cat=／?site=／?area= 直接開篩選清單；QC 頁 header 加「🔬 QC 設備」連到 ?cat=qc；QC 頁 header 被浮在上面的智慧匯入／語言／ERP·PROD 小標蓋住（桌面蓋 Push/Pull、手機蓋標題）→ 讓開。

- 12/10 早上 Paul 回覆「2 台都可以，一台 VRT 公司、一台 PW 筆電」，選了「在每台擴充功能確認」→ 當時只剩 Browser 1（b6818d6b…）連著、自動選用。用它在真實頁驗：
  - QC 頁（GitHub Pages ?v=1210）：header padding 46px，智慧匯入／語言鈕底部 38／42px，header 按鈕頂端 51–52px → 不再被蓋 ✅；「🔬 QC 設備」連到 vrt_tools_v1.html?cat=qc ✅。
  - 器具頁 ?cat=qc：雲端讀到 35 項（1,216 件，棧板／籃子／櫃子／推車／椅子／桌子／其他），QC 類別鈕自動選取，清單顯示「沒有符合的項目」——**雲端還沒有任何 QC／實驗室設備，要登記或匯入**。注意：頁面打開約 6 秒時還顯示 0 項，雲端讀完才出現 35 項（第一次載入慢，之後可考慮加「讀取中」提示）。
  - 回 QC 頁等 20 秒時 Chrome 分頁沒有回應（CDP 45 秒逾時），之後擴充功能也沒回應 → 停止，QC 報告數（剛開時 0）還沒確認是真的沒資料還是在讀取。
  - 之後的排程：兩台都可以用；如果又同時連兩台，排程要指定一台（建議把排程設定改成「同時連 2 台時用 Browser 1」，等 Paul 同意）。
## 2026-12-10 夜間排程
- ⚠️ Chrome：又同時連著 2 個 Chrome（Browser 1 b6818d6b…、Browser 2 1fae10ae…），工具規定要問人選、不能自己挑 → 這晚**沒用 Chrome**，只做 repo 內的事（12/10 早上 Paul 處理後的新一輪第 1 晚）。Paul 早上說兩台都可以，但排程設定還沒改；要根本解決：Paul 在其中一台擴充功能中斷連線，或同意把排程改成指定 Browser 1。
- 做了（headless 驗）：器具頁「讀取中」、QC 頁第一次打開「讀取中」＋Pull 完跳到最新一天。

## 2026-12-16（排程 12/15 夜＋Paul 白天線上交辦）
- Chrome：排程開跑時又同時連著 2 台（Browser 1／2），先只做 repo 內的事；白天 Paul 線上選了「PW」那台，之後都用 PW 驗。
- [x] 語言切換（中／EN／ខ្មែរ）固定在最上面正中間，蓋住「‹ 🏠 生產平台 選單 Menu」字（桌面、手機都有，約 12 頁）→ 移到選單列右端、手機選單字靠左（vrt-platform-v40.js ?v=4.60.7）。手機（<700px）右上小標蓋住頁首按鈕（PO 交期中心「＋新增」、報告參考／月接單量／布料到廠的按鈕、上下櫃語言鈕）→ 頁首往下讓出小標高度；語言切換在手機塞進智慧匯入鈕與右上小標中間（vrt-theme-v1.js ?v=20261216.5）。驗證：headless 30 頁×1440／390 截圖前後對照，無 JS 錯誤；BOM 頁桌面右內距照舊。**真實頁待 PW Chrome 再看一次。**
- [x] `node qa/selfcheck.cjs`：語法、本地檔存在、同一支 js 各頁 ?v= 一致、tests/ 全跑（舊 qa/run_prod_audit.js 引用已刪 .gs，跑不起來）。順手把 15 支共用 js 在各頁不一致的 ?v= 統一（手機才不會拿到舊快取）。
- [x] 💡 樣品開發郵件（Paul 交辦，最高優先）：原因＝樣品頁只收 .msg 裡「已知格式 Excel」，客戶開發郵件（只有內文＋照片＋裁剪計畫）被判 Unrecognized 丟掉，匯幾次都沒紀錄；智慧匯入也只拆附件、沒存信件內文。改：vrt-smart-import-v1.js（1.3.2）讀信件內文、主旨含 New Opportunity／Development／Proto… 整封交樣品頁；vrt-sample-workflow-v2.js 建一筆「開發樣」（客戶由內文／寄件網域對既有客戶名、款號 DEV-xxx 與正式款式分開、收到日＝串信最早日期、目標數量、交期、參考連結、附件去向），RE／FW 同主旨同客戶＝同一筆、內文保留較完整的；照片掛 VRTPhotos domain sample；匯入結果顯示分頁、客戶、款式、筆數、可點連結（重整後仍在）。舊資料 New Pattern／Test New Pattern／New Customer's Sample／Counter Sample 顯示歸開發樣（不改雲端），開發樣 137→164。測試 tests/sample-dev-mail.test.cjs（合成資料）。**真實頁已匯入並雲端回讀**（PW Chrome）。
- [x] 12 月裁剪計畫補進裁剪排單：排單最新只到 11/26；12/16 智慧匯入把 12 月檔排進佇列（queued）但沒進頁面。用最新版（12/14）匯入：146 筆、9 天（12/2–12/12），3,288→3,433，☁↑ 已是最新。原檔工作表「14」表頭寫 10/12/2026，照原檔歸 12/10，未改。
- [x] 照片永遠「幾百張待上傳」：VRTPhotos.push 原本全部傳完才一次 commit，PW Chrome 665 張要 1 小時不中斷，中途關頁／跳頁就整批重來 → 改每 40 張一批、傳完一批就 commit（vrt-item-photos-v1.js 1.6.1）。真實頁已開始一批批往下減。
- [x] SEC 叉車進出（ac-gas-sec shared/sec-access-log.js）：A／B 廠司機柬文姓名不再因 AI 辨識信心加紅框；工號與人事資料對不上照樣提醒。**真實頁待驗**。
- [x] 開發樣詳細卡（Paul 12/16：正反面只看到正面、內容都英文、沒連到 Dickson 相關款）：照片元件在樣品類把所有標準照並排（原本第 2 張收在「以前的標準照」）；照片依檔名標正面／背面；詳細卡加 🇹🇼 中文摘要（devSummaryZh，沒有時自動列客戶／品項／數量／交期／附件）、✉️ 往來信件舊→新（可展開原文）、🔗 相關（客戶卡、同客戶開發樣、同客戶最近打樣、同類款舊樣品）。信件日期照寄件人當地日期（原本轉 UTC 差一天）。Vest 這筆的中文全文摘要由 Claude 寫入並雲端回讀；正反面標好。
- [ ] 新進開發樣的中文全文摘要：每晚排程找 sourceKind=mail 且沒有 devSummaryZh 的開發樣，由 AI 寫中文摘要（只有新資料理解用 AI）。
- [ ] 智慧匯入全自動（Paul 12/16：「檔案都進智慧匯入了，為什麼還要我按前往匯入／不要，AI 自己判斷」）：已知格式（檔名＋表頭＋SHA256 沒匯過）直接在背景寫入對應模組並回讀，不跳頁、不要人按；只有判斷不出、欄位對不上、日期歧義才留給人。要每個模組頁提供「無畫面匯入」入口（目前每頁自己預覽＋確認）。
- [ ] 智慧匯入「開頁自動掃描並匯入」會把正在用的分頁導到別的模組頁（實測樣品頁被帶到 Final QC、另開總覽），中斷工作。
- [ ] 裁剪排單「拖放 Excel」選檔被智慧匯入攔截，頁面自己的解析沒跑（要手動按解析）。
- [ ] 樣品組解析器欄位位置寫死（第 1/2/3/8/14 欄），改依表頭名稱。
- [ ] Windows 自動收件分類：Vest 開發信附件被分到 review／PSJERP、12 月裁剪計畫 4 份分到 fabric PO／PSJERP、Sample loading Plan 也在 review（ChatGPT 的程式，只記錄不改）。
- [ ] 排單產能 production_plan_capacity_v1 手機 390 有橫向溢出；訂單週報手機頁首「DB 已連接」直排擠成一條。
- [ ] portal_v2（舊入口）手機標題仍被浮鈕蓋（頁首 fixed，自動讓位不處理）。

## 最新稽核（2026-12-16 白天，PW Chrome，雲端資料；其餘數字沿用 11/26）
- 樣品 5,129 筆（開發樣 165）；裁剪排單 3,433 筆、最新 12/12；PW Chrome 照片待上傳 665（12/16 開始分批上傳）。
- 11 個 repo：Pages 部署＝最新 commit；script 語法錯誤 0。

## 舊稽核（2026-11-26 22:5x，筆電 Chrome，雲端資料）
- （12/10 夜 Chrome 未用，稽核數字沿用 11/26；下次 Chrome 連上先重跑）
- 卡片數：parts 444、needle 15、defect 20、fabric 398、bom 90、po 1427、machine 976、accessory 1172、style 753、line 22、customer 13（其餘稽核當時逾時，下次續跑）。
- 照片：雲端 item_photos 只有 defect 15、fabric 186、parts 123、style 109、**machine 1**。B 店機台清冊 326 張照片之前沒進雲端 → 11/26 23:00 已在筆電分 3 批匯入、上傳中（下次先確認 machine 有 ~326）。
- 前 10 張沒照片：parts 10/10、bom 10/10、po 10/10、accessory 10/10、style 9/10、line、customer —— 要判斷是「真的沒照片」還是「key 對不上」（先查 parts／style：雲端有 123／109 張）。

## 待辦
- [x] 器具頁第一次載入：雲端讀完前顯示「0 項／還沒有登記任何器具」→ 改成「☁️ 讀取雲端資料中…」（12/10 夜）。vrt-tools-v1.js v1.0.2 加 `VRTTools.state()`（idle／loading／ok／fail／local），讀取中 KPI 與類別鈕數字顯示「…」、清單顯示讀取中方塊；雲端讀不到且本機沒資料顯示「⚠️ 雲端讀不到，請重新整理」；讀完自動換成清單。html ?v=1.0.2。驗證 headless（假雲端延遲 3 秒，1440／390、?cat=qc）：1.2 秒時 state=loading、讀取中方塊有、KPI「…」；8 秒時 state=ok、KPI 1、清單正常（?cat=qc 顯示沒有符合）；雲端失敗時顯示「雲端讀不到」；無 JS 錯誤、無橫向溢出。**真實頁待 Chrome 驗。**
- [x] QC 頁剛打開線別日報 0（12/10 夜查原因）：QC 先讀「這台裝置」IndexedDB，日期設成本機最新一天；本機沒資料時日期＝今天，1.8 秒後自動 Pull 雲端，但 **Pull 完日期沒有跳**，所以就算雲端有資料也一直顯示「這個期間尚無 QC 報告」。改 vrt-qc-v42.js（?v=4.14.20261210）：本機原本空的 → Pull 完日期跳到最新有資料的一天；Pull 回來前顯示「☁️ 正在從雲端讀取 QC 報告…」（不是「尚無」）；Pull 失敗或 90 秒自動同步都沒跑就恢復原本提示。驗證 headless：有雲端設定時 1／5 秒顯示讀取中、雲端失敗重試完（約 65 秒）變回「尚無 QC 報告」；沒雲端設定直接「尚無」；模擬 Pull 回 1 筆 2026-11-20 → 日期 12-10 跳到 11-20、KPI 檢驗線數 1／檢驗量 100；無 JS 錯誤。
- [ ] QC 頁真實資料：分頁卡住（CDP 45 秒沒回應）可能是 Pull 後自動 Push 比對／save() 整庫清掉重寫＋refresh 太重；要 Chrome 量（performance.now 包 save／refresh、看雲端 QC 報告筆數）再決定要不要改成分批。
- [ ] 用真實頁驗 11/27 夜間做的兩項（樣品頁雲端讀寫、車縫彙總表款號 .vl）
- [x] 器具工具頁 header 被右上 ERP/PROD 徽章蓋到「中/EN」與「新增」（12/08）：tools 與 sample 兩頁改成 `body:has(>.vrt-badge) header{padding-top:24px}`——單獨開頁有徽章才讓開，在入口頁分頁裡（沒徽章）不留白（樣品頁原本固定 24px，分頁裡多一條空白）。手機版 tools「📷 智慧拍照」改 📸＋文字可隱藏（之前在 390 寬把標題擠到看不見、和掃 QR 同一個圖示），按鈕文字跟語言切換。驗證：headless 1440／390，徽章與 header 按鈕重疊：修前 1440 3 處、390 4 處 → 修後 0；無橫向溢出、無 JS 錯誤。**真實頁待 Chrome 驗。**
- [x] 樣品頁手機版（12/08）：KPI 5 張大卡佔半個畫面 → ≤640px 改一排小格可橫滑（同 tools 頁）；標題列不換行（標題 …、中/EN 不被壓扁）。headless 390 截圖確認 header 72px（原 114px）。
- [ ] 查 B 店清冊 13 列照片沒對到機台（Machine ID 和清冊編號不同？）
- [x] B 店機台照片上雲端（11/26 23:23 確認：idx_machine 314＝原 1＋這次 313；清冊 326 列中 13 列沒對到機台編號，待查哪幾台）；機台清冊頁實際顯示照片 ✅
- [ ] parts／style 照片 key 對照（雲端有照片但卡片顯示沒有？）
- [ ] VRT_REF 其餘種類（date, popro, fabtype, sewer, shipcust, pdfpo…）跑完稽核
- [x] 每個分頁 console error 掃一遍（12/08 headless，本機檔＋雲端回 {ok:false}、CDN 擋掉）：hub＋VRT_HUBS 27 頁 × 1440／390，pageerror 0、404 0、橫向溢出 0。**這只代表沒有真資料時不壞；有真資料的錯誤要 Chrome 再掃。**
- [ ] 真實資料（Chrome）再掃一次各分頁 console error
- [x] 車縫頁表格款號沒有變成可點（11/26 看到 vl 0）→ 11/27 查到原因：每日彙總表那欄表頭是「款式數」（被判成款號欄），內容卻只有數字，點了就連抓不到英文款號 → 改成「數量＋前 4 個款號（可點開款式卡）＋其餘 +N」。PO 明細表（款號欄）本來就會連。驗證：node 套模板測 HTML 正確（去重、跳脫）、headless 載入 sewing_v5 無錯誤；**真實頁還沒驗（Chrome 沒連上），下次開車縫頁看每日彙總表 .vl 數量**
- [ ] 員工卡（sewer）連 PSJHR：有沒有照片、職位、入職日、出勤；沒有資料的提示
- [ ] 機台卡連機修換針／換零件、機台照片、異常提醒（vrt-anomaly）
- [x] QC 品檢頁 header 被浮鈕蓋住（12/09）：單獨開或在入口頁分頁裡，左上「⇧ 智慧匯入」、中間語言切換、右上 ERP/PROD 小標都浮在 y≈2–42px；修前桌面 1440 智慧匯入蓋到 Push／QC 設備鈕、手機 390 蓋到標題「品質檢驗分析系統」。改成頁面有這些浮鈕（body:has(>.vrt-badge)／#vrtSiBtn）時 .hdr padding-top 46px；手機 header 按鈕不換行。驗證 headless：修後標題 y=46、按鈕 y=52（桌面）／100（手機），全部在浮鈕下方；hub#output → QC 分頁 iframe 內也有智慧匯入與語言鈕，同樣讓開；無 JS 錯誤。**12/10 真實頁驗過 ✅。其他分頁可能有同樣的浮鈕蓋 header 問題 → 下次逐頁量（同一支 m.py 方法：找 top<60 的 fixed 元素與 header 內按鈕的交集）。**
- [ ] 手機／桌面版面逐頁調整（12/08 已做 tools、sample；12/09 做 QC；sample 上方「⇧ 智慧匯入」浮鈕與頁內兩顆「📥 智慧匯入」重複，看要不要合併）
- [x] 🧪 樣品組打樣＋馬克排版圖頁（11/27 做好）：vrt_sample_v1.html ＋ vrt-sample-v1.js，放在「款式」入口第 3 個分頁「🧪 樣品打樣＋馬克」。
  - 種類：打樣（初樣）／尺寸樣 Fit／產前樣 PP／船樣・銷售樣／生產記錄／馬克排版；狀況：進行中／完成／已寄客戶／客戶核可／要修改／暫停。馬克欄位：馬克長、幅寬、利用率%、尺碼配比、層數、工時。
  - 分頁：📅 每日記錄（依日期分組、種類 chips、月份、搜尋）、📐 依款式（每款打樣數、件數、馬克數、最新利用率）、📥 Excel 匯入／匯出（範本下載；先預覽表格，按確認才上傳；同一天＋同種類＋同款號＋同顏色＋同尺寸＝同一筆，重匯不重複；日期看不懂的列略過並顯示數量）。
  - 每筆詳細卡：VRTPhotos 新類別 'sample'（key＝記錄編號 SP-日期-xxxx），可拍照、加 PDF（轉成圖）。vrt-item-photos-v1.js 加 sample 類別、VERSION 1.5.1，各頁 ?v= 統一成 4.53.0。
  - 款號是 .vl，點了開款式卡；hub 款式卡（photo.domain=style）在異常提醒條下方顯示紫色「🧪 樣品組記錄」區塊（最近 6 筆＋馬克資料＋連到本頁 #q=款號）。
  - 雲端：tool 'sample'，分桶 sample_YYYY；雲端沒讀到就不准上傳，筆數比雲端少也不上傳（少覆多保護）；刪除＝標記 deleted。
  - 驗證（headless，假的雲端回應、不含公司資料）：390／1440 寬無橫向溢出、卡片 2、依款式 1、詳細卡照片元件掛上；匯入測試檔 3 列 → 新增 1、更新 1、壞日期略過 1，確認前雲端筆數不變；hub 款式入口出現第 3 分頁、VRTSample.block('T3539') 有內容；hub／tools／spare_parts／sewing 載入無 JS 錯誤。
  - **真實頁還沒驗（Chrome 沒連上）**：下次開 hub#style → 🧪 分頁，確認雲端 manifest 讀得到（cloudOk）、新增一筆測試後刪除（標記）、款式卡紫色區塊。
- [x] 異常報告（11/26）：雲端 9 筆、三語切換、智慧檢查、Excel 範本、款式卡提醒條（真實頁 T3539 已驗）

## 2026-11-27 新增：🧰 生產器具與工具（vrt_tools_v1.html ＋ vrt-tools-v1.js，hub 第 9 個入口 #tools）
- Paul 11/27 要求：棧板（木／塑膠／大塑膠）、料架、存放櫃、大組長鐵櫃、紙版架、桌椅、籃子、推車、鐵牛車、布尺、沙剪、機修喇叭與工具、裁桌、品管桌、實驗室設備；要照片、編號／QR、Excel／PDF 更新。
- 已做：13 類、A/B 廠＋13 區域、編號「類別-廠-流水號」、QR（vendor/qrcode.js，掃了開 ?c=編號）、A4 標籤列印、盤點（差異記錄 log）、依位置矩陣、Excel 範本／匯入／匯出、照片（VRTPhotos domain 'tool'）、PDF 轉照片、校正到期提醒。雲端 tool 'tools'，分桶 tools_<cat>。
- 決定：QC／實驗室設備放同一本（類別 QC），車縫機台留在機修零件 → 機台清冊；耗材（針、零件）留在機修零件。
- 待做：Paul 給現有清單後匯入。
- [x] QC 頁連到器具 QC 類（12/09）：vrt_tools_v1.html 讀 ?cat=（類別）、?site=（A/B）、?area=（區域），無效值不理；QC 頁 header 加「🔬 QC 設備」→ vrt_tools_v1.html?cat=qc（另開分頁）。驗證 headless 1440／390：?cat=qc 開啟時「🔬 QC／實驗室設備」類別鈕為選取、無 ?cat 時為「全部」，無 JS 錯誤、無橫向溢出。12/10 真實頁驗過 ✅（雲端 35 項中 QC 類 0 項）。

## 2026-11-27 晚：卡片一層層連接（Paul 21:42 要求：照片、數據、連接要完整，呈列表／歷史／圖表）
已做（vrt_hub_v1.html v4.53，真實頁面驗過）：
- [x] 客戶簡稱對得到：WPL→WHITE PLAIN LINEN、ADI、NU、DICKSON、LECHNER（custSame：字首縮寫／第一個字）。
- [x] 客戶卡加：每月車縫件數、這個客戶的款式（可點）、哪幾條線在做、排單（custStyleGroups／custAug；訂單沒有的客戶也有卡 REF.custstyle）。
- [x] 輔料：45 個分類按鈕（料號數、照片數），點了只看那一類；排序加 分類／有照片先／用在最多款；卡內加「哪些款在用」。
- [x] BOM 清單：客戶／排單中／近 6 個月有無生產 篩選，排序加 最近車縫／件數／排單。
- [x] 機台卡：A 廠機台顯示全部車縫線每月換針換零件與每台平均，並寫清楚缺的資料。
- [x] 工務設備登記（ac-ga-exp ga-register.js）照片可從相簿選。
資料缺口（程式做不出來，要資料）：
- [ ] BOM 的副料只有品名沒有料號 → 輔料「哪些款在用」目前 0 款對得到；BOM 裡的副料也點不到輔料卡。要 BOM 副料補料號（或從 ERP BOM 帶）。
- [ ] 機台清冊只寫 A SHOP／B SHOP（沒有第幾線）；換針／換零件 1,178 筆都沒填機台編號；針與零件沒有單價 → 算不出每台花費。
- [ ] 客戶款式表的 BOM 欄多半是「—」：車縫日報款號（133、182…）和 BOM 款號（229 SS 228 LS…）寫法不同，要做對照。
待做：
- [ ] 客戶卡加「今年／歷年」：車縫目前只載近 6 個月，出貨（shipping）依客戶的歷年件數圖要接進來。
- [ ] BOM／款式清單加 日／週／月／年 的期間選擇（現在只有狀態與排序）。
- [ ] 輔料分類按鈕的照片數只算這台裝置已有的照片，要確認雲端照片有拉下來。

### 2026-11-27 22:1x 補：輔料 ↔ 款式改讀 PSJERP（vrt_hub_v1.html v4.54）
- [x] 平台 BOM 副料沒料號 → 改讀「這台裝置」IndexedDB psjerp/kv 的 db_real_v5#bom（ERP 訂單 BOM，322,735 列，只有品名）＋ db_real_v5#price（ERP 採購單，有料號＋品名＋單價）；用品名對回料號（2024 起 46,007 列對到 45,889）。
- 結果（筆電真實頁面）：1,172 個輔料料號，663 個有「哪些款在用」，1,170 個有採購單價；每張卡多 3 段：哪些款在用（近 2 年，款號／客戶可點）、每年用量、採購單價。
- 快取在 IndexedDB vrt_hub_cache（12 小時）。第一次約 20 秒。沒開過 PSJERP 的裝置會顯示提示（公司電腦目前沒有 psjerp 資料）。
- 可延伸：db_real_v5#price 也許有針／零件單價（算機台花費）；ERP BOM 可反過來給「款式卡的副料（有料號、可點）」；ERP 款號只有 207/589 對得到款式總表。

## 2026-11-29 人員連結（交接）
- 員工卡 REF.emp（hub empGroups）：全部在職員工；照片點放大；效率🧪模擬；多能工（VRTPeople.skills，雲端 tool=skills，模組 3 待建）；出勤圖；停工支援。
- 負責工作／線別：VRTPeople.assignOf（people 工具 kind=assign，手動優先，否則依 PSJHR 職位/組別自動）；人員頁員工卡可改、🧩 分頁 Excel 匯入匯出。
- 連結循環：員工→線別→這條線的人員（含負責的品管/機修）→員工；瑕疵卡→線別/款式；機台卡（推估線）→線別。
- 沒有資料的：驗布、驗裁片沒有個別檢驗紀錄，只能連到裁剪紀錄（裁片送到哪條線、哪些款）；行政/驗廠（培訓、宿舍、清潔）尚未接進員工卡。

## 2026-11-29 PROD 摘要／日週報／語言盤點
- 共用 ✈️ Telegram（vrt-telegram-v1.js v4.20，日／週／月／年＋本次新增「摘要語言」中英／中文／English／ខ្មែរ+English）：sewing、cutting、Final QC、spare parts、prodplan(capacity)、orders、shipping、monthly shipping、custstats、fabric stock、IE SMV report、ERP link、portal。
- 有自己的 Telegram、但沒有日週月年＋語言：BOM 管理、FG 庫存、PO 交期中心、裁剪排單 cutting_plan、胚布／布料進貨中心 → 下一步：在 vrt-tg-summary 加 kind（bom、fg、podcc、cutplan、greige）後換成共用視窗，原按鈕保留。
- 沒有 Telegram：smv_manager、BOM costing view、cut_pack、anomaly、hub、people、sample、tools（工具類／卡片頁，評估後再決定要不要摘要）。
- 日報／週報：production_v4「📰 生產日報」（日報、排單週報、效率週報，中／英）＋ vrt_production_weekly_report_generator_v3。
- 員工卡效率歷史（推算）已上線 v1.7（vrt_people_v1.html）。
- 2026-11-29 補：smv_manager（kind ie，資料＝正式 SMV 快照）、FG 成品倉（新 kind fginv）也接上共用 ✈️；vrt-telegram v4.21（中文模式第二道清英文）。胚布／布料進倉是「需求規劃快照」，沒有日週月年意義，維持原 Telegram。GAS 機器人要重建才會有 fginv（build_gas.py 會自動帶入新版 vrt-tg-summary）。
- 2026-11-29 照片匯入 v1.8：Excel 群組圖每張都讀、EMF 圖抽出內嵌點陣圖（款式辨識表 VRT_Garment_Style_One_Style_One_Unique_Photo_Identification.xlsx：之前 118 張 → 144 張、140 款）。照片加階段標籤（圖稿／實物／樣品／改款，白底線稿自動判成圖稿）；新的實物照自動當封面，圖稿留在「以前的標準照」。待 Chrome：重新匯入該檔補上 26 張（同張不重複）。檔在工作區 /home/claude/work/style/。

## 2026-12-09 Paul 要求（照片覆蓋／款式卡片／機台夠不夠／樣品件數）— 已做
- 📷 照片覆蓋：hub 按鈕＋`vrt_hub_v1.html#photocov`（vrt-photo-coverage-v1.js）。款式（實拍／只有線稿）、布、輔料、QC 瑕疵、機台、零件、機針；日週月年＝本期新增；匯出 CSV；✈️ Telegram 摘要附「📷 照片覆蓋 Dashboard」按鈕（vrt-telegram-v1.js sendText 第 3 參數 extraBtns）。Telegram 還沒實際發過。
- 12/10 已做：零件舊照片鍵 84 張改登記到正式料號（VRTPhotos.photoRekey，只改 itemKey，留 rekeyedFrom），零件有照片 9 → 91 個料號。剩 25 張沒動：7 張是同一張圖重複（目標料號已有）、15 張是「每日備件更換報告」表頭圖、SN-0358／BT-0013（像機台編號）、GAUGE SET DOUBLE NEEDLE（沒有正式料號）。
- 款式清單（hub #style）：每款顯示 工序幾道／BOM 幾項／實拍或線稿／車縫／排單／裁剪；可篩有沒有工序、BOM、照片；顏色款（RES1200BK）沿用本款（RES1200）資料並標示。SMV、BOM 頁右下角有「📐 款式卡片」連結。
- ⚙️ 機台夠不夠：hub 按鈕＋`#machineneed`。每條線現在款＋30 天內下一款 × IE 最新工序 × 該線人數 → 每種機台要幾台 vs 清冊可用。清冊目前沒有線別（A SHOP／B SHOP／空白），只能算全廠；燙斗、3 線拷克清冊幾乎沒登記。
- 樣品頁：上方固定一條「客戶打樣／開發樣／幫車縫（另計）」筆數＋件數（跟著日週月年）；匯入預覽與完成訊息顯示件數；匯入頁有「歷次匯入（依來源檔）」。
- 12/10 Paul「要直覺化，像 PSJHR 員工照片」：照片改成頁面內直接顯示（4 格＋縮圖＋沒照片名字），不用按按鈕。PROD：總覽多一頁「📷 照片＋SMV 狀況」；布料／零件／生產實績（QC 瑕疵）／款式一覽最上面有照片面板；款式另有 SMV／OBD 面板（近期款缺 OBD、缺 IE 核可，🔴＝正在做）。上方 6 個核對按鈕收進「🔧 照片核對工具 ▾」。其他平台用同一個 vrt-photo-panel-v1.js：SEC 消防、CCTV（ac-gas-sec/shared）、GASCheck 資產（ac-gascheck 根目錄）、GA-EXP 採購（ac-ga-exp/shared）。
