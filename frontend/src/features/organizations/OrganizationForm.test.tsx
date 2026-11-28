import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import OrganizationForm from '@/features/organizations/OrganizationForm'
import { fakeFetch, renderWithApp } from '@/test/render'

const toast = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast }))

const ORGANIZATIONS = [
  { id: 1, name: 'Acme', industry: 'Manufacturing' },
  { id: 2, name: 'Globex', industry: 'Energy' },
  { id: 3, name: 'Initech', industry: 'Manufacturing' },
  { id: 4, name: 'Hooli', industry: null },
]

const ACME = { id: 1, name: 'Acme', website: 'acme.example', industry: 'Manufacturing', notes: 'Old notes' }

afterEach(() => {
  vi.unstubAllGlobals()
  toast.mockClear()
})

/** answer: how the server answers a save */
function setup(
  props: Partial<Parameters<typeof OrganizationForm>[0]> = {},
  answer: (body: object) => { status: number; body?: unknown } = (body) => ({ status: 201, body: { id: 9, ...body } }),
) {
  const all = fakeFetch((method, _path, body) =>
    method === 'GET' ? { status: 200, body: ORGANIZATIONS } : answer(body as object),
  )
  const onOpenChange = vi.fn()
  const onSaved = vi.fn()
  renderWithApp(<OrganizationForm open onOpenChange={onOpenChange} onSaved={onSaved} {...props} />)
  return { saves: () => all.filter((c) => c.method !== 'GET'), onOpenChange, onSaved }
}

const save = () => screen.getByRole('button', { name: 'Save' })
const name = () => screen.getByRole('textbox', { name: 'Name' })

describe('OrganizationForm', () => {
  it('needs a name before it can be saved', async () => {
    setup()
    expect(screen.getByRole('dialog', { name: 'New organization' })).toBeInTheDocument()
    expect(save()).toBeDisabled()
    await userEvent.type(name(), '   ')
    expect(save()).toBeDisabled()
    await userEvent.type(name(), 'Acme')
    expect(save()).toBeEnabled()
  })

  it('creates an organization, sending blank fields as empty', async () => {
    const { saves, onOpenChange, onSaved } = setup()
    await userEvent.type(name(), '  Umbrella Corp ')
    await userEvent.type(screen.getByRole('textbox', { name: 'Website' }), 'umbrella.example')
    await userEvent.type(screen.getByRole('textbox', { name: 'Notes' }), '   ')
    await userEvent.click(save())
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(saves()).toEqual([
      {
        method: 'POST',
        path: '/organizations',
        body: { name: 'Umbrella Corp', website: 'umbrella.example', industry: null, notes: null },
      },
    ])
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 9, name: 'Umbrella Corp' }))
  })

  it('edits an organization, starting from what it has', async () => {
    const { saves, onOpenChange } = setup({ organization: ACME }, (body) => ({
      status: 200,
      body: { ...ACME, ...body },
    }))
    expect(screen.getByRole('dialog', { name: 'Edit organization' })).toBeInTheDocument()
    expect(name()).toHaveValue('Acme')
    expect(screen.getByRole('textbox', { name: 'Website' })).toHaveValue('acme.example')
    expect(screen.getByRole('combobox', { name: 'Industry' })).toHaveValue('Manufacturing')
    await userEvent.clear(screen.getByRole('textbox', { name: 'Notes' }))
    await userEvent.type(screen.getByRole('textbox', { name: 'Notes' }), 'Renewal due in March')
    await userEvent.click(save())
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(saves()).toEqual([
      {
        method: 'PATCH',
        path: '/organizations/1',
        body: { name: 'Acme', website: 'acme.example', industry: 'Manufacturing', notes: 'Renewal due in March' },
      },
    ])
  })

  it('suggests the industries already in use, once each and in order', async () => {
    setup()
    const suggestions = screen.getByRole('listbox', { hidden: true })
    await waitFor(() =>
      expect(
        within(suggestions)
          .getAllByRole('option', { hidden: true })
          .map((o) => o.getAttribute('value')),
      ).toEqual(['Energy', 'Manufacturing']),
    )
  })

  it("shows the server's complaint under the field", async () => {
    const { onOpenChange } = setup({}, () => ({
      status: 422,
      body: { errors: { name: 'An organization with this name already exists.' } },
    }))
    await userEvent.type(name(), 'Acme')
    await userEvent.click(save())
    expect(await screen.findByRole('alert')).toHaveTextContent('An organization with this name already exists.')
    expect(name()).toHaveAttribute('aria-invalid', 'true')
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
  })

  it('says when a save fails for another reason', async () => {
    const { onOpenChange } = setup({}, () => ({ status: 500 }))
    await userEvent.type(name(), 'Acme')
    await userEvent.click(save())
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Couldn't save. Try again."))
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('closes on Cancel without saving', async () => {
    const { saves, onOpenChange } = setup()
    await userEvent.type(name(), 'Acme')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(saves()).toHaveLength(0)
  })
})
