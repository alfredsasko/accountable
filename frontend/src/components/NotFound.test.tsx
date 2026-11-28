import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import NotFound from '@/components/NotFound'
import { renderWithApp } from '@/test/render'

describe('NotFound', () => {
  it('says the record is gone, with a way back', async () => {
    renderWithApp(<NotFound what="deal" back="/deals" backLabel="Back to Deals" />, { path: '/deals/404' })
    expect(screen.getByText(/This deal doesn't exist. It may have been deleted./)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Back to Deals' }))
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/deals$/)
  })
})
