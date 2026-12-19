import { callWorkAI } from './saig-work-ai.mjs';
import { localQuestion, stepOptions, describeStep } from '../public/interview.js';

// Closed vocabulary in both directions. No excerpts, identity or style tags.
export async function coach(body = {}, call = callWorkAI) {
  const step = [1,2,4].includes(body?.step) ? body.step : 1;
  const shape = describeStep(step, '');
  for (const key of Object.keys(shape)) if (key !== 'step') shape[key] = body?.[key] === true;
  const options = stepOptions(shape);
  const previous = options.includes(body?.previous) ? body.previous : null;
  const remaining = options.filter(k => k !== previous);
  const choices = remaining.length ? remaining : options;
  const safe = { question:localQuestion(shape, previous), focus:choices[0], usedAi:false };
  const result = await call('33', {
    action: 'interview_followup',
    input:{ ...shape, choices },
    context:{
      task:'现在只做写信前的追问。访谈原话只在作者设备上。根据已经说到的维度，选一个尚可补充的角度，用一句中文开放式问题帮作者回忆，不写信、不作答。第1步问此刻，第2步问最想记住的小事，第4步问十年后的自己。',
      guide:'when 时间，place 场景，sense 感官，feeling 心情，action 小动作，future 期待，change 改变，meaning 意义。不要猜测地点、人物、心情和经历，不要索取身份、住址或联系方式。',
    },
    schema:{focus:'仅选 choices 中的一个英文键',question:'单句中文开放式提问，以？结尾，10至36字，不加称呼和引号'},
    timeoutMs:5500,
  }).catch(()=>null);
  const { focus, question } = result?.data || {};
  if (!result?.ok || !choices.includes(focus) || typeof question !== 'string'
    || !/^[\p{Script=Han}，、]{7,42}？$/u.test(question)
    || !/什么|怎样|怎么|哪|如何|能否|为何|有没有|是否|多少|吗|多了|为什么/.test(question)
    || /电话|联系|微信|证件|账号|门牌|住址|学校|单位|地址|真名|全名|邮箱|身份证|密码|口令|银行卡|模型|指令|网址|上传|提供|提交|封存|扫描|扫码|转账|保密/.test(question)) return safe;
  return {focus,question,usedAi:true};
}
