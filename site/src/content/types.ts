export type Lang = 'zh' | 'en'
export type Route = 'home' | 'features' | 'guide'

export type Block =
  | { kind: 'image'; src: string; alt: string }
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
