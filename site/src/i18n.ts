import type { Lang, Route } from './content/types'

export const defaultLang: Lang = 'zh'

/** Prefix a site-root path with the Astro base configured for deployment. */
export function withBase(path: string): string {
  if (!path.startsWith('/')) return path
  const base = import.meta.env.BASE_URL.endsWith('/')
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL}/`
  return `${base}${path.slice(1)}`
}

/** Directory-style URLs so every static host resolves them without rewrites. */
export function href(lang: Lang, route: Route, hash?: string): string {
  const prefix = lang === 'zh' ? '' : '/en'
  const path = route === 'home' ? `${prefix}/` : `${prefix}/${route}/`
  const url = withBase(path)
  return hash ? `${url}#${hash}` : url
}

export const ui = {
  zh: {
    skip: '跳到主要内容',
    brand: 'Vite React Chrome Extension',
    brandNote: 'MV3',
    nav: { home: '首页', features: '功能', guide: '使用指南' },
    langLabel: '语言',
    langs: { zh: '中文', en: 'EN' },
    onThisPage: '本页目录',
    limits: '注意事项',
    verify: '验证',
    copy: '复制',
    copied: '已复制',
    statusReady: '现有',
    statusOff: '不支持',
    more: '查看详情',
    repo: '仓库',
    docs: '示例与源码',
    footerNote: '模板使用 React 和 TypeScript。单独接入 Vite 插件时，也可以用原生 DOM 写扩展。',
  },
  en: {
    skip: 'Skip to content',
    brand: 'Vite React Chrome Extension',
    brandNote: 'MV3',
    nav: { home: 'Home', features: 'Features', guide: 'Guide' },
    langLabel: 'Language',
    langs: { zh: '中文', en: 'EN' },
    onThisPage: 'On this page',
    limits: 'Notes',
    verify: 'Verify',
    copy: 'Copy',
    copied: 'Copied',
    statusReady: 'Available',
    statusOff: 'Not supported',
    more: 'Read more',
    repo: 'Repository',
    docs: 'Examples and source',
    footerNote: 'The starter uses React and TypeScript. The Vite plugin also works with plain DOM APIs.',
  },
} as const satisfies Record<Lang, Record<string, unknown>>

export const repoUrl = 'https://github.com/wenqi42/vite-react-chrome-extension-template-plugin'
export const repoBranch = 'master'
export const repoDocs = [
  { label: 'React', path: 'examples/basic-extension' },
  { label: 'Vanilla JS', path: 'examples/vanilla-extension' },
  { label: 'Side panel', path: 'examples/network-rewrite-extension' },
  { label: 'AI Skills', path: 'packages/skills' },
]
