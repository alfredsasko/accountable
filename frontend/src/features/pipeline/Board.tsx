import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  closestCenter,
  getFirstCollision,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core'
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { matches } from '@/lib/search'
import { stageName, type StageKey } from '@/features/deals/stages'
import type { Deal } from '@/features/deals/types'
import Column from '@/features/pipeline/Column'
import { LiftedCard } from '@/features/pipeline/DealCard'
import { boardIndex, placeOf } from '@/features/pipeline/board'
import { useMoveDeal } from '@/features/pipeline/api'
import type { Board as BoardData } from '@/features/pipeline/types'
import styles from './Board.module.css'

type Items = Record<StageKey, number[]>

type Props = {
  board: BoardData
  query: string
  today: string
  onAdd: (stage: StageKey) => void
}

/** Search filters the cards by deal name, organization or contact. */
export function dealMatches(deal: Deal, query: string): boolean {
  return matches(query, [deal.name, deal.organization?.name, deal.main_contact?.name])
}

const stageOf = (id: UniqueIdentifier): StageKey | null =>
  typeof id === 'string' && id.startsWith('column:') ? (id.slice(7) as StageKey) : null

/** The board, following dnd-kit's "multiple containers" pattern. */
export default function Board({ board, query, today, onAdd }: Props) {
  const move = useMoveDeal()
  const dealsById = useMemo(() => new Map(board.columns.flatMap((c) => c.deals.map((d) => [d.id, d] as const))), [board])
  const shown = useMemo(
    () => Object.fromEntries(board.columns.map((c) => [c.stage, c.deals.filter((d) => dealMatches(d, query)).map((d) => d.id)])) as Items,
    [board, query],
  )

  // While a card is dragged, and until the moved board arrives, the cards'
  // order comes from here rather than from the board.
  const [items, setItems] = useState<Items | null>(null)
  const [activeId, setActiveId] = useState<number | null>(null)
  const itemsRef = useRef<Items | null>(null)
  itemsRef.current = items
  const waitingFor = useRef<BoardData | null>(null)
  const lastOverId = useRef<UniqueIdentifier | null>(null)
  const current = items ?? shown

  useEffect(() => {
    if (waitingFor.current && waitingFor.current !== board) {
      waitingFor.current = null
      setItems(null)
    }
  }, [board])

  const findStage = useCallback(
    (id: UniqueIdentifier, from: Items): StageKey | null => {
      const column = stageOf(id)
      if (column) return column
      return (Object.keys(from) as StageKey[]).find((s) => from[s].includes(Number(id))) ?? null
    },
    [],
  )

  const sensors = useSensors(
    // A click still opens the deal: dragging starts after 5px.
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] },
    }),
  )

  // Over a column with cards, the nearest card in it; otherwise the column.
  const collisionDetection: CollisionDetection = useCallback(
    (args) => {
      const within = pointerWithin(args)
      const hits = within.length > 0 ? within : rectIntersection(args)
      let overId = getFirstCollision(hits, 'id')
      if (overId != null) {
        const column = stageOf(overId)
        const working = itemsRef.current ?? shown
        if (column && working[column].length > 0) {
          const cards = args.droppableContainers.filter((c) => working[column].includes(Number(c.id)))
          overId = closestCenter({ ...args, droppableContainers: cards })[0]?.id ?? overId
        }
        lastOverId.current = overId
        return [{ id: overId }]
      }
      return lastOverId.current != null ? [{ id: lastOverId.current }] : []
    },
    [shown],
  )

  const onDragStart = ({ active }: DragStartEvent) => {
    setActiveId(Number(active.id))
    setItems(shown)
  }

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return
    setItems((previous) => {
      const working = previous ?? shown
      const from = findStage(active.id, working)
      const to = findStage(over.id, working)
      if (!from || !to || from === to) return previous
      const id = Number(active.id)
      const target = [...working[to]]
      const overIndex = target.indexOf(Number(over.id))
      let at = target.length
      if (overIndex >= 0) {
        const translated = active.rect.current.translated
        const below = translated ? translated.top > over.rect.top + over.rect.height / 2 : false
        at = overIndex + (below ? 1 : 0)
      }
      target.splice(at, 0, id)
      return { ...working, [from]: working[from].filter((x) => x !== id), [to]: target }
    })
  }

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null)
    lastOverId.current = null
    const id = Number(active.id)
    const deal = dealsById.get(id)
    const working = itemsRef.current ?? shown
    const stage = findStage(active.id, working)
    if (!deal || !over || !stage) {
      setItems(null)
      return
    }
    let order = working[stage]
    if (findStage(over.id, working) === stage) {
      const from = order.indexOf(id)
      const to = order.indexOf(Number(over.id))
      if (to >= 0 && from !== to) order = arrayMove(order, from, to)
    }
    // The index counts all of the column's cards, even when a search hides some.
    const all = board.columns.find((c) => c.stage === stage)!.deals.map((d) => d.id).filter((x) => x !== id)
    const index = boardIndex(all, order, id)
    const place = placeOf(board, id)
    if (place && place.stage === stage && place.index === index) {
      setItems(null)
      return
    }
    waitingFor.current = board
    setItems({ ...working, [stage]: order })
    move.mutate({ deal, stage, index, today })
  }

  const onDragCancel = () => {
    setActiveId(null)
    setItems(null)
  }

  const name = (id: UniqueIdentifier) => dealsById.get(Number(id))?.name ?? 'The deal'
  const where = (id: UniqueIdentifier) => {
    const stage = findStage(id, itemsRef.current ?? shown)
    return stage ? stageName(stage) : 'the board'
  }
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${name(active.id)}.`,
    onDragOver: ({ active, over }) => (over ? `${name(active.id)} is in ${where(over.id)}.` : `${name(active.id)} is outside the columns.`),
    onDragEnd: ({ active, over }) => (over ? `${name(active.id)} dropped in ${where(over.id)}.` : `${name(active.id)} put back.`),
    onDragCancel: ({ active }) => `Moving ${name(active.id)} was cancelled.`,
  }

  const active = activeId !== null ? dealsById.get(activeId) : undefined

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            'To move a deal, press Space. Use the arrow keys to move it, then press Space to drop it, or Escape to put it back. Press Enter to open the deal.',
        },
      }}
    >
      <div className={styles.board}>
        {board.columns.map((column) => (
          <Column
            key={column.stage}
            column={column}
            deals={current[column.stage].map((id) => dealsById.get(id)).filter((d): d is Deal => !!d)}
            onAdd={onAdd}
          />
        ))}
      </div>
      <DragOverlay>{active ? <LiftedCard deal={active} /> : null}</DragOverlay>
    </DndContext>
  )
}

