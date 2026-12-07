# 2026-12-07 管理報告接入

- `PROD_REPORT_STANDARD.md`：Paul 核定的週月報寫作、分析及配色規範。
- `vrt-report-style-v1.js`：提供共用 MANAGEMENT 規範及帶事實的產稿提示詞。
- `vrt-report-management-v1.js`：排單四表的唯讀管理投影、彩色 Word 及完整資料包。
- 排單生成器預設精簡管理版，原詳細版可選；頁數依資料量自動延展。
- 此頁仍是排單／出貨分析。月結、成本、離職率等須先提供相應當期資料，不以四張排單表冒充。
- 既有 Apps Script 排程、部署及 Telegram 發送設定未更動。網站更新不等於已部署 GAS 後端。

## 驗證

`test_management_report.js` 接受 VRT_TEST_FILES（四個本地來源路徑的JSON陣列）、VRT_TEST_OUTPUT、VRT_CHROMIUM_PATH；啟動本地測試伺服器，封鎖外部請求，不寫雲端資料。

檢查：真實附件匯入、管理／詳細Word產出、UI Word及資料包下載、Map序列化、來源狀態不變、390px無橫向溢出、頁面零錯誤。

本次以12月排單等四附件驗證，精簡Word為5頁，逐頁檢視字體、表格及圖表。另檢查中英提示詞保留數字限制、應用語法，及既有v448無來源檔部分的測試（缺DPO來源的項目略過）。
