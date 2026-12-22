import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { diagnoseExtension, runDoctorCli } from '../doctor.js'

async function run(args: string[]) {
  const output: string[] = []
  const code = await runDoctorCli(args, (text) => output.push(text))
  return { code, text: output.join('\n') }
}

describe('Doctor CLI arguments', () => {
  it.each(['-h', '--help'])('returns %s help through the caller without terminating the host', async (flag) => {
    const { code, text } = await run([flag])
    expect(code).toBe(0)
    for (const option of ['--root', '--dist', '--dev-url', '--cdp', '--extension-id', '--timeout-ms', '--json']) {
      expect(text).toContain(option)
    }
  })

  it.each(['separate', 'equals'])('matches the API for a spaced path with %s arguments', async (style) => {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'doctor project ')))
    try {
      const dist = 'unpacked extension'
      fs.mkdirSync(path.join(root, dist))
      fs.writeFileSync(path.join(root, dist, 'manifest.json'), JSON.stringify({
        manifest_version: 3, name: 'Doctor CLI', version: '1.0.0', permissions: ['storage'],
      }))
      const expected = await diagnoseExtension({ root, dist })
      expect(expected.ok).toBe(true)
      const args = style === 'equals' ? [`--dist=${dist}`] : ['--dist', dist]
      const { code, text } = await run(['--root', root, ...args, '--json'])
      expect(code).toBe(0)
      expect(JSON.parse(text)).toEqual(expected)
    } finally {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  it.each(['--dist=', '--timeout-ms', '--timeout-ms=NaN', '--timeout-ms=0', '--unknown=1'])(
    'returns one CLI_INVALID JSON report for %s', async (option) => {
      const { code, text } = await run([option, '--json'])
      expect(code).toBe(1)
      expect(JSON.parse(text)).toMatchObject({
        ok: false,
        issues: expect.arrayContaining([expect.objectContaining({ code: 'CLI_INVALID', level: 'error' })]),
      })
    },
  )
})
