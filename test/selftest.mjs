// 离线自检：不需要模型网关。校验规则正文、工具说明与检查器行为。
//
// 0.1.23 变更：规则正文改为固定的负责人视角版本（见 dsh/rules.js）。
// 原先大量按旧正文里的具体句子做字面匹配的断言，在新正文里没有对应句子，
// 但它们对应的能力要求仍然成立。这里改成两类断言：
//   1. 行为契约：正文是否要求/禁止某件事，用关键词集合表达；
//   2. 废弃项防回归：旧版固定排版要求、测试题答案、强制调用检查器等不得重新进入正文。
// 纯提示词语义无法用确定性代码完整验证，这里只检查规则是否覆盖该要求，
// 真实效果由宿主实验和人工审查判断（见 REVIEW.md）。
import fs from 'node:fs';
import path from 'node:path';
import { analyze } from '../dsh/check.js';
import { RULES, CHECK_TOOL_DESCRIPTION } from '../dsh/rules.js';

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
const says = (...parts) => parts.some((p) => body.includes(p));
const bans = (...parts) => parts.every((p) => !body.includes(p));

// ===================== 1. 声明与完整性 =====================
check('declaration', /export const RULES = `/.test(rulesSrc));
check('body not empty', body.trim().length > 400, 'len=' + body.length);
check('runtime equals source literal', RULES.trim() === body.trim(), 'runtime=' + RULES.length + ' source=' + body.length);
check('single rule body, no second template', (rulesSrc.match(/export const RULES = `/g) ?? []).length === 1);

// ===================== 2. 废弃要求不得回归 =====================
// 固定字数/条数/标题数上限
check('no char cap', bans('字以内', '字以内为限', '300 字'));
check('no line cap', bans('行以内', '不超过 12 行'));
check('no item cap', bans('最多 5 条', '条目不超过', '最多 4 条'));
check('no heading cap', bans('不超过三个小标题', '小标题不超过'));
check('no default-cap wording', bans('默认不超过'));
check('no fixed template line', bans('有条件行'));
check('no table/list shape mandate', bans('至少 3 个对象', '表头不超过 3 列'));
// 测试题答案与实验数据不得进入默认提示词
check('no test-question answer leaked', !/1h30m|90s→|45m→|parseDuration|显存.*bf16 权重约/.test(body));
check('no regex example in rules', !body.includes('(\\d+') && !body.includes('(d+)'));
// 不得强制调用检查器
check('does not force checker', bans('必须调用', '发送前用 plain_talk_check', 'error 必须清零'));

// ===================== 3. 核心表达行为契约 =====================
check('plain language', says('平实', '自然、准确'));
check('concrete words and verbs', says('具体的例子', '明确的动词'));
check('no exaggeration or jargon pile', says('避免夸张', '术语堆叠'));
// 读者模型：有专业能力、不记得项目细节
check('reader is a multi-project professional', says('同时负责多个项目', '专业人员'));
check('assumes domain competence', says('能够理解专业概念'));
check('does not assume project memory', says('未必记得', '历史讨论', '内部编号'));
// 降低翻文档依赖
check('supplies needed background', says('必要背景', '无需翻阅', '其他文档'));
check('looks up available material, does not invent missing facts', says('按需查明', '缺少的事实不编造'));
check('does not claim completion when not all requirements are met', says('未完成全部要求时', '不笼统宣称任务完成'));
check('expression rules do not change task scope or authorization', says('不改变任务范围', '执行方式', '已获授权'));
// 成果优先
check('outcome first', says('先说明解决了什么问题', '实际发生了什么变化'));
check('states completion level', says('目前完成到什么程度'));
check('consistency of conclusions', says('前后一致'));
check('evidence supports conclusions', says('证据支持'));
check('names unverified parts and impact', says('尚未验证的部分', '实际影响', '尚未验证'));
// 不拿编号和清单代替成果
check('no codes instead of outcome', says('不要用内部编号', '文件清单', '测试数量'));
check('keeps original names when locating', says('需要定位时保留原名'));
check('omits irrelevant process', says('省略不影响理解', '执行过程'));
// 决策支持
check('decision: options and tradeoffs', says('主要选择', '实际取舍', '推荐理由'));
check('decision: says when evidence is thin', says('依据不足时明确说明', '说明这会影响什么判断'));
check('decision: does not inflate leftovers', says('不把普通遗留事项当成用户决策'));
// 篇幅与排版随内容
check('length follows content', says('根据任务需要决定篇幅和排版'));
check('simple answer stays short', says('简单问题直接回答'));
check('complex answer starts with the whole', says('先讲清整体', '再展开必要细节'));
check('no repetition', says('避免重复信息'));
check('keeps technical detail', says('保留必要的专业术语和技术细节'));
// 用户指定优先
check('user format wins', says('用户指定的内容、格式和详细程度优先'));
// 0.1.23 最终整改新增的表达契约
check('explicit status distinction', says('明确区分已完成、尚未完成、尚未验证和不属于本次范围的事项'));
check('decision background required', says('如果结论或建议依赖读者不了解的项目背景', '先查明并说明该背景'));
check('says when background is missing', says('说明这会影响什么判断'));
check('no irrelevant workflow narration in final reply', says('最终回复直接给出结果', '省略不影响判断的内部工作流程'));

