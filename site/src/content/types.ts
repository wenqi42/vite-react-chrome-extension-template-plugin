export type Lang = 'zh' | 'en'
export type Route = 'home' | 'features' | 'guide'

export type Block =
  | { kind: 'text'; text: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'code'; filename?: string; code: string }
  | { kind: 'commands'; label?: string; lines: string[] }
  | { kind: 'table'; head: string[]; rows: string[][]; monoCols?: number[]; statusCol?: number }
  | { kind: 'note'; text: string }

export interface DocSection {
  id: string
  code: string
  title: string
  summary: string
  blocks: Block[]
  limits?: string[]
  verify?: string[]
}

export interface DocsContent {
  meta: { title: string; description: string }
  eyebrow: string
  title: string
  intro: string
  sections: DocSection[]
}

export interface HeroFact {
  value: string
  label: string
}

export interface HomeContent {
  meta: { title: string; description: string }
  hero: {
    eyebrow: string
    title: string[]
    subtitle: string
    primary: { label: string; route: Route; hash?: string }
    secondary: { label: string; route: Route; hash?: string }
    command: string
    facts: HeroFact[]
  }
  pipeline: {
    title: string
    inputs: { label: string; note: string }[]
    engine: string
    engineNote: string
    outputs: { label: string; note: string }[]
  }
  highlights: {
    code: string
    title: string
    text: string
    items: { title: string; text: string }[]
  }
  quickStart: {
    code: string
    title: string
    text: string
    steps: { title: string; text: string; commands: string[] }[]
  }
  featureGrid: {
    code: string
    title: string
    text: string
    items: { id: string; title: string; text: string }[]
  }
  cta: {
    code: string
    title: string
    text: string
    command: string
    primary: { label: string; route: Route; hash?: string }
    secondary: { label: string; route: Route; hash?: string }
  }
}
