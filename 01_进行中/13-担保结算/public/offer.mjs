// 发单表单和服务端使用同一个读数方法。只给出原话中的数字，不覆盖手填值。
export function count(v) {
  if (/^\d+$/.test(v)) return Number(v);
  const digit=c=>'零一二三四五六七八九'.indexOf(c?.replace('两','二').replace('〇','零'));
  if (!v || !/^(?:[一二两三四五六七八九]?十)?[零〇一二两三四五六七八九]?$/.test(v)) return NaN;
  if (v.includes('十')) {
    const [t,u]=v.split('十');
    return (t?digit(t):1)*10+(u?digit(u):0);
  }
  return digit(v);
}

// 与冻结接口共用。没有明确单位不猜金额，纠正后的上限仍须本人确认。
export function offerFromTitle(title){
  const s=String(title||'').normalize('NFKC').replace(/\s+/g,'');
  const invalid=error=>({error});
  if(/转账|付款|红包|支付宝|现金|人民币|微信|[¥￥$]|[0-9一二三四五六七八九十两]元|(?:\d[ -]*){7,}/.test(s))return invalid('只用虚拟积分，请勿写联系方式或真实支付信息。');
  const hits=[...s.matchAll(/([+\-负]?[0-9零〇两一二三四五六七八九十百千点.]+)(?:个)?(?:虚拟)?积分/g)];
  if(!hits.length)return {};
  let last=0,cents,ceiling=false;
  for(const m of hits){
    const before=s.slice(last,m.index);
    if(/(?:不是|不给|取消|至少|超过了|另外|再给|加上|减去|别给|不要)$/.test(before))return invalid('请删去不采用的数字，只保留最终积分。');
    if(last&&!/(?:改成|改为|调到|还是|换成|更正为|最后给|最终|只给)(?:给|最多|不超过|上限)?$/.test(before))return invalid('有多处积分，改口请用“改成”说明，不能拆分或相加。');
    const parts=m[1].split(/[.点]/);
    const dec=(parts[1]||'').replace(/[零〇两一二三四五六七八九]/g,c=>String(count(c)));
    const total=count(parts[0])*100+Number(dec.padEnd(2,'0'));
    if(!Number.isInteger(total)||total<1||total>5000||parts.length>2||parts.length===2&&!/^\d{1,2}$/.test(dec))return invalid('每单只能填 0.01 到 50.00 虚拟积分，最多两位小数。');
    ceiling=/(?:上限|最多|不超过|至多|封顶|预算)(?:给|为|是)?$/.test(before);
    cents=total;
    last=m.index+m[0].length;
  }
  const rest=s.slice(last);
  if(/(?:不要了|作废|取消|或|改|换|再加|不对|以上|不够)/.test(rest))return invalid('请保留一个完整的最终积分数。');
  return {cents,ceiling:ceiling||/^(?:以内|封顶|以下)/.test(rest)};
}
export function validateOffer(offer,cents){
  if(offer.error)return offer.error;
  if(offer.cents&&(offer.ceiling?cents>offer.cents:cents!==offer.cents))return offer.ceiling?
    '手填积分高于原话的上限，请先核对。':'互助内容与手填积分不一致，请先核对。';
  return '';
}
