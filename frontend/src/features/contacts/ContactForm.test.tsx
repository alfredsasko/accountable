import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ContactForm from '@/features/contacts/ContactForm'
import { fakeFetch, renderWithApp } from '@/test/render'

const DATA = { '["organizations"]': [{ id: 1, name: 'Acme', industry: 'Retail' }] }

afterEach(() => vi.unstubAllGlobals())

function setup() {
  const calls = fakeFetch((method, _path, body) =>
    method === 'POST'
      ? { status: 201, body: { id: 9, organization: null, ...(body as object) } }
      : { status: 200, body: DATA['["organizations"]'] },
  )
  const onOpenChange = vi.fn()
  renderWithApp(<ContactForm open onOpenChange={onOpenChange} />, { data: DATA })
  return { calls, onOpenChange, save: () => screen.getByRole('button', { name: 'Save' }) }
}

describe('ContactForm', () => {
  it('needs a name before it can be saved', async () => {
    const { save } = setup()
    expect(save()).toBeDisabled()
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), '   ')
    expect(save()).toBeDisabled()
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'Jane Park')
    expect(save()).toBeEnabled()
  })

  it('checks the shape of the email', async () => {
    const { save, calls } = setup()
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'Jane Park')
    await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), 'jane@example')
    await userEvent.click(save())
    expect(await screen.findByText('Enter an email address like name@example.com.')).toBeInTheDocument()
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0)

    await userEvent.clear(screen.getByRole('textbox', { name: 'Email' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Email' }), 'jane.park@acme.example')
    await userEvent.click(save())
    await waitFor(() => expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1))
  })

  it('starts a new contact as Lead', async () => {
    const { save, calls, onOpenChange } = setup()
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveTextContent('Lead')
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), '  Jane Park ')
    await userEvent.click(save())
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      name: 'Jane Park',
      email: null,
      phone: null,
      job_title: null,
      organization_id: null,
      status: 'lead',
    })
  })

  it("shows the server's field errors under the fields", async () => {
    fakeFetch(() => ({ status: 422, body: { errors: { name: 'Name is required.' } } }))
    renderWithApp(<ContactForm open onOpenChange={() => {}} />, { data: DATA })
    await userEvent.type(screen.getByRole('textbox', { name: 'Name' }), 'X')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Name is required.')
  })
})
