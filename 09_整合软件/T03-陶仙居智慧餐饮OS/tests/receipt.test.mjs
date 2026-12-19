import test from 'node:test';
import assert from 'node:assert/strict';
import {lines} from '../public/scan/local.mjs';

test('采购单只保留有数量、行金额且可核对的项目，不带联系方式、不重复计算合计',()=>{
  const src='品名 数量 单价 金额\n五 花 肉 20 斤 21.00 420.00\n鸡蛋 2 斤 12.50元\n合计 432.50 元\n联系方式 138 0000 0000\n抹零 2.5元\n实付430元';
  assert.equal(lines(src,'ledger'),'进了五花肉20斤花了420.00元，进了鸡蛋2斤花了12.50元');
  assert.equal(lines('五花肉20斤21.00 399.00\n豆腐 2斤\n青菜 5 元\n退货10斤20元\n小计 10盒100元','ledger'),'');
  assert.equal(lines('五花肉“20斤“400元','ledger'),'进了五花肉20斤花了400元');
  assert.equal(lines('大米 ２ 袋 ￥１９．５０','ledger'),'进了大米2袋花了19.50元');
});
