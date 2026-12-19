import { it } from 'node:test';
import assert from 'node:assert/strict';
import { answerQuestion } from '../lib/qa.mjs';

const ask = (question, context) => answerQuestion({ question, context });

it('confirms a true yes/no claim with the cited record instead of a blank refusal', () => {
  for (const [q, fact, ref] of [
    ['金城银行是庄俊设计的吗', '庄俊设计', 'G-06'],
    ['詹天佑故居是詹天佑自己设计的吧？', '詹天佑亲自设计', 'G-05'],
    ['巴公房子是俄国人建的吗', '俄国茶商巴诺夫兄弟', 'G-16'],
    ['泰兴里是白俄茶商投资兴建的吗', '白俄茶商', 'G-08'],
    ['Was the August 7 Conference held in 1927?', '1927', 'G-11'],
    ['八七会议是1927年召开的吗', '1927年8月7日', 'G-11'],
    ['江汉关博物馆是2015年开放的吗', '2015年开放', 'G-13'],
    ['Was Jianghan Customs House completed in 1924?', '1924', 'G-03'],
    ['Was Bagong House built by the Panoff brothers?', 'Panoff brothers', 'G-16'],
    ['Was the Kincheng Bank designed by Zhuang Jun?', 'Zhuang Jun', 'G-06']
  ]) {
    const r = ask(q);
    assert.equal(r.unverified, false, q);
    assert.equal(r.premise?.consistent, true, q);
    assert.match(r.answer, /^(?:是的，与核验资料一致：|Yes, consistent with the verified record:)\n/, q);
    assert.ok(r.answer.includes(fact) && r.sources.some(s => s.id === ref), r.answer);
  }
});

it('keeps the hard refusal for a wrong year, wrong role or unsourced person', () => {
  for (const q of ['巴公房子是国人建的吗', '金城银行是庄设计的吗', '泰兴里是江岸区政府建的吗',
    'Was Bagong House built by an off?', 'Was the August 7 Conference held in 1928?', '江汉关是1925年建成的吗？', '巴公房子是1910年始建的吗？', '八七会议会址是1927年建成的吗？',
    '江汉关大楼是2015年建成的吗', '大智门火车站是1900年建成的吗', 'Was Jianghan Customs House completed in 1925?',
    '巴公房子是英国人建的对吗？', '金城银行是梁思成设计的吗', '巴公房子是1888年拿破仑下令修建的吗？',
    '平和打包厂是英国人建的吗', 'Was Bagong House built by the British?', '孙中山在巴公房子住过吗？']) {
    const r = ask(q);
    assert.equal(r.unverified, true, q);
    assert.deepEqual(r.sources, [], q);
  }
});

it('handles mixed phrasing for street and meeting year follow-ups', () => {
  const first = ask('巴公房子是谁建的？');
  assert.match(ask('它在哪条路上？', first.context).answer, /洞庭街78号附近/);
  assert.match(ask('八七会议会址在哪条路上').answer, /鄱阳街139号/);
  assert.match(ask('八七会议是哪一年开的？').answer, /1927年8月7日[\s\S]*\[G-11\]/);
});
