const LEVELS = ['log', 'info', 'warn', 'error', 'debug']

function describe(value) {
  if (typeof value === 'string') return value
  if (value instanceof Error) return `${value.name}: ${value.message}`
  try {
    const json = JSON.stringify(value)
    return json === undefined ? String(value) : json
  } catch {
    try {
      return String(value)
    } catch {
      return '[unserializable]'
    }
  }
}

function forward(id, level, args) {
  try {
    parent.postMessage({ type: 'SANDBOX_LOG', id, level, text: args.map(describe).join(' ') }, '*')
  } catch {
    // Forwarding must never break the script.
  }
}

// Scripts receive a run-scoped `console` parameter: the five common levels are
// forwarded to the extension, every other console method keeps using the
// native console, and no console call can make a script fail.
function createConsole(id) {
  const proxy = {}
  for (const key of Object.keys(console)) {
    if (typeof console[key] === 'function') proxy[key] = console[key].bind(console)
  }
  for (const level of LEVELS) {
    proxy[level] = (...args) => {
      try {
        console[level]?.(...args)
      } catch {
        // A broken native console must not break the script.
      }
      forward(id, level, args)
    }
  }
  return proxy
}

window.addEventListener('message', async event => {
  if (event.source !== parent || event.data?.type !== 'RUN_SANDBOX_SCRIPT') return
  const { id, code, body, headers, request } = event.data
  try {
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor
    const result = await new AsyncFunction('body', 'headers', 'request', 'console', `'use strict';\n${code}`)(body, headers, request, createConsole(id))
    parent.postMessage({ type: 'SANDBOX_RESULT', id, ok: true, result }, '*')
  } catch (error) {
    parent.postMessage({ type: 'SANDBOX_RESULT', id, ok: false, error: String(error) }, '*')
  }
})
