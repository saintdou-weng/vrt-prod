// 主輔料 PO 參考：OCR 文字拆欄位（假資料，不含真實供應商／價格）
const assert = require('assert');
const P = require('../vrt-po-ref-v1.js');
const t = `Purchase Order
From: Example Garments Co., Ltd
Order No.: 123456
No.
ERP
Code
To: SAMPLE TRIM SUPPLY CO.,LTD
Attn: Ms.A
Date: 03-Jan-2027
Delivery Date: 10-Jan-2027
Order Quantity
Unit Price (US$)
Amount (US$)
1 DXXX0001
TEST BUTTON 4H
2 DXXX0002 Tape A DXXX0003 Tape B
1,000.00
200.00
100.00
$0.0500 $
50.00
$
1.2500 $
250.00
$
2.0000 $
200.00
Note: CUST-1,CUST-2
Approved By
DXXX0001 9999 Pcs`;
const r = P.parse(t, 'PO#123456-Jan.pdf');
assert.strictEqual(r.poNo, '123456');
assert.strictEqual(r.date, '2027-01-03');
assert.strictEqual(r.delivery, '2027-01-10');
assert.strictEqual(r.supplier, 'SAMPLE TRIM SUPPLY CO.,LTD');
assert.deepStrictEqual(r.lines.map(l => l.code), ['DXXX0001', 'DXXX0002', 'DXXX0003']);
assert.deepStrictEqual(r.lines.map(l => l.qty), [1000, 200, 100]);
assert.strictEqual(r.total, 500);
assert.deepStrictEqual(r.refs, ['CUST-1', 'CUST-2']);
const f = P.parse(`VRT-FABRIC PUCHASING LIST
ERP Code
CAB12345WHITE
7.1OZ TEST
WHITE
10 Yds
0 Yds
10 Yds
500 Yds
0 Yds
490 Yds
505 Yds
CUST-9
099-27
STYLE1
TOTAL :`, 'PO#099-27-Jan.pdf', { fallbackDate: '2027-01-05T03:00:00Z' });
assert.strictEqual(f.kind, '主料');
assert.strictEqual(f.lines[0].qty, 505);
assert.strictEqual(f.date, '2027-01-05');
console.log('po-ref-parse: ok');
