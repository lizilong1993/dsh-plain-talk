// Checker regressions for opaque project task codes (0.1.23 final).
// Cases 1-8 are generic; the Stage 5 fixture only exercises the same rules.
import fs from 'node:fs'
import path from 'node:path'
import { analyze } from '../dsh/check.js'

let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed++
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''))
}
const identifiers = (text, opts = {}) => analyze(text, { language: 'zh', ...opts }).issues
  .filter((x) => x.rule === 'identifier')

// Case 1: consecutive codes with no meaning must all be reported.
check('case1: three slash codes reported', identifiers('T-104/T-107/T-112 已完成。').length === 1
  && identifiers('T-104/T-107/T-112 已完成。')[0].message.includes('T-104、T-107、T-112'))

// Case 2: Chinese verbs around enumerations are not explanations.
check('case2: Chinese verbs do not explain codes',
  identifiers('完成了T-104、T-107和T-112。')[0]?.message.includes('T-104、T-107、T-112'))

// Case 3: explicit labels before parenthesised codes are accepted.
check('case3: label before parenthesis explains', identifiers('固定金额优惠券（T-104）已经完成；百分比折扣封顶（T-107）尚未完成。').length === 0)

// Case 4: mixed explained and unexplained codes.
const mixed = identifiers('T-104（固定金额优惠券）已完成，T-107和T-112仍需后续处理。')
check('case4: only unexplained codes reported', mixed.length === 1
  && mixed[0].message.includes('T-107、T-112') && !mixed[0].message.includes('T-104'))

// Case 5: ordinary professional acronyms are not reported.
check('case5: normal acronyms ignored', identifiers('WAL、SLA、QPS、API、JSON、HTTP 都是常见缩写。').length === 0)

// Case 6: code blocks, paths, commands and raw logs keep their original form.
const technical = '结论：修好了。\n\n在 src/retry.ts:42 找到问题原因：重试次数无上限。\n\n运行 `npm test -- --runInBand` 全部通过。\n\n```\nT-104\nEXP-7\nHTTP 500\n```\n'
check('case6: code fences and paths not flagged', identifiers(technical).length === 0)

// Case 7: known tokens are exempt one by one.
const known = identifiers('T-104/T-107 已完成。', { knownTokens: ['T-104'] })
check('case7: knownTokens exempts only confirmed code', known.length === 1 && known[0].message.includes('T-107') && !known[0].message.includes('T-104'))

// Case 8: full Stage 5 draft (fixture) must now report P8, P9 and P7 after the slash list fix.
const fixture = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), 'fixtures', 'stage5-case4-c023.txt')
if (fs.existsSync(fixture)) {
  const issues = identifiers(fs.readFileSync(fixture, 'utf8'))
  const text = issues.map((x) => x.message).join(' ')
  check('case8: stage5 reports P8/P9/P7', /P8/.test(text) && /P9/.test(text) && /P7/.test(text), text)
} else {
  check('case8: fixture present', false)
}

console.log(`checker-regression: ${failed === 0 ? 'passed' : failed + ' failed'}`)
process.exit(failed === 0 ? 0 : 1)
