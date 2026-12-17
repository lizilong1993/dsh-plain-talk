// Prompt section lifecycle: one section only, on/off via route, restored
// text equals RULES byte-for-byte (no duplicate accumulation).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pt-restore-'))
process.env.DSH_HOME = home
process.env.PLAIN_TALK_DEFAULT = 'on'
delete process.env.DSH_PROFILE
delete process.env.DSH_PROFILE_DIR
fs.writeFileSync(path.join(home, 'plain-talk.json'), JSON.stringify({ version: 1, sessions: {} }, null, 2))

const mod = await import('../dsh/index.js')
const { RULES } = await import('../dsh/rules.js')

const sections = []
const routes = []
const ctx = {
  effect(fn) { const d = fn(); return typeof d === 'function' ? d : () => {} },
  inject(services, fn) {
    if (Array.isArray(services) && services.includes('webServer')) {
      fn({ effect: (f) => f(), webServer: { register: (r) => { routes.push(r); return () => {} } } })
    }
    return () => {}
  },
  on() { return () => {} },
  systemPrompt: { section(s) { sections.push(s); return () => {} } },
  tools: { register() { return () => {} } },
  logger: { info() {}, warn() {}, error() {}, debug() {} },
}
mod.apply(ctx)

let failed = 0
const check = (name, ok, detail = '') => {
  if (!ok) failed++
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? ' :: ' + detail : ''))
}
const ruleSections = sections.filter((s) => s.name === 'plain-talk')
check('exactly one plain-talk prompt section', ruleSections.length === 1)
const ruleSection = ruleSections[0]
const sid = 'restore-test'
const text = () => ruleSection.text({ agent: { id: sid } })
check('enabled text equals RULES', text() === RULES)
check('repeated call does not accumulate', text() === RULES && text() === RULES)

const post = async (enabled) => {
  const req = {
    method: 'POST', url: '/plain-talk/state', socket: { remoteAddress: '127.0.0.1' },
    async *[Symbol.asyncIterator]() { yield Buffer.from(JSON.stringify({ sessionId: sid, enabled })) },
  }
  const res = { statusCode: 0, setHeader() {}, end(p) { this.body = JSON.parse(p) } }
  await routes[0].handler(req, res)
}
await post(false)
check('disabled removes the rule text', text() === '')
await post(true)
check('re-enabled text returns to RULES', text() === RULES)
check('still one section after toggle', sections.filter((s) => s.name === 'plain-talk').length === 1)

fs.rmSync(home, { recursive: true, force: true })
console.log('prompt-restore: ' + (failed === 0 ? 'passed' : failed + ' failed'))
process.exit(failed === 0 ? 0 : 1)
