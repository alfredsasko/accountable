import { describe, expect, it } from 'vitest'
import { makeQueryClient } from '@/app/queryClient'
import { ApiError } from '@/lib/api'

const queries = () => makeQueryClient().getDefaultOptions().queries!
const retry = (failures: number, error: unknown) =>
  (queries().retry as (n: number, e: unknown) => boolean)(failures, error)
const delay = (attempt: number) =>
  (queries().retryDelay as (n: number, e: unknown) => number)(attempt, new ApiError('Down', { status: 500 }))

describe('queryClient', () => {
  it('retries server errors and an unreachable server, three times at most', () => {
    expect(retry(0, new ApiError('Down', { status: 500 }))).toBe(true)
    expect(retry(2, new ApiError("Can't reach", { unreachable: true }))).toBe(true)
    expect(retry(3, new ApiError('Down', { status: 500 }))).toBe(false)
  })

  it("doesn't retry answers that won't change, like a 404", () => {
    expect(retry(0, new ApiError('Not found', { status: 404 }))).toBe(false)
    expect(retry(0, new ApiError('Invalid', { status: 422 }))).toBe(false)
  })

  it('waits longer between each retry, up to 8 seconds', () => {
    expect([0, 1, 2, 3, 4].map(delay)).toEqual([1000, 2000, 4000, 8000, 8000])
  })

  it("doesn't retry saves or refetch on focus", () => {
    const options = makeQueryClient().getDefaultOptions()
    expect(options.mutations?.retry).toBe(false)
    expect(options.queries?.refetchOnWindowFocus).toBe(false)
  })
})
