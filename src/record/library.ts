import { type DescribeResponse, type ListRequest, type ListResponse, type Row, errKind, evaluateFilter, okKind } from '@jsudc/core'
import { UdcClient } from '@jsudc/core/client'
import contentsUrl from './contents.json?url'

/** One thing on the record, as `contents.json` has it. */
export interface Item extends Row {
  kind: Kind
  title: string
  text?: string
  /** The words of a greeting, and the language they are in. */
  original?: string
  lang?: string
  /** Who speaks, plays or took the picture. */
  by?: string
  place?: string
  length?: string
  /** The place of a picture on the record. */
  number?: number
}

/** In the order of the groups on the page. */
export const kinds = ['Messages', 'Greetings', 'Sounds', 'Music', 'Pictures'] as const
export type Kind = (typeof kinds)[number]

export const COLLECTION = 'golden_record'
const SEARCHED = ['kind', 'title', 'text', 'original', 'by', 'place'] as const

const description: DescribeResponse = {
  collection: COLLECTION,
  source_kind: 'memory',
  capabilities: {
    mutate: false,
    subscribe: false,
    total_count: true,
    schema_edit: false,
    config_edit: false,
    reindex: false,
    tree_reparent: false,
    source_yaml: false,
    paging: ['offset'],
    // The search below looks for every word on its own and ignores accents.
    search: 'source',
    supported_filter_ops: ['eq', 'in'],
  },
  schema: {
    version: '1',
    core_fields: [],
    field_order: [...SEARCHED, 'lang', 'length', 'number'],
    fields: {
      kind: { type: 'enum', values: [...kinds] },
      title: { type: 'string' },
      text: { type: 'text' },
      original: { type: 'text' },
      by: { type: 'string' },
      place: { type: 'string' },
      lang: { type: 'string' },
      length: { type: 'string' },
      number: { type: 'integer' },
    },
  },
  view: {
    default_renderer: 'cards',
    available_renderers: ['cards'],
    columns: [],
    // All of it at once: the groups need every row, and there are only a few hundred.
    page_size_default: 1000,
    pagination: 'infinite',
    default_column_width: 160,
    row_actions: [],
    search: { fields: [...SEARCHED], case_insensitive: true, placeholder: 'Try “whale” or “Bach”', debounce_ms: 120 },
  },
  filterable: { fields: [] },
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

let contents: Promise<{ item: Item; words: string }[]> | undefined

function load() {
  contents ??= fetch(contentsUrl)
    .then(async (response) => {
      if (!response.ok) throw new Error(`contents.json: HTTP ${response.status}`)
      const items = (await response.json()) as Item[]
      return items.map((item) => ({ item, words: plain(SEARCHED.map((field) => item[field] ?? '').join(' ')) }))
    })
    .catch((error: unknown) => {
      // The next request tries again.
      contents = undefined
      throw error
    })
  return contents
}

async function list({ filter, search = '', page }: ListRequest): Promise<ListResponse> {
  const wanted = plain(search).split(/\s+/).filter(Boolean)
  const found = (await load())
    .filter(({ item, words }) => wanted.every((word) => words.includes(word)) && evaluateFilter(filter, item))
    .map(({ item }) => item)
  const start = page?.offset ?? 0
  return { rows: found.slice(start, start + (page?.limit ?? found.length)), next_cursor: null, total: found.length }
}

/** Stands in for the server of the collection: the site has none, so the answers come from a file on it. */
const answer: typeof fetch = async (input, init) => {
  const action = String(input).split('/').pop()!
  const reply = (kind: string, payload: unknown) => Response.json({ kind, id: '', payload })
  if (action === 'describe') return reply(okKind(action), description)
  if (action === 'list') return reply(okKind(action), await list(JSON.parse(String(init?.body)) as ListRequest))
  return reply(errKind(action), { code: 'unsupported_op', message: `The record has no ${action}` })
}

export const client = new UdcClient({ httpUrl: '', fetch: answer })
