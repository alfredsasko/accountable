import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import Dialog, { DialogActions } from '@/components/Dialog'
import Field, { FieldRow } from '@/components/Field'
import Select from '@/components/Select'
import { orNull, showSaveError } from '@/lib/forms'
import { useResetOnOpen } from '@/lib/useResetOnOpen'
import { useOrganizations } from '@/features/organizations/api'
import { useCreateContact, useUpdateContact } from '@/features/contacts/api'
import { STATUSES, type Status } from '@/features/contacts/StatusPill'
import type { Contact } from '@/features/contacts/types'

// The same pattern as the backend: something@something.something
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const schema = z.object({
  name: z.string().trim().min(1, 'Name is required.'),
  email: z
    .string()
    .trim()
    .refine((value) => value === '' || EMAIL_PATTERN.test(value), 'Enter an email address like name@example.com.'),
  phone: z.string(),
  job_title: z.string(),
  organization_id: z.string(),
  status: z.enum(['lead', 'qualified', 'customer']),
})

type Values = z.input<typeof schema>
const FIELDS = ['name', 'email', 'phone', 'job_title', 'organization_id', 'status'] as const
const NONE = 'none'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  contact?: Contact
  /** For a new contact added from an organization's page */
  organizationId?: number
  onSaved?: (contact: Contact) => void
}

function initial(contact?: Contact, organizationId?: number): Values {
  return {
    name: contact?.name ?? '',
    email: contact?.email ?? '',
    phone: contact?.phone ?? '',
    job_title: contact?.job_title ?? '',
    organization_id: String(contact?.organization?.id ?? organizationId ?? NONE),
    // New contacts start as Lead.
    status: (contact?.status ?? 'lead') as Status,
  }
}

export default function ContactForm({ open, onOpenChange, contact, organizationId, onSaved }: Props) {
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initial(contact, organizationId) })
  const { register, handleSubmit, formState, reset, setError, control } = form
  const name = useWatch({ control, name: 'name' })
  const organizations = useOrganizations()

  useResetOnOpen(open, () => reset(initial(contact, organizationId)))

  const done = (saved: Contact) => {
    onOpenChange(false)
    onSaved?.(saved)
  }
  const create = useCreateContact(done)
  const update = useUpdateContact(contact?.id ?? 0, done)
  const saving = create.isPending || update.isPending

  const submit = handleSubmit((values) => {
    const input = {
      name: values.name.trim(),
      email: orNull(values.email),
      phone: orNull(values.phone),
      job_title: orNull(values.job_title),
      organization_id: values.organization_id === NONE ? null : Number(values.organization_id),
      status: values.status,
    }
    const onError = (error: unknown) => showSaveError(error, setError, FIELDS)
    if (contact) update.mutate(input, { onError })
    else create.mutate(input, { onError })
  })

  const errors = formState.errors
  const orgOptions = [
    { value: NONE, label: 'No organization' },
    ...(organizations.data ?? []).map((o) => ({ value: String(o.id), label: o.name })),
  ]
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={contact ? 'Edit contact' : 'New contact'}>
      <form onSubmit={submit} noValidate>
        <Field id="contact-name" label="Name" required error={errors.name?.message}>
          <input
            id="contact-name"
            className="input"
            aria-invalid={!!errors.name}
            aria-required="true"
            {...register('name')}
          />
        </Field>
        <FieldRow>
          <Field id="contact-email" label="Email" error={errors.email?.message}>
            <input
              id="contact-email"
              className="input"
              type="email"
              aria-invalid={!!errors.email}
              {...register('email')}
            />
          </Field>
          <Field id="contact-phone" label="Phone" error={errors.phone?.message}>
            <input id="contact-phone" className="input" type="tel" {...register('phone')} />
          </Field>
        </FieldRow>
        <Field id="contact-job-title" label="Job title" error={errors.job_title?.message}>
          <input id="contact-job-title" className="input" {...register('job_title')} />
        </Field>
        <FieldRow>
          <Field id="contact-organization" label="Organization" error={errors.organization_id?.message}>
            <Controller
              control={control}
              name="organization_id"
              render={({ field }) => (
                <Select
                  id="contact-organization"
                  value={field.value}
                  onValueChange={field.onChange}
                  options={orgOptions}
                />
              )}
            />
          </Field>
          <Field id="contact-status" label="Status" required error={errors.status?.message}>
            <Controller
              control={control}
              name="status"
              render={({ field }) => (
                <Select
                  id="contact-status"
                  value={field.value}
                  onValueChange={field.onChange}
                  options={STATUSES.map((s) => ({ value: s.key, label: s.name }))}
                />
              )}
            />
          </Field>
        </FieldRow>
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
