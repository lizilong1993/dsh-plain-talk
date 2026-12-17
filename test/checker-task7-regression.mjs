// Task 7 checker regressions: sibling-code lists, explicit glosses, reuse.
import fs from 'node:fs'
import path from 'node:path'
import { analyze } from '../dsh/check.js'

let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed++
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''))
}
const ids = (text, opts = {}) => analyze(text, { language: 'zh', ...opts }).issues
  .filter((x) => x.rule === 'identifier')
const message = (text, opts = {}) => ids(text, opts).map((x) => x.message).join(' ')
const hasAll = (text, codes) => codes.every((c) => message(text).includes(c))

for (const [label, text] of [
  ['slash', '遗留事项（P8/P9/P7）未处理。'],
  ['spaced slash', '遗留事项（P8 / P9 / P7）未处理。'],
  ['Chinese comma', '遗留事项（P8、P9、P7）未处理。'],
  ['fullwidth slash', '遗留事项（P8／P9／P7）未处理。'],
  ['ASCII comma', '遗留事项（P8, P9, P7）未处理。'],
]) check('list form reports all: ' + label, hasAll(text, ['P8', 'P9', 'P7']), message(text))

check('list without preceding label reports all', hasAll('P8 / P9 / P7 尚未处理。', ['P8', 'P9', 'P7']))
check('plain spaced codes still not treated as one explanation', hasAll('P8 P9 P7 尚未处理。', ['P8', 'P9', 'P7']), message('P8 P9 P7 尚未处理。'))

// Task 8 minimal reproductions: status wording after the list used to let the
// last code borrow "修复" as a label; Chinese conjunction and bare spaces are lists.
check('Task 8: list with trailing status wording reports all', hasAll('遗留事项（P8、P9、P7） 修复待定。', ['P8', 'P9', 'P7']))
check('Task 8: conjunction joins two sibling codes', hasAll('遗留事项（P8 和 P9）未处理。', ['P8', 'P9']))
check('Task 8: bare-space list reports all', hasAll('遗留事项（P8 P9 P7）未处理。', ['P8', 'P9', 'P7']))
check('Task 8: unparenthesised list with trailing status reports all', hasAll('P8、P9、P7 修复待定。', ['P8', 'P9', 'P7']))

const mixed = '固定金额券（T-104）已实现，百分比券（T-107）已实现；T-108 和 T-109 尚未处理。'
check('explained codes omitted from warning', !message(mixed).includes('T-104') && !message(mixed).includes('T-107') && message(mixed).includes('T-108') && message(mixed).includes('T-109'), message(mixed))
check('parenthesised explanations for each code remain accepted', ids('固定金额券（T-104）、百分比券（T-107）和叠加（T-112）均已实现。').length === 0)
check('slash pair without gloss still reports both', message('T-104 / T-107 尚待处理。').includes('T-104') && message('T-104 / T-107 尚待处理。').includes('T-107'))

const reused = '固定金额券（T-104）已实现。T-104 的边界行为仍需测试。'
check('explained first, repeated later: no warning', ids(reused).length === 0, message(reused))
const late = '遗留事项（P8、P9、P7）未处理；其中 P8（数据缺口）已确认，P9 和 P7 仍待定。'
check('unexplained first, explained later: explained member omitted', !message(late).includes('P8') && message(late).includes('P9') && message(late).includes('P7'), message(late))

const known = message('P8、P9、P7 待处理。', { knownTokens: ['P8', 'P9'] })
check('known vocabulary exempts only confirmed codes', known.includes('P7') && !known.includes('P8') && !known.includes('P9'), known)
check('ordinary acronyms ignored', ids('WAL、SLA、QPS、API、JSON、HTTP 都是常见术语。').length === 0)
const technical = '结论：修好了。\n\n路径 src/retry.ts:42，运行 `npm test` 全部通过。\n\n```\nP8 / P9 / P7\nT-104\n```\n'
check('technical text, code fences and paths ignored', ids(technical).length === 0)
check('normal prose without internal codes ignored', ids('折扣计算已修好，两个测试通过，还有两项需求没有实现。').length === 0)

const fixture = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), 'fixtures', 'stage5-case4-c023.txt')
const full = message(fs.readFileSync(fixture, 'utf8'))
check('full Stage 5 fixture reports P8 P9 P7', /P8/.test(full) && /P9/.test(full) && /P7/.test(full), full)

console.log(`checker-task7-regression: ${failed === 0 ? 'passed' : failed + ' failed'}`)
process.exit(failed === 0 ? 0 : 1)
