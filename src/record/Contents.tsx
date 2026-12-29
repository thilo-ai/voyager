import { type RendererProps, UdcDataView, UdcI18nProvider, UdcProvider, createRendererRegistry, createUdcQueryClient } from '@jsudc/react'
import { cardsRenderer } from '@jsudc/react/cards'
import '@jsudc/react/styles.scoped.css'
import { Toaster, TooltipProvider } from '@jsudc/react/ui'
import { QueryClientProvider } from '@tanstack/react-query'
import { createContext, useContext, useMemo, useState } from 'react'
import { EngravedNumber } from '../EngravedNumber'
import { COLLECTION, type Item, type Kind, client, kinds } from './library'

/** How many cards of a group show before "Show all". */
const FIRST = 8

const Narrowed = createContext<{ kind: Kind | null; setKind: (kind: Kind | null) => void }>({ kind: null, setKind: () => {} })

function Card({ item }: { item: Item }) {
  const { kind, title, text, original, lang, by, place, length, number } = item
  return (
    <li className="card">
      {number && (
        <p className="card-number">
          <span>{number}</span>
          <EngravedNumber value={number} />
        </p>
      )}
      <h4>{title}</h4>
      {original && (
        <p className="card-original" lang={lang} dir="auto">
          {original}
        </p>
      )}
      {text && <p>{text}</p>}
      {(by || place || length) && (
        <p className="card-by">
          {by && <span>{kind === 'Greetings' ? `Spoken by ${by}` : by}</span>}
          {(place || length) && <span>{[place, length].filter(Boolean).join(', ')}</span>}
        </p>
      )}
    </li>
  )
}

function Group({ kind, items, open }: { kind: Kind; items: Item[]; open: boolean }) {
  const [all, setAll] = useState(false)
  const shown = open || all ? items : items.slice(0, FIRST)
  return (
    <section className="group" aria-labelledby={`group-${kind}`}>
      <h3 id={`group-${kind}`}>
        {kind} <span>{items.length}</span>
      </h3>
      <ul>
        {shown.map((item) => (
          <Card key={item.__meta.id} item={item} />
        ))}
      </ul>
      {!open && items.length > FIRST && (
        <button type="button" className="whole" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? `Show fewer ${kind.toLowerCase()}` : `Show all ${items.length} ${kind.toLowerCase()}`}
        </button>
      )}
    </section>
  )
}

/** jsudc's own cards come in one grid. These are grouped by kind. */
function GroupedCards({ data, search, onClearFilters }: RendererProps) {
  const { kind, setKind } = useContext(Narrowed)
  const items = data.rows as Item[]
  const groups = useMemo(() => kinds.map((name) => ({ name, items: items.filter((item) => item.kind === name) })), [items])

  if (data.error && items.length === 0)
    return (
      <p className="contents-note" role="alert">
        The list didn’t load.{' '}
        <button type="button" className="whole" onClick={data.refetch}>
          Try again
        </button>
      </p>
    )
  if (data.isLoading) return <p className="contents-note">Loading the list…</p>
  if (items.length === 0)
    return (
      <p className="contents-note">
        Nothing {kind ? `under ${kind}` : 'on the record'} matches “{search.trim()}”.{' '}
        <button
          type="button"
          className="whole"
          onClick={() => {
            setKind(null)
            onClearFilters()
          }}
        >
          Show everything
        </button>
      </p>
    )
  const open = kind !== null || search.trim() !== ''
  return groups.map((group) => group.items.length > 0 && <Group key={group.name} kind={group.name} items={group.items} open={open} />)
}

const renderers = createRendererRegistry({ ...cardsRenderer, component: GroupedCards })
const queries = createUdcQueryClient()

export default function Contents() {
  const [kind, setKind] = useState<Kind | null>(null)
  const narrowed = useMemo(() => ({ kind, setKind }), [kind])
  const choices = [null, ...kinds]
  return (
    <UdcProvider client={client} renderers={renderers}>
      <QueryClientProvider client={queries}>
        <UdcI18nProvider locale="en">
          <TooltipProvider>
            <Toaster>
              <Narrowed value={narrowed}>
                <UdcDataView
                  collection={COLLECTION}
                  height="content"
                  chrome={{ preset: 'embedded', filterBuilder: false, freshness: false, footer: false }}
                  filter={kind ? { field: 'kind', op: 'eq', value: kind } : undefined}
                  renderCount={({ total }) => <span role="status">{total === 1 ? '1 item' : `${total ?? 0} items`}</span>}
                  toolbarAfterSearch={
                    <div className="kinds" role="group" aria-label="Kind">
                      {choices.map((choice) => (
                        <button key={choice} type="button" aria-pressed={kind === choice} onClick={() => setKind(choice)}>
                          {choice ?? 'Everything'}
                        </button>
                      ))}
                    </div>
                  }
                />
              </Narrowed>
            </Toaster>
          </TooltipProvider>
        </UdcI18nProvider>
      </QueryClientProvider>
    </UdcProvider>
  )
}
