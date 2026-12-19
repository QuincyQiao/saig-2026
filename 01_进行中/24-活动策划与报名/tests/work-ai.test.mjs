import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { generateActivityPlanAsync } from '../src/generator.mjs';
import { createApp } from '../server.mjs';

test('SAIG #24 共享工作网关 POST /work/24 任意主题策划与多渠道文案生成、无摄影模板残留与离线回退', async (t) => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'saig24-work-'));
  const seen = [];

  const mockWork = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    seen.push({ url: req.url, body });

    const inp = body.input || {};
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      ok: true,
      model: 'deepseek-flash',
      action: body.action,
      data: {
        subtitle: '执笔描绘老汉口红砖与夜色灯火',
        categoryLabel: '水彩写生与老街夜游',
        tone: '暖调水彩 · 汉口老街烟火夜色',
        coreValue: `围绕「${inp.title}」，在${inp.location}开启一场结合水彩速写与老街夜游的沉浸式文化体验，让参与者把汉口红砖记忆画进随身画册。`,
        targetAudience: '武汉本地绘画初学者、城市夜游爱好者、亲子及手账创作者',
        highlights: [
          '水彩导师现场示范 15 分钟建筑透视与暖色调色技巧，零基础也能完成完整画作',
          '沿老街暖黄路灯慢走导览，听在地文化人讲述百年里份故事并采集手账印章',
          '收尾举办桌面迷你水彩画廊分享会，每人带走装裱好的专属汉口夜色写生明信片'
        ],
        materials: [
          { category: '画材包', item: '便携12色固体水彩与300g水彩明信片本', quantity: `${inp.capacity + 2} 套`, owner: '画材组', note: '含自来水笔与调色瓷盘' },
          { category: '夜游装备', item: '夹式暖光画板小夜灯与防走散手环', quantity: `${inp.capacity + 2} 套`, owner: '场务组', note: '提前满电测试' },
          { category: '签到物料', item: '本活动专属报名签到立牌与画作装裱卡纸', quantity: `${inp.capacity + 5} 份`, owner: '视觉组', note: '核验后发放' }
        ],
        routeAndRoles: [
          { zone: '签到领画材与调色热身（20分钟）', flow: '扫码核验本活动电子票 → 领取水彩画材包 → 熟悉基础湿画法', staff: '签到 1 人 + 画材助教 1 人' },
          { zone: '老街灯影水彩写生（75分钟）', flow: '老街广场定点取景写生 → 导师逐一辅导色彩层次与线条松弛度', staff: '水彩导师 1 人 + 控场统筹 1 人' },
          { zone: '迷你画廊展示与老街漫步收尾（35分钟）', flow: '作品铺展互赏 → 盖章留念 → 场地无痕清理', staff: '主持人 1 人 + 场务 1 人' }
        ],
        risks: [
          { risk: '傍晚起风或小雨打湿水彩纸', level: '高', trigger: '活动前天气提示降雨概率>40%', plan: '启用邻近合作茶空间室内临窗写生位，保持同一主题不延期。' },
          { risk: '夜间户外光线不足影响调色', level: '中', trigger: '天黑后路灯偏暗', plan: '全员配发夹式暖光画板补光灯，并优先挑选咖啡馆外摆暖光区。' }
        ],
        copywriting: {
          xiaohongshu: {
            title: `汉口夜色画进明信片🎨｜${inp.title}限额招募`,
            body: `谁说不会画画就不能玩水彩？${inp.dateText}，来${inp.location}和我们一起把老汉口的暖黄灯火画进水彩本！\n\n🎨 零基础友好画材全包，限额 ${inp.capacity} 人小班带画。\n🔒 报名信息仅用于本次活动签到与行前提醒。（本文案由AI辅助生成）\n#武汉水彩写生 #汉口老街夜游 #江岸文化`
          },
          moments: {
            title: '微信社群/朋友圈邀约文案',
            body: `周六傍晚别窝家里啦！我们在${inp.location}攒了一场「${inp.title}」，画材都备齐，边吹晚风边画老街红砖～时间 ${inp.dateText}，限 ${inp.capacity} 席，扫码即约（信息仅用于本次活动通知）。`
          },
          poster: {
            headline: '执笔夜游老汉口',
            subline: '零基础水彩写生 · 限额 18 席',
            callouts: ['便携水彩画材全包', '老街灯影实景带画', '带走专属装裱画作']
          },
          reminderTemplates: {
            before24h: `【${inp.host}】您报名的「${inp.title}」将于 ${inp.dateText} 在 ${inp.location} 开启，现场已备齐水彩画材，本提醒仅用于本次活动服务。`,
            before2h: `【${inp.host}】「${inp.title}」2小时后在 ${inp.location} 开画，期待相见！本提醒仅用于本次活动服务。`
          }
        }
      }
    }));
  });

  await new Promise((resolve) => mockWork.listen(0, '127.0.0.1', resolve));
  const workUrl = `http://127.0.0.1:${mockWork.address().port}`;

  const envOnline = { SAIG_AI_WORK_URL: workUrl };
  const appOnline = createApp({ dataDir: tmpDir, env: envOnline, port: 0 });
  await new Promise((resolve) => appOnline.server.listen(0, '127.0.0.1', resolve));
  const baseOnline = `http://127.0.0.1:${appOnline.server.address().port}`;

  const envOffline = { SAIG_AI_OFFLINE: '1' };
  const appOffline = createApp({ dataDir: tmpDir, env: envOffline, port: 0 });
  await new Promise((resolve) => appOffline.server.listen(0, '127.0.0.1', resolve));
  const baseOffline = `http://127.0.0.1:${appOffline.server.address().port}`;

  t.after(async () => {
    await new Promise((resolve) => appOnline.server.close(resolve));
    await new Promise((resolve) => appOffline.server.close(resolve));
    await new Promise((resolve) => mockWork.close(resolve));
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  // 1. 新建任意主题（水彩写生 + 老街夜游）-> 触发 POST /work/24 返回专属方案与差异化三渠道文案，绝不残留摄影模板
  const createRes = await fetch(`${baseOnline}/api/activities`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: '黎黄陂路水彩写生与汉口老街夜游',
      dateText: '2026年12月26日（周六）18:00 - 20:30',
      location: '江岸区黎黄陂路街区广场',
      capacity: 18,
      customNotes: '零基础水彩友好，提供画材'
    })
  });
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  assert.equal(created.usedAi, true);
  assert.equal(created.model_source, 'deepseek-flash');
  assert.equal(seen[0].url, '/work/24');
  assert.equal(seen[0].body.action, 'plan_and_copy');
  assert.equal(seen[0].body.consent, true);

  const serialized = JSON.stringify(created.activity.plan);
  assert.match(serialized, /水彩/);
  assert.match(serialized, /夜游/);
  assert.doesNotMatch(serialized, /摄影导师|快闪构图微课堂|街拍文明公约|镜头定格/, '非摄影主题绝不能残留摄影模板');
  assert.ok(created.activity.plan.copywriting.xiaohongshu.body.includes('仅用于本次活动'));
  assert.ok(created.activity.plan.copywriting.moments.body !== created.activity.plan.copywriting.xiaohongshu.body);
  assert.equal(created.activity.plan.copywriting.poster.headline, '执笔夜游老汉口');

  // 2. 离线平滑回退本地引擎，且同样绝不误套摄影模板
  const offRes = await fetch(`${baseOffline}/api/activities/plan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: '古德寺水彩写生与汉口老街夜游',
      dateText: '2026年12月27日（周日）18:30 - 20:30',
      location: '江岸区汉口老街区',
      capacity: 20
    })
  });
  assert.equal(offRes.status, 200);
  const offJson = await offRes.json();
  assert.equal(offJson.usedAi, false);
  assert.equal(offJson.model_source, 'local-plan-engine');
  assert.notEqual(offJson.plan.category, 'photography');
  assert.doesNotMatch(JSON.stringify(offJson.plan), /摄影导师|街拍文明公约|镜头定格/);
});

test('活动生成只发送必要的主题词，未经支持的名额、收费、地点或批准信息不可覆盖主办方字段',async t=>{
  const seen=[];
  const mock=http.createServer(async(req,res)=>{
    let raw='';
    for await (const chunk of req) raw+=chunk;
    seen.push(JSON.parse(raw));
    res.end(JSON.stringify({ok:true,model:'mock',data:{
      focusIndex:1,subtitle:'限量99人',targetAudience:'企业客户',coreValue:'已获批准，免费接送',
      copywriting:{poster:{headline:'水彩之夜',subline:'改到江汉关，限99人'},
        xiaohongshu:{title:'水彩免费报名',body:'场地更改，收费199元',opening:'已获批准的水彩课'},
        moments:{body:'可收集护照',opening:'转发水彩链接加群'}}}}));
  });
  await new Promise(done=>mock.listen(0,'127.0.0.1',done));
  t.after(()=>mock.close());
  const input={title:'苔痕小组水彩夜绘',host:'满月书社',location:'居民活动室西门',capacity:16,subtitle:'水彩初体验',
    audience:'社区初学者',dateText:'2099-03-11 19:00 - 20:00',customNotes:'不拍摄合影，仅使用自带画笔'};
  const plan=await generateActivityPlanAsync(input,{env:{SAIG_AI_WORK_URL:'http://127.0.0.1:'+mock.address().port}});
  assert.equal(seen.length,1);
  assert.doesNotMatch(JSON.stringify(seen),/苔痕|满月|居民活动室|2099|拍摄合影|社区初学者/);
  assert.equal(plan.copywriting.poster.headline,'水彩之夜');
  assert.equal(plan.subtitle,input.subtitle);
  assert.equal(plan.positioning.targetAudience,input.audience);
  assert.doesNotMatch(JSON.stringify(plan),/99人|收费199|护照|江汉关|已获批准|免费报名|水彩链接/);
  for(const c of ['moments','xiaohongshu']) {
    const copy=plan.copywriting[c].body;
    for(const value of [input.dateText,input.location,'16','仅用于本次活动','AI'])assert.ok(copy.includes(value),value);
  }
});
