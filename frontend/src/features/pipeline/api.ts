import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api } from '@/lib/api'
import { stageChangeMessage, type StageKey } from '@/features/deals/stages'
import type { Deal, MoveResult } from '@/features/deals/types'
import { applyMove } from '@/features/pipeline/board'
import type { Board } from '@/features/pipeline/types'

export const boardKey = ['pipeline'] as const

export function useBoard() {
  return useQuery({ queryKey: boardKey, queryFn: () => api.get<Board>('/pipeline') })
}

type Move = { deal: Deal; stage: StageKey; index: number; today: string }

/** Moves a card at once, saves in the background, and puts it back if the save fails. */
export function useMoveDeal() {
  const queryClient = useQueryClient()
  return useMutation<MoveResult, Error, Move, { previous: Board | undefined }>({
    mutationFn: ({ deal, stage, index }) => api.post<MoveResult>(`/deals/${deal.id}/move`, { stage, index }),
    onMutate: ({ deal, stage, index, today }) => {
      // Synchronous, so the card never jumps back between the drop and the save.
      void queryClient.cancelQueries({ queryKey: boardKey })
      const previous = queryClient.getQueryData<Board>(boardKey)
      if (previous) queryClient.setQueryData(boardKey, applyMove(previous, deal.id, stage, index, today))
      return { previous }
    },
    onError: (_error, { deal }, context) => {
      if (context?.previous) queryClient.setQueryData(boardKey, context.previous)
      toast(`Couldn't move ${deal.name}. It's back where it was.`)
    },
    onSuccess: (result, { deal }) => {
      if (result.deal.stage !== deal.stage) {
        toast(stageChangeMessage(result.deal.name, result.deal.stage, result.effects, result.deal.close_date))
      }
    },
    onSettled: () => queryClient.invalidateQueries(),
  })
}
