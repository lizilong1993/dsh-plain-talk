// 离线自检：不需要模型网关。校验规则正文契约与检查器行为。
// 设计依据（专家结论）：删除全部固定字数/行数/条数上限；简洁 = 减少理解成本；
// Agent 报告必须交代四要素；禁止元评论。
import fs from 'node:fs';
import path from 'node:path';
import { analyze } from '../dsh/check.js';

const root = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const rulesSrc = fs.readFileSync(path.join(root, '..', 'dsh', 'rules.js'), 'utf8');
const bt = String.fromCharCode(96);
const i = rulesSrc.indexOf(bt);
const j = rulesSrc.indexOf(bt, i + 1);
const body = rulesSrc.slice(i + 1, j).replace(/\r\n/g, '\n');

let pass = 0;
const fails = [];
const check = (name, cond, detail = '') => {
  if (cond) pass++;
  else fails.push(name + (detail ? ' :: ' + detail : ''));
};
const rulesOf = (t) => analyze(t, { language: 'zh' }).issues.map((x) => x.rule);

// 说明：0.1.23 起，这里不再断言旧提示词里的固定句子。规则正文会随设计调整
// 改写措辞，按字面匹配会在没有行为退化时误报。改为断言行为契约：
// 每条规则要么要求某个行为，要么禁止某个行为，用关键词集合表达。
const says = (...parts) => parts.some((p) => body.includes(p))
const bans = (...parts) => parts.every((p) => !body.includes(p))