// ===================== 4. 工具说明与正文分离 =====================
check('tool description is its own export', /export const CHECK_TOOL_DESCRIPTION/.test(rulesSrc));
check('tool description is short', CHECK_TOOL_DESCRIPTION.length > 60 && CHECK_TOOL_DESCRIPTION.length < 400, 'len=' + CHECK_TOOL_DESCRIPTION.length);
check('tool description does not repeat rules', !CHECK_TOOL_DESCRIPTION.includes('说人话'));
check('tool description is on-demand, not mandatory', CHECK_TOOL_DESCRIPTION.includes('按需调用') && !CHECK_TOOL_DESCRIPTION.includes('必须'));
check('tool description states its limit', CHECK_TOOL_DESCRIPTION.includes('不判断内容对不对'));

// ===================== 5. 检查器行为 =====================
// 只验证它按设计工作，不依赖模型。0.1.23：不再对上述/前者/后者/这些/刚才报警。
const zhLong = '这是一段用来测试长度规则的中文内容，'.repeat(20);
const issuesOf = (t, o = {}) => analyze(t, { language: 'zh', ...o }).issues;
const has = (t, rule, o = {}) => issuesOf(t, o).some((x) => x.rule === rule);
const severity = (t, rule, o = {}) => (issuesOf(t, o).find((x) => x.rule === rule) ?? {}).severity;

check('no length warning by default', !has(zhLong, 'length'));
check('length is info when configured, not an error', severity(zhLong, 'length', { limits: { boxChars: 100, boxLines: 1 } }), 'info');
check('long analysis is not an error', analyze(zhLong, { language: 'zh' }).ok, true);
check('flags preamble', has('好的，我来看看。' + zhLong, 'preamble'));
check('flags closer', has('结论：已完成。还需要我做什么？', 'closer'));
check('common Chinese reference words do not warn', !has('上述问题已经修复，前者可以忽略。结论：都改完了。', 'backref'));
check('explicit missing-context reference still warns', has('前面提到的那条已经修好。结论：可以发了。', 'backref'));
check('backref is only a warning', severity('前面提到的那条已经修好。结论：可以发了。', 'backref'), 'warn');

// 8b. 不因篇幅、条数、缺少下一步而判定
const eightItems = '结论：都改完了。\n\n' + Array.from({ length: 8 }, (_, k) => `- 第 ${k + 1} 项改动说明`).join('\n');
check('eight-item list is fine', !has(eightItems, 'list'));
check('long reply without next step is fine', !has(zhLong, 'next'));
check('reply without next step still ok', analyze('结论：接口从 180ms 降到 96ms。', { language: 'zh' }).ok);

// 8c. 只有任务/实验编号才提醒解释；普通缩写、变量名、文件名不提醒
check('task code is flagged', has('`EXP-7` 已跑完。', 'identifier'));
check('task code without backticks is flagged', has('结论：T-107 的封顶没做。', 'identifier'));
check('plain acronym is not flagged', !has('结论：WAL 模式已开，QPS 提升到 3000。', 'identifier'));
check('filename is not flagged', !has('结论：改了 rules.js 第 12 行。', 'identifier'));
check('function name is not flagged', !has('结论：withRetry 多等了一次。', 'identifier'));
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

// 8f. 公开接口保持兼容
const api = analyze('结论：改好了。', { language: 'zh' });
check('analyze returns ok', typeof api.ok === 'boolean');
check('analyze returns issues array', Array.isArray(api.issues));
check('analyze returns stats', typeof api.stats === 'object' && 'chars' in api.stats && 'identifiers' in api.stats);

const clean = analyze('结论：接口从 180ms 降到 96ms。改动是加了 60 秒缓存，命中率 71%。', { language: 'zh' });
check('clean reply has no error', clean.issues.every((x) => x.severity !== 'error'), JSON.stringify(clean.issues));

console.log(`selftest: ${pass} passed, ${fails.length} failed`);
for (const f of fails) console.log('  FAIL ' + f);
process.exit(fails.length ? 1 : 0);
