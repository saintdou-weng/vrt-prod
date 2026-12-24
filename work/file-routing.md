# 檔名 → 分類規則（Paul 12/24 定）

雲端收件匣（Telegram、Outlook、公司電腦上傳）和網頁「⇧ 智慧匯入」都照這張表看**檔名**分類，由上往下，先對到的算。
程式位置：`AppsScript/inbox_block.gs` 的 INBOX_ROUTES（雲端）、`vrt-smart-import-v1.js` 的 ROUTES（網頁）。
`tests/file-name-routing.test.cjs` 用真檔名檢查兩邊一致；改表要一起改這三個地方。

| 檔名裡有 | 進哪裡 | 例子 |
|---|---|---|
| 款式＋照片（style / 款式 + photo / picture / pic / 照片 / 圖片）、IE weekly | IE／SMV | VRT_款式照片與SMV_OBD追蹤表、VRT_Style_Photos_PROD |
| 布料或輔料＋照片（fabric / accessory / trim / 布料 / 布倉 / 輔料 + 照片） | 布料庫存 Fabric Stock | VRT_布料輔料_照片追蹤表_布倉、ACESSORY PICs |
| 機台、零件、機針、瑕疵＋照片 | 機修零件 Spare Part | VRT_機台零件機針QC瑕疵_照片追蹤表 |
| Daily needle、needle change、換針、spare part、換件 | 機修零件 Spare Part | Daily Needles Change Report |
| OBD、SMV update、IE weekly、approved、time study、line balancing | IE／SMV | Pending-OBD-1418B、VRT_IE_Weekly_SMV_Update_Report |
| 只有 SMV／SAM／工時 | SMV 管理（新款估算） | |
| Fabric stock、fabric warehouse | 布料庫存 Fabric Stock | Fabric Stock Update |
| Production plan | 排單產能 | Production Plan From July 2026 |
| Cutting report／output／eff、daily cutting | 裁剪 | Daily Output Eff% Cutting Report |
| Daily output、garment、apron | 車縫 | Daily Output Garment Report |
| Purchase order、PO＋5 碼以上號碼 | PO 交期 | Purchase Orders Medicine |
| 都對不到 | 未分類：在「☁ 待匯入」選它該去的頁（不再預設成你正在看的那頁） | |

網頁直接匯入照片表時，會打開照片匯入，再依每一列的料號放類別：輔料料號（D＋3 字母＋4 數字，如 DLBC0489）→ 輔料；TCF… → 布料；VRT-AMCH-… → 機台。
