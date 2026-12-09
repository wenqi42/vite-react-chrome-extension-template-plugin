import React from 'react'
import { createRoot } from 'react-dom/client'
import './sidepanel.css'

const text = (key: string, fallback: string) =>
  chrome.i18n?.getMessage(key) || fallback

function SidePanel() {
  return (
    <main className="min-h-screen min-w-[320px] bg-slate-900 p-6 font-sans text-slate-50">
      <span className="text-xs uppercase tracking-widest text-blue-300">
        Vite + React + Chrome
      </span>
      <h1 className="my-3 text-2xl font-bold">
        {text('sidepanelTitle', 'Side panel')}
      </h1>
      <p className="leading-relaxed text-slate-300">
        {text(
          'sidepanelBody',
          'Edit modules/sidepanel/index.tsx to build this panel.',
        )}
      </p>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SidePanel />
  </React.StrictMode>,
)
