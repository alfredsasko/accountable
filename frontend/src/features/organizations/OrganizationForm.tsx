import { useMemo } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import Dialog, { DialogActions } from '@/components/Dialog'
import Field from '@/components/Field'
import { orNull, showSaveError } from '@/lib/forms'
import { useResetOnOpen } from '@/lib/useResetOnOpen'
import { useCreateOrganization, useOrganizations, useUpdateOrganization } from '@/features/organizations/api'
import type { Organization } from '@/features/organizations/types'

const schema = z.object({
  name: z.string().trim().min(1, 'Name is required.'),
  website: z.string(),
  industry: z.string(),
  notes: z.string(),
})

type Values = z.input<typeof schema>
const FIELDS = ['name', 'website', 'industry', 'notes'] as const

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The organization to edit, or none for a new one */
  organization?: Pick<Organization, 'id' | 'name' | 'website' | 'industry' | 'notes'>
  onSaved?: (organization: Organization) => void
}

function initial(organization?: Props['organization']): Values {
  return {
    name: organization?.name ?? '',
    website: organization?.website ?? '',
    industry: organization?.industry ?? '',
    notes: organization?.notes ?? '',
  }
}

export default function OrganizationForm({ open, onOpenChange, organization, onSaved }: Props) {
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initial(organization) })
  const { register, handleSubmit, formState, reset, setError, control } = form
  const name = useWatch({ control, name: 'name' })
  const organizations = useOrganizations()
  const industries = useMemo(
    () => [...new Set((organizations.data ?? []).map((o) => o.industry).filter((i): i is string => !!i))].sort(),
    [organizations.data],
  )

  useResetOnOpen(open, () => reset(initial(organization)))

  const done = (saved: Organization) => {
    onOpenChange(false)
    onSaved?.(saved)
  }
  const create = useCreateOrganization(done)
  const update = useUpdateOrganization(organization?.id ?? 0, done)
  const saving = create.isPending || update.isPending

  const submit = handleSubmit((values) => {
    const input = {
      name: values.name.trim(),
      website: orNull(values.website),
      industry: orNull(values.industry),
      notes: orNull(values.notes),
    }
    const onError = (error: unknown) => showSaveError(error, setError, FIELDS)
    if (organization) update.mutate(input, { onError })
    else create.mutate(input, { onError })
  })

  const errors = formState.errors
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={organization ? 'Edit organization' : 'New organization'}>
      <form onSubmit={submit} noValidate>
        <Field id="org-name" label="Name" required error={errors.name?.message}>
          <input
            id="org-name"
            className="input"
            aria-invalid={!!errors.name}
            aria-required="true"
            {...register('name')}
          />
        </Field>
        <Field id="org-website" label="Website" error={errors.website?.message}>
          <input id="org-website" className="input" placeholder="example.com" {...register('website')} />
        </Field>
        <Field id="org-industry" label="Industry" error={errors.industry?.message}>
          <input
            id="org-industry"
            className="input"
            list="org-industries"
            autoComplete="off"
            {...register('industry')}
          />
          <datalist id="org-industries">
            {industries.map((industry) => (
              <option key={industry} value={industry} />
            ))}
          </datalist>
        </Field>
        <Field id="org-notes" label="Notes" error={errors.notes?.message}>
          <textarea id="org-notes" className="input" rows={3} {...register('notes')} />
        </Field>
        <DialogActions>
          <button type="button" className="btn btn-quiet" onClick={() => onOpenChange(false)}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={!name?.trim() || saving}>
            Save
          </button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
