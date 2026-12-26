import type { Lang, Route } from './content/types'
import { href, ui, withBase } from './i18n'

export const siteName = 'Vite React Chrome Extension'
export const authorName = 'wenqi42'
export const authorUrl = 'https://github.com/wenqi42'
export const repositoryUrl =
  'https://github.com/wenqi42/vite-react-chrome-extension-template-plugin'
export const licenseUrl = `${repositoryUrl}/blob/master/LICENSE`

export const languageTag = { zh: 'zh-CN', en: 'en' } as const
export const ogLocale = { zh: 'zh_CN', en: 'en_US' } as const

export const ogImage = {
  path: '/og-cover.png',
  type: 'image/png',
  width: 1200,
  height: 630,
} as const

export const ogVideo = {
  path: '/hero-demo.mp4',
  type: 'video/mp4',
  width: 1280,
  height: 720,
} as const

export const ogImageAlt = {
  zh: 'Vite React Chrome Extension：Write less manifest.，以及 React + TypeScript、Content-script HMR、Doctor、Agent Skills 标签',
  en: 'Vite React Chrome Extension: Write less manifest. Tags for React + TypeScript, Content-script HMR, Doctor and Agent Skills',
} as const

export const siteDescription = {
  zh: '用 Vite、React 和 TypeScript 开发 Chrome MV3 扩展的脚手架与 Vite 插件。自动生成 Manifest、推导 API 权限、改写脚本路径，内置内容脚本 HMR、Doctor 诊断和 Agent Skills。',
  en: 'A Vite plugin and React + TypeScript starter for Chrome MV3 extensions. Generate the manifest, infer API permissions and rewrite script paths, with content-script HMR, Doctor diagnostics and Agent Skills.',
} as const

export const robotsContent =
  'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'

export const keywords: Record<Lang, Record<Route, string>> = {
  zh: {
    home: 'Chrome 扩展开发, Chrome MV3, Manifest V3, Vite Chrome 扩展, Vite 插件, React Chrome 扩展, TypeScript, Chrome 扩展脚手架, 自动生成 manifest, API 权限推导, 内容脚本 HMR, Extension Doctor, Agent Skills',
    guide: 'Chrome 扩展教程, Vite Chrome 扩展, React Chrome 扩展, 创建 Chrome 扩展, 已有 Vite 项目, popup, content script, 动态脚本, Manifest V3, Chrome 插件开发',
    features: 'Chrome 扩展构建, Manifest V3, 生成 manifest.json, 页面入口发现, Chrome API 权限推导, 内容脚本, 热更新, React Fast Refresh, Extension Doctor',
  },
  en: {
    home: 'Chrome extension starter, Chrome MV3, Manifest V3, Vite Chrome extension, Vite plugin, React Chrome extension, TypeScript, Chrome extension scaffold, generate manifest, API permission inference, content-script HMR, Extension Doctor, Agent Skills',
    guide: 'Chrome extension tutorial, Vite Chrome extension, React Chrome extension, create Chrome extension, existing Vite project, popup, content script, dynamic scripts, Manifest V3, Chrome plugin development',
    features: 'Chrome extension build, Manifest V3, generate manifest.json, page entry discovery, Chrome API permission inference, content scripts, HMR, React Fast Refresh, Extension Doctor',
  },
}

const sectionName: Record<Lang, Record<Exclude<Route, 'home'>, string>> = {
  zh: { guide: '使用指南', features: '功能' },
  en: { guide: 'Guide', features: 'Features' },
}

interface JsonLdInput {
  origin: URL
  lang: Lang
  route: Route
  title: string
  description: string
}

/**
 * Build one JSON-LD graph per page: the site, the open-source project, its
 * author and the current page (plus an article and breadcrumb for docs).
 */
export function buildJsonLd({ origin, lang, route, title, description }: JsonLdInput) {
  const homeUrl = new URL(href(lang, 'home'), origin).href
  const rootUrl = new URL(withBase('/'), origin).href
  const pageUrl = new URL(href(lang, route), origin).href
  const imageUrl = new URL(withBase(ogImage.path), origin).href

  const personId = authorUrl
  const websiteId = `${rootUrl}#website`
  const softwareId = `${rootUrl}#software`
  const imageId = `${rootUrl}#social-image`
  const webpageId = `${pageUrl}#webpage`

  const image = {
    '@type': 'ImageObject',
    '@id': imageId,
    url: imageUrl,
    contentUrl: imageUrl,
    width: ogImage.width,
    height: ogImage.height,
    caption: ogImageAlt[lang],
    encodingFormat: ogImage.type,
  }

  const webPage = {
    '@type': 'WebPage',
    '@id': webpageId,
    url: pageUrl,
    name: title,
    description,
    inLanguage: languageTag[lang],
    isPartOf: { '@id': websiteId },
    about: { '@id': softwareId },
    primaryImageOfPage: { '@id': imageId },
    keywords: keywords[lang][route],
  }

  const graph: Record<string, unknown>[] = [
    {
      '@type': 'Person',
      '@id': personId,
      name: authorName,
      url: authorUrl,
      sameAs: [authorUrl],
    },
    {
      '@type': 'WebSite',
      '@id': websiteId,
      url: rootUrl,
      name: siteName,
      alternateName: 'Vite React Chrome Extension Plugin & Template',
      description: siteDescription[lang],
      inLanguage: ['zh-CN', 'en'],
      publisher: { '@id': personId },
    },
    {
      '@type': 'SoftwareSourceCode',
      '@id': softwareId,
      name: siteName,
      description: siteDescription[lang],
      url: rootUrl,
      codeRepository: repositoryUrl,
      license: licenseUrl,
      programmingLanguage: ['TypeScript', 'JavaScript'],
      runtimePlatform: 'Chrome Manifest V3',
      keywords: keywords[lang].home,
      isAccessibleForFree: true,
      author: { '@id': personId },
      sameAs: [repositoryUrl],
    },
    image,
    webPage,
  ]

  if (route !== 'home') {
    graph.push(
      {
        '@type': 'TechArticle',
        '@id': `${pageUrl}#article`,
        headline: title,
        description,
        url: pageUrl,
        mainEntityOfPage: { '@id': webpageId },
        inLanguage: languageTag[lang],
        isPartOf: { '@id': websiteId },
        about: { '@id': softwareId },
        image: { '@id': imageId },
        author: { '@id': personId },
        publisher: { '@id': personId },
        keywords: keywords[lang][route],
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${pageUrl}#breadcrumb`,
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: ui[lang].nav.home,
            item: homeUrl,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: sectionName[lang][route],
            item: pageUrl,
          },
        ],
      },
    )
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  }
}
