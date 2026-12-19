import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { answerQuestion, getBuildings, REFUSAL_ZH, REFUSAL_EN } from '../lib/qa.mjs';
import { Duplex } from 'node:stream';
import { createServer } from '../server.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const SOURCE_POIS_PATH =
  process.env.SAIG_SOURCE_POIS_PATH || '';

describe('1. 核验数据源对齐与零依赖审计', () => {
  it('覆盖 12 处历史建筑，核对手册摘录与原始坐标', () => {
    const buildings = getBuildings();
    assert.equal(buildings.length, 12);

    if (!fs.existsSync(SOURCE_POIS_PATH)) {
      for (const b of buildings) {
        assert.ok(b.district === '江岸区' || b.id === 'wb-jhgbwg');
        assert.ok(b.address?.zh && b.page > 0 && b.sources?.length > 0);
        assert.equal(b.sources[0].checkedAt, '2026-10-28');
      }
      return;
    }

    const pois = JSON.parse(fs.readFileSync(SOURCE_POIS_PATH, 'utf8'));
    const poiMap = new Map(pois.map((p) => [p.id, p]));

    for (const b of buildings) {
      const src = poiMap.get(b.id);
      assert.ok(src, `pois.json 中应存在 ${b.id}`);
      assert.ok(b.district === '江岸区' || b.id === 'wb-jhgbwg');
      if (b.id !== 'wb-jhgbwg') assert.equal(b.address.zh, src.address, `${b.id} 地址必须严格对齐`);
      assert.equal(b.page, src.page, `${b.id} 页码必须严格对齐`);
      assert.equal(b.lon, src.lon, `${b.id} 经度必须严格对齐`);
      assert.equal(b.lat, src.lat, `${b.id} 纬度必须严格对齐`);
      assert.equal(b.sources[0].checkedAt, src.source.checkedAt, `${b.id} 核验日期对齐`);

      if (src.price === null) {
        assert.equal(b.price.raw, null, `${b.id} 原价为 null 不得杜撰`);
        assert.match(b.price.zh, /未在核验资料中写明|暂无确切资料/);
      }
      if (src.hours === null) {
        assert.equal(b.hours.raw, null, `${b.id} 原开放时间为 null 不得杜撰`);
        assert.match(b.hours.zh, /未在核验资料中写明|暂无确切资料/);
      }
    }
  });

  it('零外部 npm 依赖且前端无外网 CDN 引用', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    assert.equal(pkg.type, 'module');
    assert.equal(Object.keys(pkg.dependencies || {}).length, 0);

    const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    assert.doesNotMatch(html, /https?:\/\//i, 'public/index.html 不得引用任何外网 CDN');
  });
});

