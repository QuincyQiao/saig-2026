// Allow only reviewed, meaning-preserving edits. Never trust generated facts or HTML.
const phrases = {
  zh: [
    ['请向前台确认', '具体安排请以当天前台确认为准'],
    ['可先免费寄存行李', '可以先把行李免费寄存在前台'],
    ['可选热干面', '您可以尝尝热干面'],
    ['选择免费 Wi-Fi', '请先连接免费 Wi-Fi'],
    ['请联系前台', '请联系前台寻求帮助'],
    ['巴公房子顺着街角的地形建成', '顺着街角的地形，巴公房子建成了'],
    ['这里曾是汉口的高档公寓楼', '当年的巴公房子是汉口的高档公寓楼'],
    ['请向前台咨询', '您可以向前台咨询'],
  ],
  en: [
    ['Please confirm with the front desk', 'Please check with reception for today’s arrangements'],
    ['You can **check in from', 'You’re welcome to **check in from'],
    ['If you arrive early', 'Arriving early? If so'],
    ['Breakfast runs from', 'Breakfast is served from'],
    ['Select **`Bagong_Guest`**', 'Choose **`Bagong_Guest`**'],
    ['please contact the front desk', 'please ask reception for help'],
    [
      'Once a luxury apartment building in Hankou, it now houses',
      'Formerly a luxury apartment building in Hankou, it’s now home to',
    ],
    ['Please ask reception', 'Feel free to ask the front desk'],
    ['You can leave your', 'You’re welcome to leave your'],
  ],
};

// The online editor may opt into an approved wording without adding new claims.
export function verifiedPhrasing(text,lang,proposal) {
  for(const [source,replacement] of phrases[lang]){
    if(proposal.includes(replacement))text=text.replace(source,replacement);
  }
  return text;
}

export async function polish(result, env = process.env, request = fetch) {
  const { SAIG_AI_BASE_URL: base, SAIG_AI_API_KEY: key, SAIG_AI_MODEL: model } = env;
  if (!base || !key || !model || !result.matched || result.category === 'service') return result;
  const edits = phrases[result.lang].filter(([before]) => result.answer.includes(before));
  if (!edits.length) return result;
  try {
    const url = new URL(base);
    if (
      url.username || url.password || url.search || url.hash ||
      (url.protocol !== 'https:' &&
        !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))
    ) return result;
    if (!url.pathname.endsWith('/chat/completions')) {
      url.pathname = url.pathname.replace(/\/+$/, '') + '/chat/completions';
    }
    const response = await request(url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(1250),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 64,
        messages: [
          {
            role: 'system',
            content:
              'Polish the hotel answer in its original language. Select only natural, meaning-preserving replacement pairs from edits. Return just a JSON array of zero-based indices to apply, e.g. [0,1]. No free text.',
          },
          { role: 'user', content: JSON.stringify({ language: result.lang, answer: result.answer, edits }) },
        ],
      }),
    });
    if (!response.ok) return result;
    const selected = JSON.parse((await response.json()).choices[0].message.content);
    if (
      !Array.isArray(selected) || !selected.length || selected.length > edits.length ||
      !selected.every((n) => Number.isInteger(n) && edits[n])
    ) return result;
    let answer = result.answer;
    for (const i of new Set(selected)) answer = answer.replaceAll(...edits[i]);
    return { ...result, answer, [result.lang === 'en' ? 'answerEn' : 'answerZh']: answer, polished: true };
  } catch {
    return result;
  }
}
