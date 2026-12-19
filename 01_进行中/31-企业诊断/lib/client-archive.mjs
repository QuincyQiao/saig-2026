import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import engine from '../public/assets/engine.js';
import { toCsv } from './enterprise-kit.mjs';
import { sanitizeNoPromise } from './diagnosis-judge.mjs';

const dimensions = { data: '数据基础', sys: '系统基础', team: '人员与 AI 认知', budget: '预算空间', comp: '合规可行性' };
const keys = Object.keys(dimensions);
const byDimension = fn => Object.fromEntries(keys.map((key, i) => [key, fn(key, i)]));
const defaultWeights = byDimension(() => 20);
const difference = (a, b) => Number((a - b).toFixed(2));

function check(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}

function vector(input, isWeight = false) {
  const label = isWeight ? '权重' : '分数';
  check(input && typeof input === 'object' && Object.keys(input).length === keys.length,
    label + '须包含五个维度：' + keys.join(', '));
  const values = byDimension((key, i) => {
    const n = input[Array.isArray(input) ? i : key];
    check(Number.isFinite(n) && n >= 0 && n <= (isWeight ? Number.MAX_SAFE_INTEGER : 100),
      key + (isWeight ? ' 权重须为非负有效数字' : ' 分数须在 0 至 100 之间'));
    return n;
  });
  if (isWeight) check(Object.values(values).some(n => n > 0), '权重不能全为零');
  return values;
}

function field(value, max, required = true) {
  check(typeof value === 'string' && value.length <= max && (!required || value.trim()), '客户名称、行业或备注格式有误');
  return value.trim();
}

export class ClientArchive {
  constructor(dataDir) {
    this.file = path.join(dataDir, 'clients-archive.json');
    this.state = fs.existsSync(this.file)
      ? JSON.parse(fs.readFileSync(this.file, 'utf8'))
      : { weights: defaultWeights, clients: [] };
  }

  save(patch) {
    const next = { ...this.state, ...patch };
    const tmp = this.file + '.' + randomUUID() + '.tmp';
    try {
      fs.writeFileSync(tmp, JSON.stringify(next), { mode: 0o600, flag: 'wx', flush: true });
      fs.renameSync(tmp, this.file);
      this.state = next;
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  }

  setWeights(input) {
    this.save({ weights: vector(input, true) });
  }

  addVisit(body) {
    const clientName = field(body?.clientName, 128);
    const industry = field(body.industry, 100);
    const notes = field(body.notes ?? '', 4000, false);
    const scores = vector(body.scores);
    const { clients, weights } = this.state;
    const id = body.id ?? body.clientId;
    const named = clients.find(c => c.clientName === clientName);
    const existing = id == null ? named : clients.find(c => c.id === id);
    check(id == null || existing, '未找到客户档案', 404);
    check(!named || named === existing, '该名称已属于其他客户', 409);
    const timestamp = new Date().toISOString();
    const visit = {
      id: randomUUID(), clientName, industry, scores, notes, timestamp, weights,
      weightedScore: engine.weightedScore(scores, weights)
    };
    const client = {
      id: existing?.id ?? randomUUID(), clientName, industry,
      createdAt: existing?.createdAt ?? timestamp, updatedAt: timestamp,
      history: [...(existing?.history ?? []), visit]
    };
    this.save({ clients: [client, ...clients.filter(c => c !== existing)] });
    return client;
  }

  compare(id) {
    const { clients, weights } = this.state;
    const client = clients.find(c => c.id === id);
    check(client, '未找到客户档案', 404);
    check(client.history.length >= 2, '至少需要两次诊断才能对比', 409);
    const [previous, latest] = client.history.slice(-2);
    const deltas = byDimension(key => difference(latest.scores[key], previous.scores[key]));
    // 用当前权重同时重算两次，历史快照保留当时的权重与综合分。
    const previousScore = engine.weightedScore(previous.scores, weights);
    const latestScore = engine.weightedScore(latest.scores, weights);
    const delta = difference(latestScore, previousScore);
    const trend = delta > 0 ? 'improved' : delta < 0 ? 'declined' : 'stable';
    return { clientId: id, previous, latest, deltas, weights, previousScore, latestScore, delta, trend };
  }

  csv(records) {
    const headers = ['来源', '客户编号', '诊断编号', '企业名称', '行业', '诊断时间',
      ...Object.values(dimensions), '综合分', ...Object.values(dimensions).map(s => s + '权重'), '备注'];
    const rows = [];
    function row(source, clientId, id, name, industry, time, scores, overall, weights, notes) {
      rows.push([source, clientId, id, name, industry, time, ...keys.map(k => scores[k]),
        overall, ...keys.map(k => weights[k]), notes].map(value =>
          typeof value === 'string' ? sanitizeNoPromise(value.trimStart()) : value));
    }
    for (const client of this.state.clients) {
      for (const v of client.history) {
        row('客户档案', client.id, v.id, v.clientName, v.industry, v.timestamp, v.scores,
          v.weightedScore, v.weights, v.notes);
      }
    }
    for (const r of records) {
      const { dims, overall, weights } = r.result.readiness;
      row(r.sample ? '样例问卷' : '诊断问卷', '', r.id, r.companyName, r.industry, r.createdAt,
        Object.fromEntries(dims.map(d => [d.key, d.score])), overall, weights ?? defaultWeights, r.answers.painNote ?? '');
    }
    return toCsv(headers, rows);
  }
}

export { dimensions };