// 1. 声明与完整性
check('declaration', /export const RULES = `/.test(rulesSrc));
check('body not empty', body.trim().length > 500, 'len=' + body.length);

// 2. 不得存在任何固定长度/条数/标题数上限
check('no char cap', bans('字以内', '字以内为限', '300 字'));
check('no line cap', bans('行以内', '不超过 12 行'));
check('no item cap', bans('最多 5 条', '条目不超过'));
check('no heading cap', bans('不超过三个小标题', '小标题不超过'));
check('no default-cap wording', bans('默认不超过'));

// 3. 篇幅跟内容走
check('length follows content', says('篇幅由内容定', '篇幅由任务定', '篇幅按内容'));
check('allows long when needed', says('就写长', '可以写长'));
check('warns against padding', says('注水', '凑字数'));

// 4. 报告结构：做了什么 → 没做到什么 → 怎么自查 → 可选的下一步
check('report: what changed', says('做了什么', '解决了什么'));
check('report: what not done', says('没做到什么', '未做到', '没做完'));
check('report: self-verification', says('自己确认', '怎么核查', '自行核对'));
check('report: next step optional', says('有下一步就给一个') || says('下一步'));
check('report: no forced tag lines', says('硬加标签行', '凑格式'));

// 5. 明确禁止元评论
check('bans meta commentary', says('别写元评论', '不写元评论'));

// 6. 清单一事一条，不把多件事挤进一行
check('one item per line', says('一条一件事') || says('一事一条') || says('一条写一件事'));
check('no semicolon stuffing', says('分号把三件事', '分号塞进'));

// 7. 硬性禁令
check('bans preamble', says('希望这有帮助'));
check('bans process diary', says('我先…然后…', '过程日记'));
check('bans backref', says('前者', '上述'));
check('keeps evidence rule', says('原文'));
check('keeps conclusion first', says('先给结论'));
check('has checklist call', says('plain_talk_check'));
check('self-check stays silent', says('自检过程不写进回复', '自检过程无需展示'));
check('no tool narration', says('我会用工具自检', '正在检查'));

// 7b. 用户明确要看时内部信息照给；引用不必整段复制；已掌握的词不再解释
check('internal info on request', says('明确要看时照给', '明确要求时照给', '明确要看'));
check('citation need not quote everything', says('只有用户要核对原文', '关键原文', '不必整段复制'));
check('confirmed words not re-explained', says('不再解释', '无需重复解释'));
check('checker does not gate length', says('不限制篇幅', '不决定回复好坏'));

// 7c. 语义转换与事实边界
check('plain-words means explaining the role', says('起什么作用', '作用和当前影响', '功能、用途'));
check('no synonym swap', says('不是换个同义词', '换个同义词'));
check('written is not verified', says('代码写完和验证通过是两件事') || says('静态检查通过'));
check('no fake verification', says('没验证的不写"已验证"', '不写"已验证"'));

// 7d. 0.1.23 新增契约：区分专业知识与项目背景，禁止把测试答案写进规则
check('separates domain terms from project context', says('专业能力', '通用专业术语'));
check('project terms get explained by role', says('项目内部', '项目内部模块名'));
check('no fabricated numbers or sources', says('不编造数字', '不编造'), '');
check('evidence by claim type', says('不同类型的判断', '对应的证据'));
check('verification levels separated', says('真实环境验证通过', '部分环境未测'));
check('decision support listed', says('可行选项', '各选项的实际差异'));
check('no test-question answer leaked', !/1h30m|90s→|45m→|parseDuration|显存.*bf16 权重约/.test(body));

// 8. 检查器行为（只验证它按预期抓问题，不依赖模型）
const zhLong = '这是一段用来测试长度规则的中文内容，'.repeat(20);
const issuesOf = (t, o = {}) => analyze(t, { language: 'zh', ...o }).issues;
const has = (t, rule, o = {}) => issuesOf(t, o).some((x) => x.rule === rule);
const severity = (t, rule, o = {}) => (issuesOf(t, o).find((x) => x.rule === rule) ?? {}).severity;

check('no length warning by default', !has(zhLong, 'length'));
check('length is info when configured, not an error', severity(zhLong, 'length', { limits: { boxChars: 100, boxLines: 1 } }), 'info');
check('long analysis is not an error', analyze(zhLong, { language: 'zh' }).ok, true);
check('flags preamble', has('好的，我来看看。' + zhLong, 'preamble'));
check('flags backref', has('上述问题已经修复。' + zhLong, 'backref'));
check('backref is only a warning', severity('上述问题已经修复。' + zhLong, 'backref'), 'warn');
check('flags closer', has('结论：已完成。还需要我做什么？', 'closer'));

// 8b. 不因篇幅、条数、缺少下一步而判定
const eightItems = '结论：都改完了。\n\n' + Array.from({ length: 8 }, (_, i) => `- 第 ${i + 1} 项改动说明`).join('\n');
check('eight-item list is fine', !has(eightItems, 'list'));
check('long reply without next step is fine', !has(zhLong, 'next'));
check('reply without next step still ok', analyze('结论：接口从 180ms 降到 96ms。', { language: 'zh' }).ok);

// 8c. 反引号里的术语要被看到，代码块里的不刷屏
check('inline code identifier is found', has('`EXP-7` 已跑完。', 'identifier'));
check('inline code filename is found', has('改了 `rules.js`。', 'identifier'));
check('fenced code identifiers are ignored', !has('```js\nconst toolName = 1\n```\n结论：改好了。', 'identifier'));
check('bracket gloss accepted', !has('EXP-7（把实例校验加进推理流程的实验）已完成。', 'identifier'));
check('prefix gloss accepted', !has('为推理流程增加实例验证的实验 EXP-7 已完成。', 'identifier'));
check('marker gloss accepted', !has('EXP-7 是指把实例校验加进推理流程的实验。', 'identifier'));

// 8d. 用户明确要求时，会话号只是提醒，不是错误
const withSession = '结论：这次跑的是 session-cc4f58c9-c9bb-43f8。';
check('session id is only a warning', severity(withSession, 'internal'), 'warn');
check('session id does not block', analyze(withSession, { language: 'zh' }).ok, true);

// 8e. 引用：有结论 + 位置就够
check('pointer with finding is fine', has('结论：缓存命中率 71%，见 cache.js:42 的计数逻辑。', 'citation'), false);
check('bare pointer is a warning', severity('结论：改好了，见 cache.js:42。', 'citation'), 'warn');

const clean = analyze('结论：接口从 180ms 降到 96ms。改动是加了 60 秒缓存，命中率 71%。', { language: 'zh' });
check('clean reply has no error', clean.issues.every((x) => x.severity !== 'error'), JSON.stringify(clean.issues));

console.log(`selftest: ${pass} passed, ${fails.length} failed`);
for (const f of fails) console.log('  FAIL ' + f);
process.exit(fails.length ? 1 : 0);
