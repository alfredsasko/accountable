import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Facts from '@/components/Facts'

describe('Facts', () => {
  it('pairs each label with its value', () => {
    render(
      <Facts
        items={[
          { label: 'Value', value: '$12,500' },
          { label: 'Close date', value: <em>None</em> },
        ]}
      />,
    )
    const terms = screen.getAllByRole('term').map((t) => t.textContent)
    const values = screen.getAllByRole('definition').map((d) => d.textContent)
    expect(terms).toEqual(['Value', 'Close date'])
    expect(values).toEqual(['$12,500', 'None'])
  })
})