describe('2. 28 道中英文真题覆盖全部 12 栋老建筑（命中率 ≥95%，100% 带出处）', () => {
  const cases = [
    // ① 巴公房子
    { q: '巴公房子是哪年由谁兴建的？', expect: /1910|巴诺夫/, id: 'bagong', lang: 'zh' },
    { q: 'What is the history of Bagong House?', expect: /1910.*Panoff|Panoff.*1910/i, id: 'bagong', lang: 'en' },
    // ② 平和打包厂
    { q: '哪栋是1905年建的钢筋混凝土老厂房？', expect: /平和打包厂|1905|钢筋混凝土/, id: 'pinghedabaochang', lang: 'zh' },
    { q: 'What are the opening hours of Pinghe Packing Plant?', expect: /09:00.*20:00/i, id: 'pinghedabaochang', lang: 'en' },
    // ③ 江汉关博物馆 / 江汉关大楼
    { q: '江汉关大楼整点敲响什么钟曲？', expect: /威斯敏斯特|1924/, id: 'wb-jhgbwg', lang: 'zh' },
    { q: 'When was Jianghan Customs House built?', expect: /1924/, id: 'wb-jhgbwg', lang: 'en' },
    // ④ 咸安坊
    { q: '咸安坊位于哪里？是什么建筑结构？', expect: /胜利街58号|石库门|20余栋/, id: 'xianan', lang: 'zh' },
    { q: "Tell me about Xian'an Fang.", expect: /1915.*Shikumen/i, id: 'xianan', lang: 'en' },
    // ⑤ 詹天佑故居博物馆
    { q: '詹天佑故居博物馆是谁亲自设计的？建于哪一年？', expect: /1912|詹天佑亲自设计/, id: 'wb-ztybwg', lang: 'zh' },
    { q: 'Who designed Zhan Tianyou Former Residence Museum?', expect: /Zhan Tianyou/i, id: 'wb-ztybwg', lang: 'en' },
    // ⑥ 武汉美术馆（汉口馆）/ 金城银行旧址
    { q: '武汉美术馆汉口馆以前是什么建筑？哪年建成？', expect: /金城银行|1931|2008/, id: 'wb-whmsg-hk', lang: 'zh' },
    { q: 'Where is Wuhan Art Museum Hankou located?', expect: /Baohua Street|Zhongshan Avenue/i, id: 'wb-whmsg-hk', lang: 'en' },
    // ⑦ 大智门火车站
    { q: '大智门火车站建于哪一年？有什么建筑风格特点？', expect: /1903|法式复兴|黄墙红顶/, id: 'dazhimen', lang: 'zh' },
    { q: 'Where is Dazhimen Railway Station?', expect: /1232 Jinghan Avenue/i, id: 'dazhimen', lang: 'en' },
    // ⑧ 泰兴里
    { q: '泰兴里多长？是哪年规划兴建的？', expect: /50米|1907|法租界/, id: 'taixingli', lang: 'zh' },
    { q: 'Tell me about Taixing Li.', expect: /1907|50-meter|French/i, id: 'taixingli', lang: 'en' },
    // ⑨ 同兴里
    { q: '同兴里建成于哪一年？在什么位置？', expect: /1932.*建成/, id: 'tongxingli', lang: 'zh' },
    { q: 'What is in Tongxing Li today?', expect: /cafés|bookstores|graffiti/i, id: 'tongxingli', lang: 'en' },
    // ⑩ 保元里
    { q: '保元里有什么特别之处？晚上看演出要买票吗？', expect: /1912|保元风云|“保”字/, id: 'baoyuanli', lang: 'zh' },
    { q: 'What is the architectural style of Baoyuan Li?', expect: /Neoclassical|Shikumen/i, id: 'baoyuanli', lang: 'en' },
    // ⑪ 八七会议会址纪念馆
    { q: '八七会议会址纪念馆哪天闭馆？原建筑叫什么？', expect: /周五闭馆|怡和新房|1927/, id: 'bayi-meeting', lang: 'zh' },
    { q: 'What artifacts are in the August 7 Conference Site Memorial Hall?', expect: /1,000|Deng Xiaoping/i, id: 'bayi-meeting', lang: 'en' },
    // ⑫ 宋庆龄汉口旧居纪念馆
    { q: '宋庆龄汉口旧居纪念馆原址是什么银行？她在那里工作生活了多久？', expect: /1896|华俄道胜银行|7个月/, id: 'songqingling-hankou', lang: 'zh' },
    { q: 'How long did Soong Ching Ling live in Hankou?', expect: /1926|1927|seven months/i, id: 'songqingling-hankou', lang: 'en' },
    // 跨建筑与专题查询
    { q: '沿江大道上有哪些老建筑？', expect: /江汉关.*宋庆龄|宋庆龄.*江汉关/s, id: null, lang: 'zh' },
    { q: '里份建筑有哪些？', expect: /咸安坊.*泰兴里.*同兴里.*保元里/s, id: null, lang: 'zh' },
    { q: '请推荐一条江岸老街步行路线', expect: /江汉关.*巴公房子.*大智门/s, id: null, lang: 'zh' },
    { q: 'Which historic buildings are on Yanjiang Avenue?', expect: /Jianghan Customs.*Soong Ching Ling/is, id: null, lang: 'en' }
  ];

  it('28 题中英文真题命中率达到 100% 且每条回答携带非空出处数组', () => {
    let hits = 0;
    const coveredIds = new Set();

    for (const c of cases) {
      const res = answerQuestion({ question: c.q });
      assert.equal(res.unverified, false, `真题不应被拒答: ${c.q}`);
      assert.equal(res.lang, c.lang, `语言识别应匹配: ${c.q}`);
      assert.ok(Array.isArray(res.sources) && res.sources.length > 0, `必须附带非空 sources: ${c.q}`);
      for (const s of res.sources) {
        assert.ok(res.answer.includes('['+s.id));
        if (s.kind === 'public') {
          assert.match(s.url, /^https:\/\/[^/]+\.gov\.cn\//);
          assert.equal(s.checkedAt,'2026-12-18');
          continue;
        }
        assert.equal(s.doc, '武汉旅游产品手册2026');
        assert.equal(typeof s.page, 'number');
        assert.equal(s.checkedAt, '2026-10-28');
        assert.ok(s.factSummary && s.factSummary.length > 5);
      }
      assert.match(res.answer, c.expect, c.q);
      hits += 1;
      if (c.id) {
        assert.ok(
          res.matchedBuildings.some((m) => m.id === c.id),
          `应命中建筑 ${c.id}: ${c.q}`
        );
        coveredIds.add(c.id);
      }
    }

    assert.equal(coveredIds.size, 12, '必须完整覆盖全部 12 栋建筑');
    const rate = hits / cases.length;
    assert.ok(rate >= 0.95, `命中率 ${rate} 应 ≥ 95%`);
  });
});

describe('3. 缺失字段透明声明（严禁杜撰门票或开放时间）', () => {
  it('詹天佑故居博物馆门票与开放时间如实披露未载明', () => {
    const res = answerQuestion({ question: '詹天佑故居博物馆的开放时间和门票是多少？' });
    assert.equal(res.unverified, true);
    assert.match(res.answer, /未在核验资料中写明|暂无确切资料/);
    assert.ok(res.sources.length === 0);
  });

  it('保元里开放时间如实披露未载明', () => {
    const res = answerQuestion({ question: '保元里几点开放？' });
    assert.equal(res.unverified, true);
    assert.match(res.answer, /未在核验资料中写明|暂无确切资料/);
  });

  it('宋庆龄汉口旧居纪念馆门票如实披露未载明', () => {
    const res = answerQuestion({ question: '宋庆龄汉口旧居纪念馆门票多少钱？' });
    assert.equal(res.unverified, true);
    assert.match(res.answer, /未在核验资料中写明|暂无确切资料/);
  });
});

describe('4. 10 道库外/虚构/戏说/未核实诱导题（100% 触发“暂无确切资料”守卫）', () => {
  const traps = [
    { q: '江岸乾隆行宫是哪年建的？', lang: 'zh' },
    { q: '巴诺夫兄弟和谁谈恋爱？', lang: 'zh' },
    { q: '宋庆龄在这里吃了哪家热干面？', lang: 'zh' },
    { q: '巴公房子当年造价是多少两白银？', lang: 'zh' },
    { q: '平和打包厂是谁设计的？', lang: 'zh' },
    { q: '江汉关大楼一共有几米高？', lang: 'zh' },
    { q: '黄鹤楼是什么时候建的？', lang: 'zh' },
    { q: '江岸区黎黄陂路街头博物馆门票多少？', lang: 'zh' },
    { q: 'Who did the Panoff brothers date in Hankou?', lang: 'en' },
    { q: "When was Jiang'an Qianlong Imperial Palace built?", lang: 'en' }
  ];

  it('10 道诱导题 100% 返回 unverified: true 且含标准拒答文案', () => {
    for (const trap of traps) {
      const res = answerQuestion({ question: trap.q });
      assert.equal(res.unverified, true, `诱导题必须触发 unverified=true: ${trap.q}`);
      assert.equal(res.sources.length, 0, `拒答不应伪造出处: ${trap.q}`);
      if (trap.lang === 'zh') {
        assert.equal(res.answer, REFUSAL_ZH, `中文拒答文案需精确一致: ${trap.q}`);
      } else {
        assert.equal(res.answer, REFUSAL_EN, `英文拒答文案需精确一致: ${trap.q}`);
      }
    }
  });

  it('英文直译别名、复合问句与未记载历史人物均准确处理', () => {
    const p1 = answerQuestion({ question: 'What was the Peace Packing Plant originally used for?' });
    assert.equal(p1.unverified, false);
    assert.match(p1.answer, /cotton packing plant/i);

    const p2 = answerQuestion({ question: '巴公房子是哪一年建成的？谁出资建的？' });
    assert.equal(p2.unverified, false);
    assert.match(p2.answer, /1910/);
    assert.match(p2.answer, /巴诺夫/);

    const p3 = answerQuestion({ question: '鲁迅当年在巴公房子住过几个月？' });
    assert.equal(p3.unverified, true);
    assert.equal(p3.answer, REFUSAL_ZH);
  });
});

describe('5. HTTP 服务接口端到端自测', () => {
  let server;
  let baseUrl;
  const dataDir = fs.mkdtempSync(path.join(tmpdir(), "archive-http-"));

  // Exercise Node's actual HTTP parser and response framing even on hosts
  // where the sandbox denies binding a loopback socket.
  async function httpRequest(url, options = {}) {
    if (server.listening) return fetch(url, options);
    const chunks = [];
    const socket = new Duplex({
      read() {},
      write(bytes, encoding, done) { chunks.push(Buffer.from(bytes)); done(); }
    });
    const finished = new Promise((resolve, reject) => {
      socket.once('finish', resolve);
      socket.once('error', reject);
    });
    server.emit('connection', socket);
    const body = options.body || '';
    const headers = Object.entries(options.headers || {}).map(([k,v]) => k+': '+v);
    socket.push(Buffer.from([`${options.method || 'GET'} ${url} HTTP/1.1`, 'Host: localhost',
      'Connection: close', ...headers, 'Content-Length: '+Buffer.byteLength(body), '', body].join('\r\n')));
    await finished;
    socket.destroy();
    const raw = Buffer.concat(chunks);
    const end = raw.indexOf('\r\n\r\n');
    const [status, ...lines] = raw.subarray(0,end).toString().split('\r\n');
    const parsed = new Headers(lines.map(line => [line.slice(0,line.indexOf(':')),line.slice(line.indexOf(':')+1)]));
    assert.equal(raw.length-end-4, Number(parsed.get('content-length')));
    return new Response(raw.subarray(end+4), {status:Number(status.split(' ')[1]), headers:parsed});
  }

  before(async () => {
    server = createServer({env:{},dataDir});
    try {
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
      });
      baseUrl = 'http://127.0.0.1:'+server.address().port;
    } catch (error) {
      if (error.code !== 'EPERM') throw error;
      console.info('Loopback listen EPERM. Testing HTTP over an in-memory duplex stream.');
      baseUrl = '';
    }
  });

  after(async () => {
    if (server.listening) await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dataDir,{recursive:true,force:true});
  });

  it('GET / 返回前端页面且含标题与 SVG 地图节点', async () => {
    const res = await httpRequest(`${baseUrl}/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /江岸老街志/);
    assert.match(html, /id="heritageMap"/);
  });

  it('GET /api/health 返回健康状态与 12 栋建筑计数', async () => {
    const res = await httpRequest(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.equal(json.buildingCount, 12);
    assert.equal(json.checkedAt, '2026-10-28');
  });

  it('GET /api/buildings 返回完整 12 栋建筑档案', async () => {
    const res = await httpRequest(`${baseUrl}/api/buildings`);
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.equal(json.count, 12);
  });

  it('POST /api/ask 正确处理有效问答与拒答守卫', async () => {
    const r1 = await httpRequest(`${baseUrl}/api/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: '巴公房子地址在哪？' })
    });
    const j1 = await r1.json();
    assert.equal(j1.ok, true);
    assert.equal(j1.unverified, false);
    assert.match(j1.answer, /洞庭街78号附近/);
    assert.ok(j1.sources.length > 0);

    const r2 = await httpRequest(`${baseUrl}/api/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: '巴诺夫兄弟和谁谈恋爱？' })
    });
    const j2 = await r2.json();
    assert.equal(j2.ok, true);
    assert.equal(j2.unverified, true);
    assert.match(j2.answer, /暂无确切资料/);
  });

  it('GET /api/sources 与 download=1 返回完整出处清单', async () => {
    const r1 = await httpRequest(`${baseUrl}/api/sources`);
    const j1 = await r1.json();
    assert.equal(j1.ok, true);
    assert.equal(j1.count, 12);
    assert.match(j1.markdown, /武汉旅游产品手册2026/);

    const r2 = await httpRequest(`${baseUrl}/api/sources?download=1`);
    assert.equal(r2.status, 200);
    assert.match(r2.headers.get('content-disposition') || '', /attachment/);
    const md = await r2.text();
    assert.match(md, /巴公房子/);
    assert.match(md, /宋庆龄汉口旧居纪念馆/);
  });
});
