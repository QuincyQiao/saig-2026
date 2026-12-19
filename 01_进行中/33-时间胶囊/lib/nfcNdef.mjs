/**
 * NFC Forum NDEF URI Record & NTAG215 TLV payload builder.
 * Zero dependencies. Produces compliant NDEF binary TLV hex, Web NFC JSON, and capacity diagnostics.
 */

const URI_PREFIX_TABLE = [
  { code: 0x01, prefix: 'http://www.' },
  { code: 0x02, prefix: 'https://www.' },
  { code: 0x03, prefix: 'http://' },
  { code: 0x04, prefix: 'https://' },
];

const NTAG215_USER_MEMORY_BYTES = 504;

function toHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
}

/**
 * Build a compliant NFC Forum Well-Known URI NDEF message + NTAG215 TLV envelope.
 */
export function buildNfcNdefPackage(url, meta = {}) {
  const normalizedUrl = String(url).trim();
  let prefixCode = 0x00;
  let bodyStr = normalizedUrl;

  for (const entry of URI_PREFIX_TABLE) {
    if (normalizedUrl.startsWith(entry.prefix)) {
      prefixCode = entry.code;
      bodyStr = normalizedUrl.slice(entry.prefix.length);
      break;
    }
  }

  const bodyBytes = Array.from(new TextEncoder().encode(bodyStr));
  const payload = [prefixCode, ...bodyBytes];
  const typeBytes = [0x55]; // 'U' (URI Well-Known Type)

  const isShortRecord = payload.length <= 255;
  // MB=1 (0x80) | ME=1 (0x40) | CF=0 | SR=(0x10 if short) | IL=0 | TNF=0x01 (NFC Forum Well-Known)
  const headerByte = 0x80 | 0x40 | (isShortRecord ? 0x10 : 0x00) | 0x01;

  const ndefMessage = [headerByte, typeBytes.length];
  if (isShortRecord) {
    ndefMessage.push(payload.length);
  } else {
    ndefMessage.push(
      (payload.length >>> 24) & 0xff,
      (payload.length >>> 16) & 0xff,
      (payload.length >>> 8) & 0xff,
      payload.length & 0xff
    );
  }
  ndefMessage.push(...typeBytes, ...payload);

  // NTAG215 Type 2 Tag TLV wrapping: 0x03 (NDEF Message TLV) + Length + Value + 0xFE (Terminator TLV)
  const tlv = [0x03];
  if (ndefMessage.length < 0xff) {
    tlv.push(ndefMessage.length);
  } else {
    tlv.push(0xff, (ndefMessage.length >>> 8) & 0xff, ndefMessage.length & 0xff);
  }
  tlv.push(...ndefMessage, 0xfe);

  const webNfcJson = {
    standard: 'NFC Forum NDEF Well-Known URI Record',
    chipTarget: 'NTAG215 (ISO/IEC 14443-A, 504 bytes usable)',
    capsuleId: meta.capsuleId || null,
    sealYear: meta.sealYear || 2026,
    unlockYear: meta.unlockYear || 2036,
    records: [
      {
        recordType: 'url',
        data: normalizedUrl,
      },
    ],
    writeInstructions: [
      '使用支持 NFC 写入的手机打开 NFC Tools / NXP TagWriter（或 Android Chrome Web NFC）',
      '选择「写入 -> 添加记录 -> URL/URI」，粘贴下方专属胶囊链接',
      '将手机背部 NFC 感应区贴近空白 NTAG215 纪念卡片，按提示写入后重新读卡核对链接',
      '卡片内仅存专属链接，不写入正文、口令或本人凭证',
    ],
  };

  return {
    url: normalizedUrl,
    chipModel: 'NTAG215',
    uriPrefixCode: `0x${prefixCode.toString(16).toUpperCase().padStart(2, '0')}`,
    ndefBytesLength: ndefMessage.length,
    tlvBytesLength: tlv.length,
    ntag215CapacityBytes: NTAG215_USER_MEMORY_BYTES,
    fitsNtag215: tlv.length <= NTAG215_USER_MEMORY_BYTES,
    utilizationPercent: Number(((tlv.length / NTAG215_USER_MEMORY_BYTES) * 100).toFixed(1)),
    ndefHex: toHex(ndefMessage),
    tlvHex: toHex(tlv),
    webNfcJson,
  };
}
