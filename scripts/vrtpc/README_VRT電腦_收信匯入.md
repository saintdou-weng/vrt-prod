# VRT 公司電腦：生產郵件附件自動收、自動匯入 PROD（2026-12-21）

Paul 12/21 決定：公司那台 ERP 電腦（DESKTOP-BKU0B70）專門自動下載生產郵件附件、定時匯入 PROD（排程都是**週一到週五**，
週六日不開機；週六的信和 Telegram 檔，週一第一次會從上次收到的地方接著收、接著匯入，不重複），
每次匯完發一則通知，有缺就提醒。**這台不分類郵件**；分類留在筆電 pw（GPT 管）。Telegram 收檔照舊。

## 流程（不用 AI、不用 Chrome）
1. **10:10、14:10 收信**（`vrtpc-prod-mail.ps1 -Mode Collect`）：Outlook 讀新信（含所有子資料夾，
   因為筆電分類後信會被移到資料夾），只挑生產資料夾或主旨像生產報表的信，下載 xls/xlsx/xlsm/csv/pdf 附件，
   用 `prod-collector-upload.ps1` 送 PROD 雲端收件匣（狀態 pending）。不搬信、不刪信、不寄信。
   同一封信、同一個檔案（訊息 ID＋檔名＋SHA-256）只送一次；送失敗的下次自動重送，最多 5 次。
2. **10:30、14:30 匯入**（`vrtpc-prod-import.ps1`，12/21 起主力在這台）：跑和 GitHub 同一支 `scripts/prod-inbox-import.mjs`，
   把收件匣檔案解析、寫進雲端、讀回核對；每次先抓 vrt-prod main 最新版、自我檢查過了才換新。
   GitHub 的同一個匯入改成 11:45、15:45 備援（GitHub 定時常晚幾小時或不跑），只撿還沒匯入的檔，不重複。
   認不出、日期不對、會讓資料變少的檔案標成 **待確認（review）**，不會卡住其他檔案。
3. **10:55、14:55 通知**（`-Mode Report`）：查這批檔案在雲端的狀態＋車縫/裁剪/QC 最新日期，發一則 Telegram：
   ✅ 已匯入幾檔（哪些模組）、🟡 待確認哪些、⏳ 雲端還沒匯入、🔴 上傳失敗、📅 雲端最新日期、⚠️ 缺資料。
   沒有新檔也沒有問題就不發；只有缺資料時，一天只在早上那次提醒。

## 安裝（在這台電腦上做，一次就好）
1. 建資料夾 `C:\VRT\prod-mail`，放這 4 個檔（從 vrt-prod main 取得）：
   `scripts/vrtpc/vrtpc-prod-mail.ps1`、`scripts/vrtpc/vrtpc-config.json`、`scripts/prod-collector-upload.ps1`、
   `scripts/data_freshness_holidays.json`。安裝程式 `scripts/vrtpc/vrtpc-install.ps1` 也放進去。
2. 設 **使用者** 環境變數（不寫進檔案、不進 GitHub、不貼到聊天）：
   - `VRT_GAS_URL`：PROD 平台 GAS `/exec` 網址（和 GitHub Secret 同一個）。
   - `VRT_INBOX_UPLOAD_KEY`：上傳專用金鑰，要和 Apps Script 屬性 `INBOX_UPLOAD_KEY` 相同（只能上傳附件，不能改雲端資料）。
   - `VRT_TG_BOT_TOKEN`、`VRT_TG_CHAT_ID`：發通知用，沿用原本 PROD 群組的 bot 和群組。
   - `VRT_INBOX_WRITER_KEY`：匯入寫入金鑰，要和 Apps Script 屬性 `INBOX_WRITER_KEY`、GitHub Secret 三個完全相同（前後不能有空白或換行）。
   - 另外要裝 Node.js 22 以上：`winget install OpenJS.NodeJS.LTS`，裝完重開 PowerShell，`node -v` 要 v22 以上。
   - 把 `scripts/vrtpc/vrtpc-prod-import.ps1` 也放進 `C:\VRT\prod-mail`。先跑 `... vrtpc-prod-import.ps1 -CheckOnly`：
     要看到 `CHECK OK: ready for import`；看到「金鑰被雲端拒絕」就是三個地方的金鑰不一樣。
3. Outlook 要先登入公司信箱（Paul 說有人可以登入）。登入後跑：
   `powershell -ExecutionPolicy Bypass -File C:\VRT\prod-mail\vrtpc-prod-mail.ps1 -Mode Check`
   要看到信箱名稱、生產資料夾清單、收件匣最新一封信的時間。
