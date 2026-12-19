export function cleanPhrase(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .trim();
}

export function normalizeKeywords(raw) {
  if (Array.isArray(raw)) {
    return raw.map((k) => cleanPhrase(k)).filter(Boolean).slice(0, 3);
  }
  return String(raw || '')
    .split(/[、,，;；\s/|]+/u)
    .map((k) => cleanPhrase(k))
    .filter(Boolean)
    .slice(0, 3);
}

/**
 * Evaluate how faithfully a letter (including user-edited text) retains the user's original answers.
 */
export function evaluateFidelity(letterText, answers = {}) {
  const full = String(letterText || '');
  const keywords = normalizeKeywords(answers.step3_keywords);

  const items = [
    {
      id: 'anchor-moment',
      stepKey: 'step1_moment',
      stepLabel: '步骤 1 · 此刻坐标与心情',
      originalPhrase: cleanPhrase(answers.step1_moment),
    },
    {
      id: 'anchor-small',
      stepKey: 'step2_smallThing',
      stepLabel: '步骤 2 · 最想记住的小事',
      originalPhrase: cleanPhrase(answers.step2_smallThing),
    },
    ...keywords.map((kw, idx) => ({
      id: `anchor-kw-${idx + 1}`,
      stepKey: 'step3_keywords',
      stepLabel: `步骤 3 · 关键词 #${idx + 1}`,
      originalPhrase: kw,
    })),
    {
      id: 'anchor-question',
      stepKey: 'step4_question',
      stepLabel: '步骤 4 · 十年后最想确认的事',
      originalPhrase: cleanPhrase(answers.step4_question),
    },
  ].filter((item) => item.originalPhrase.length > 0);

  const anchors = items.map(item => {
    const exactMatch = full.includes(item.originalPhrase);
    return {
      ...item,
      exactMatch,
      retentionPercent: exactMatch ? 100 : 0,
      status: exactMatch ? '逐字保留' : '已改写或删去，请核对',
    };
  });
  const exactCount = anchors.filter(a => a.exactMatch).length;
  const fidelityScore = items.length ? Math.round(100 * exactCount / items.length) : 0;
  return {
    totalAnchors: anchors.length,
    exactCount,
    fidelityScore,
    summary: items.length ? `逐字保留 ${exactCount}/${items.length} 处原话与关键词` : '没有可核对的原话',
    anchors,
  };
}
