import React from 'react'
import { createRoot } from 'react-dom/client'
import './devtools.css'

const text = (key: string, fallback: string) =>
  chrome.i18n?.getMessage(key) || fallback

function DevTools() {
  return (
    <main className="min-h-screen bg-slate-900 p-4 font-sans text-slate-50">
      <h1 className="mb-2 text-lg font-bold">
        {text('devtoolsTitle', 'DevTools panel')}
      </h1>
      <p className="text-slate-300">
        {text(
          'devtoolsBody',
          'Edit modules/devtools/index.tsx to extend Chrome DevTools.',
        )}
      </p>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <DevTools />
  </React.StrictMode>,
)

// Inside Chrome DevTools this page can register a panel; opened as a normal tab
// it stays a plain extension page.
if (typeof chrome.devtools !== 'undefined' && chrome.devtools.panels) {
  chrome.devtools.panels.create(
    text('extName', 'Extension'),
    '',
    'modules/devtools/index.html',
    () => {},
  )
}