4. 先試跑不上傳：`... -Mode Collect -DryRun -SinceDate 2026-12-16`，看下載了哪些檔（`C:\VRT\prod-mail\data\attachments`）。
5. 確認無誤再正式跑一次：`... -Mode Collect -SinceDate 2026-12-16`，等 10:30/14:30 匯入後 `... -Mode Report`。
6. 登記排程：`powershell -ExecutionPolicy Bypass -File C:\VRT\prod-mail\vrtpc-install.ps1`
   （加 `\VRT\VRT PROD Telegram 收檔`、`收信`、`匯入`、`匯入通知`，週一到週五；不動 ERP/BEST 等既有排程）。
   移除：`vrtpc-install.ps1 -Uninstall`（檔案和台帳保留）。

## Telegram 收檔（12/21 加入，同一個收件匣、同一則通知）
- `vrtpc-telegram.py` 用 **Paul 自己的 Telegram 帳號** 在背景收生產群組（`vrtpc-config.json` 的 `telegram.chatIds`／`chatTitles`）的檔案，
  不用開 Telegram 視窗。排程 10:05、14:05（在郵件收信前）。
- 每個新檔只從正面表情（讚、加油、收到、感謝這類）隨機按一個；Paul 已按過、或 Paul 自己傳的檔不按。
- 雲端已有同指紋（GAS 的機器人已收）的檔不再上傳；超過 15 MB 的檔存在 `C:\VRT\prod-mail\data\telegram`，通知列為「大檔待人工」
  （雲端收件匣單檔上限 15 MB）。機器人本身只能收 20 MB 以下、也不能用 Paul 的名義按表情，所以主力是帳號。
- 安裝：`pip install telethon`；到 my.telegram.org 建一個 App 拿 api_id、api_hash，設使用者環境變數 `VRT_TG_API_ID`、`VRT_TG_API_HASH`；
  在這台電腦跑一次 `python C:\VRT\prod-mail\vrtpc-telegram.py --login`，**Paul 本人**輸入手機收到的登入碼（有兩步驟密碼也要輸入）。
  登入檔只存在 `C:\VRT\prod-mail\tg\`，不上傳、不進 GitHub、不給別人。之後重跑 `vrtpc-install.ps1` 就會加上 `\VRT\VRT PROD Telegram 收檔`。
- 試跑：`python vrtpc-telegram.py --dry-run --since 2026-12-16`（只下載，不上傳、不按表情）。
- 筆電上 GPT 的 Telegram 收檔，等這台實測成功後才停。

## 注意
- 如果公司信箱是 POP3：兩台電腦各自收信時，伺服器要設「在伺服器保留副本」，否則筆電或這台會收不到。
  Exchange/IMAP 則兩台看到同一份資料夾，這台會跟著筆電分好的資料夾讀。
- Outlook 跳「有程式要存取電子郵件」的視窗，通常是防毒過期；更新 Windows Defender 後就不會跳。
  程式只讀主旨、收信時間、附件，不讀寄件人地址和內文。
- 生產資料夾名稱和主旨關鍵字在 `vrtpc-config.json`，要加減直接改這個檔。
- 筆電 pw 的附件下載和 PROD 匯入，要等這台實測成功後才請 GPT 停掉（避免重複）。筆電的程式、排程、台帳都保留不刪。
- `localImportFallback` 保持 false：12/21 起匯入已經是這台的固定排程（`VRT PROD 匯入`），不需要通知時再補跑。

## 現在擋住的地方（12/21）
- Apps Script 要設好 `INBOX_UPLOAD_KEY`（上傳金鑰）和正確的 `INBOX_WRITER_KEY`（共用台帳第 14 項，GPT），
  否則上傳或匯入會失敗，資料不會被改動。
- GitHub 的匯入排程 12/21 10:30 沒有被觸發（執行次數 0），11:15 斷線檢查 12/20、12/21 也沒跑 → 主力改由這台電腦觸發。
- 12/21 Paul 同意：`inbox-content-policy.json` 改成 daily-modules-only，只開車縫、裁剪、QC 正式寫入；
  排單、布料、成品、PO 等其他檔仍標待確認（MODULE_NOT_ENABLED_YET），不會寫進雲端。

## 2026-12-25 收信摘要改由 PROD 機器人私訊 Paul
- 匯入通知（10:55、14:55）每次有新檔就發一則：幾封信＋每封主旨、檔名按 🧵車縫／✂️裁剪／🔍QC／📄其他分列（最多列 10 個檔名）、匯入結果、雲端最新日期。
- 由 PROD 雲端 Apps Script 新動作 `inboxPcReport` 代發（第 57 版），這台用原本的 `VRT_INBOX_UPLOAD_KEY` 證明身分，不放機器人資料。
- 私訊對象：Paul 自己的 Telegram 數字 id（`vrtpc-telegram.py` 每次跑會寫 `data\tg-me.json`），雲端第一次收到就固定在指令碼屬性 `PC_REPORT_CHAT_ID`，之後不能改成別人或群組。
- 安裝程式會自己找真的 Python，沒有就用 winget 裝 Python 3.12（這個使用者底下）並 `pip install telethon`，Telegram 排程用 pythonw（不跳黑視窗）。
