import './style.css'

type ScriptLog = { seq: number; level: string; text: string; kind: string; url: string }

const list = document.querySelector<HTMLElement>('#logs')!
const status = document.querySelector<HTMLElement>('#status')!
const clear = document.querySelector<HTMLButtonElement>('#clear')!
let cursor = 0
let total = 0
let polling = false

function append(log: ScriptLog) {
  const row = document.createElement('p')
  row.className = `entry level-${log.level}`
  const meta = document.createElement('span')
  meta.className = 'meta'
  meta.textContent = `${log.kind || 'script'} · ${log.level}${log.url ? ` · ${log.url}` : ''}`
  const text = document.createElement('span')
  text.className = 'text'
  text.textContent = log.text
  row.append(meta, text)
  list.append(row)
  total++
}

async function poll() {
  if (polling) return
  polling = true
  try {
    const response = await chrome.runtime.sendMessage({ type: 'GET_LOGS', since: cursor })
    if (!response?.ok) throw new Error(response?.error || 'Unable to read script logs')
    for (const log of response.data.logs as ScriptLog[]) {
      append(log)
      cursor = Math.max(cursor, log.seq)
    }
    status.textContent = `${total} log(s)`
  } catch (error) {
    status.textContent = String(error)
  } finally {
    polling = false
  }
}

clear.addEventListener('click', async () => {
  try {
    const response = await chrome.runtime.sendMessage({ type: 'CLEAR_LOGS' })
    if (!response?.ok) throw new Error(response?.error || 'Unable to clear script logs')
    cursor = response.data.seq
    total = 0
    list.replaceChildren()
    status.textContent = '0 log(s)'
  } catch (error) {
    status.textContent = String(error)
  }
})

void poll()
const timer = setInterval(() => { void poll() }, 500)
window.addEventListener('pagehide', () => clearInterval(timer), { once: true })
