// Browser and server share one fail-closed document check. Never echo matching text or field names.
export const PRIVACY_ALERT = Object.freeze({
  titleZh: '请保护好您的证件信息',
  titleEn: 'Please keep your ID details private',
  zh:
    '为保护您的隐私，这次输入已拦截，未保存。请勿发送身份证、护照、签证、通行证或银行卡信息及照片。如需核验，请携带证件原件到一楼前台，谢谢。',
  en:
    'For your privacy, this message was blocked and was not saved. Please keep ID, passport, visa, travel permit and bank card details and photos out of chat. Our first-floor front desk can check your original document in person.',
  actionZh: '请携带证件原件到一楼前台核验。',
  actionEn: 'Please bring your original document to the front desk.',
});

const doc =
  /[签簽][证證]|[银銀]行卡|信用卡|借[记記]卡|卡[号號]|visa\b|(?:bank|credit|debit|payment)\s*card|card\s*(?:number|no\.)|driver.?s?\s*licen[sc]e|身[份分][证證]|[护護]照|[证證]件|通行[证證]|台胞[证證]|回[乡鄉][证證]|居住[证證]|[户戶]口|[驾駕]照|passport|\bid\b|idcard|idnumber|identity|identification|travel\s*(?:document|permit)|home return permit|entry permit|\bpermit\b|hkid|taiwan compatriot/i;
const transmit =
  /上传|上傳|发送|發送|发给|发你|发来|发一下|怎么发|能发|发哪|发个|发一张|发张|发下|能传|能发|上交|给你看|给您看|给您发|傳給|给你发|传给|传你|拍|照片|圖片|图片|证件照|證件照|扫描|相片|复印|正反面|正面|背面|影印|证照|证件图|首页|附件|电子版|提交|录入|填入|输入|登记一下|upload|send|submit|attach|share|scan|email|picture|photo|image|snapshot|selfie|copy|paste|screenshot|provide.*number/i;
const sensitiveKey =
  /(?:visa|bankcard|creditcard|debitcard|cardnumber|cardno|签证|银行卡|卡号|passport|identity|document|idfront|idback|idscan|idpic|permitnumber|travelpass|证照|居住证|港澳证|台证|travelpermit|permitno|idcard|idnum|idno|idphoto|governmentid|nationalid|citizenid|realname|photo|image|attachment|upload|file|base64|scan|证件|護照|护照|身份证|通行证|台胞证|回乡证|照片|图片|附件|^id$)/i;
const normalize = (value) => String(value ?? '').normalize('NFKC').replace(/[\p{Cf}\p{Mn}]/gu, '');
const blocked = (category) => ({
  blocked: true,
  category,
  reasons: [PRIVACY_ALERT.titleZh],
  sanitizedText: '',
  fieldHit: null,
  alert: PRIVACY_ALERT,
});

// "Can I pay with Visa?" asks which payment methods are accepted, not for card details.
// Remove card brand names only when no number, transmission or document wording is present.
const cardBrand = /\bvisa\b|master\s*card|union\s*pay|\b(?:credit|debit|bank)\s*cards?\b|信用卡|银行卡|借记卡|外卡/i;
const cardBrands = new RegExp(cardBrand.source, 'gi');
const payVerb = /\b(?:pay|paying|payment|accept|accepted|accepts|take|takes|use)\b|刷|支付|付款|付钱|结账|买单|能用|可以用|收不收|收吗/i;
function paymentQuestion(text) {
  if (!cardBrand.test(text) || !payVerb.test(text)) return false;
  // Visa is also a travel document. Only treat a bare brand as a payment
  // question when the phrasing actually identifies the payment method.
  if (/\bvisa\b/i.test(text) &&
      (!/\b(?:visa\s+cards?|pay(?:ing)?\s+(?:by|with)\s+(?:my\s+)?visa|(?:accepts?|takes?)\s+visa|visa\s+accepted)\b|刷\s*visa|visa\s*(?:支付|付款|卡)/i.test(text) ||
       /\b(?:travel|tourist|entry|immigration|check[- ]?in|passport|permit|border|enter|country|china|invitation)\b|入境|出境|入住|旅行/i.test(text))) return false;
  return !/\d|number|\bno\.|号|签证|簽證|details?|security code|cvv|cvc|\bpin\b|expir|密码|有效期|验证码|卡面|卡片信息/i.test(text) &&
    !transmit.test(text) && !doc.test(text.replace(cardBrands, ' '));
}

