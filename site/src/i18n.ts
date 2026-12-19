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
    brand: 'XT/CORE',
    brandNote: 'VITE × CHROME MV3',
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
    docs: '仓库文档',
    footerNote: '静态文档站点，不加载扩展产物，也不代表扩展运行时验收。',
    builtWith: 'Astro · Tailwind CSS 4',
  },
  en: {
    skip: 'Skip to content',
    brand: 'XT/CORE',
    brandNote: 'VITE × CHROME MV3',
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
    docs: 'Repository docs',
    footerNote: 'A static documentation site: it loads no extension output and is not runtime validation.',
    builtWith: 'Astro · Tailwind CSS 4',
  },
} as const satisfies Record<Lang, Record<string, unknown>>

export const repoUrl = 'https://github.com/wenqi42/vite-react-chrome-extension-template-plugin'
export const repoBranch = 'master'
export const repoDocs = [
  { label: 'README.md', path: 'README.md' },
  { label: 'README.zh-CN.md', path: 'README.zh-CN.md' },
  { label: 'docs/acceptance-matrix.md', path: 'docs/acceptance-matrix.md' },
  { label: 'docs/feature-roadmap.md', path: 'docs/feature-roadmap.md' },
]
