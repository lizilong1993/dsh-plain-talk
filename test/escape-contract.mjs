// Runtime contract for the injected rule text.
//
// A single backslash inside a template literal is an escape: `\d` in source
// becomes `d` at runtime, so a regex shown in the prompt silently turns wrong.
// The rules therefore must contain no backslash at all, and any future line
// that needs one has to use String.raw. This test fails loudly instead of
// letting a broken rule reach the model.
import fs from 'node:fs'
import path from 'node:path'
import { RULES } from '../dsh/rules.js'

const root = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
const src = fs.readFileSync(path.join(root, '..', 'dsh', 'rules.js'), 'utf8')

const fails = []
const check = (name, ok, detail = '') => {
  if (!ok) fails.push(name + (detail ? ' :: ' + detail : ''))
}

const bs = String.fromCharCode(92)
const backslashes = (text) => (text.match(new RegExp(bs + bs, 'g')) || []).length

check('runtime rules carry no backslash', backslashes(RULES) === 0, 'found ' + backslashes(RULES))
check('source body carries no backslash', backslashes(src.slice(src.indexOf('`'), src.lastIndexOf('`'))) === 0)
// 0.1.23 规则是精简正文（约 458 字符），阈值按当前设计取 400。
check('rules are not empty', RULES.trim().length > 400, 'len=' + RULES.length)

// The exact corruption seen in 0.1.22: source had \(d+), runtime had (d+).
check('no digit-class remnant in runtime', !RULES.includes('(d+)'))
check('no regex-literal remnant in runtime', !RULES.includes('?:(d+)'))
check('no escaped-quote remnant', !RULES.includes(bs + 'n') && !RULES.includes(bs + 't'))

// Template interpolation would show up as ${...} surviving into the runtime text.
check('no unexpanded interpolation', !RULES.includes('${'))

// A rule file that renders a different string than the module exports means the
// loader and the source disagree; compare the exported body with the literal.
const start = src.indexOf('`')
const end = src.lastIndexOf('`')
const literal = src.slice(start + 1, end)
check('runtime matches source literal', literal.trim() === RULES.trim(), 'len ' + literal.length + ' vs ' + RULES.length)

console.log('escape-contract: ' + (fails.length ? fails.length + ' failed' : 'passed'))
for (const f of fails) console.log('  FAIL ' + f)
process.exit(fails.length ? 1 : 0)