export function inspectPrivacyText(raw, strict = false) {
  const original = normalize(raw);
  const text = paymentQuestion(original) ? original.replace(cardBrands, ' card ') : original;
  const compact = text.replace(/[\s\p{P}\p{S}]/gu, '');
  if (
    /data\s*:(?:image|application)|;\s*base64|\/9j\/|iVBORw0KGgo|[a-z0-9+/]{96,}|\.(?:png|jpe?g|heic|webp|pdf)\b/i
      .test(text)
  ) {
    return blocked('doc_upload_intent');
  }
  const mentioned = doc.test(text) || doc.test(compact);
  if (strict && (mentioned || (/documents?|证照|證照/i.test(text) && transmit.test(text)) ||
      /(?:^|[^a-z0-9])[a-z]{1,3}\d{4,5}[a-z](?![a-z0-9])/i.test(text) || /visa|idphoto|idscan|photoid|idproof|sendid|uploadid|debitcard|creditcard|bankcard|证照|港澳证|台证/i.test(compact))) {
    return blocked('document_request');
  }
  if (/[签簽][证證]|银行卡|信用卡|借记卡|卡号|\bvisa\b|(?:bank|credit|debit)card/i.test(compact) ||
      /\bvisa\b|(?:bank|credit|debit)\s*card|photo\s*id|id\s*(?:scan|photo)/i.test(text)) return blocked('document_request');
  if (
    /证件号(?:码)?[为是:]|护照号(?:码)?[为是:]|身份证号(?:码)?[为是:]|通行证号(?:码)?[为是:]|(?:passport|id|permit)\s*(?:number|no\.?)\s*[:#]/i
      .test(text)
  ) {
    return blocked('passport');
  }
  if (mentioned && (transmit.test(text) || transmit.test(compact))) return blocked('doc_upload_intent');
  if (/\d{14}[\dX]/i.test(compact)) return blocked('cn_id');

  // Common pure-number permits, alphanumeric passports and machine-readable lines.
  // Strip separators within a number, but do not join ordinary times like 07:00–10:00.
  const code = text.replace(/(?<![a-z0-9:])(?:[01]?\d|2[0-3]):[0-5]\d(?![\d:])/gi, 'time')
    .replace(/[\s\p{P}\p{S}]/gu, '');
  if (
    /\d{7}|[a-z]\d{6}|[〇零一二三四五六七八九]{8}/i.test(code) ||
    /P<[A-Z]{3}/i.test(text) ||
    (mentioned &&
      (/\d{3}|[a-z]\d|\d[a-z]/i.test(compact) ||
        /(?:我的|本人).{0,8}(?:证件号|身份证号|护照号|通行证号)(?:是|为|:)/.test(text))) ||
    text.split(/[^a-z0-9-]+/i).some((part) => {
      const token = part.replaceAll('-', '');
      return !/^saig2026$/i.test(token) && /^[a-z\d]{8,12}$/i.test(token) && /(?:\d.*){4}/.test(token) &&
        /[a-z]/i.test(token);
    })
  ) return blocked('passport');

  return { blocked: false, category: null, reasons: [], sanitizedText: String(raw ?? ''), alert: null };
}

export function inspectPrivacyPayload(payload, strict = false) {
  const stack = [payload];
  while (stack.length) {
    const node = stack.pop();
    if (node && typeof node === 'object') {
      for (const [key, value] of Object.entries(node)) {
        if (sensitiveKey.test(normalize(key).replace(/[\s\p{P}]/gu, '')) || inspectPrivacyText(key, strict).blocked) {
          return blocked('document_field');
        }
        stack.push(value);
      }
    } else {
      const result = inspectPrivacyText(node, strict);
      if (result.blocked) return result;
    }
  }
  return inspectPrivacyText('');
}

// The browser can show this verdict without transmitting the rejected input.
export function privacyVerdict() {
  return {
    ok: true, blocked: true, decision: 'REDLINE_BLOCKED',
    verdict_label: '隐私拦截 / Privacy block', confidence: 0, confidence_available: false,
    reasoning: '此类信息仅限当面核验 / In-person verification only',
    evidence: ['证件、支付信息或附件 / Document, payment details or attachment'],
    risk_flags: ['privacy_redline'], suggested_action: PRIVACY_ALERT.actionZh + ' ' + PRIVACY_ALERT.actionEn,
    ticket_priority: null, assigned_team: null, sla: null,
    auto_executed: false, needs_human_review: true,
    model_source: 'local-reasoning-engine', latency_ms: 0,
    alert: PRIVACY_ALERT, answer: PRIVACY_ALERT.zh + '\n' + PRIVACY_ALERT.en,
  };
}

// Keep operational details such as quantities and times, remove contact details and names.
export function redactNote(value) {
  return value.normalize('NFKC')
    .replace(/[^\s@]+@[^\s@]+|https?:\/\/\S+/gi, '…')
    .replace(/(?:我叫(?!车|出租|一辆)|姓名[是:]?|名字是)\s*[\p{Script=Han}a-z]{1,12}|(?:my name is|name:)\s+[a-z]+(?: [a-z]+)?/giu, '…')
    .replace(/(?:微信|\bwechat\b|\bphone\b|\btel\b|电话)\s*[:号]?\s*[\w.+-]+/gi, '…')
    .replace(/(?:\d[ -]?){5,}/g, '…');
}
