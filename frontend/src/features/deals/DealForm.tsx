import { useMemo } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import Dialog, { DialogActions } from '@/components/Dialog'
import Field, { FieldRow } from '@/components/Field'
import Select, { type OptionGroup } from '@/components/Select'
import { orNull, showSaveError } from '@/lib/forms'
import { useMeta } from '@/lib/meta'
import { useResetOnOpen } from '@/lib/useResetOnOpen'
import { useOrganizations } from '@/features/organizations/api'
import { useContacts } from '@/features/contacts/api'
import { useCreateDeal, useUpdateDeal } from '@/features/deals/api'
import { CLOSED_STAGES, STAGES, usualProbability, type StageKey } from '@/features/deals/stages'
import type { Deal } from '@/features/deals/types'

const WHOLE = /^\d+$/
// Commas, spaces and a dollar sign are allowed while typing, such as $12,500.
const number = (text: string) => text.replace(/[\s,$]/g, '')

const schema = z
  .object({
    name: z.string().trim().min(1, 'Name is required.'),
    organization_id: z.string().min(1, 'Choose an organization.'),
    main_contact_id: z.string(),
    stage: z.enum(['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost']),
    value: z.string().refine((v) => WHOLE.test(number(v)), 'Enter a whole number, 0 or more.'),
    // Fixed, and so not checked, at Won and Lost
    probability: z.string().optional(),
    close_date: z.string(),
  })
  .superRefine((values, ctx) => {
    const p = (values.probability ?? '').trim()
    if (!CLOSED_STAGES.includes(values.stage) && !(WHOLE.test(p) && Number(p) <= 100)) {
      ctx.addIssue({ code: 'custom', path: ['probability'], message: 'Enter a whole number from 0 to 100.' })
    }
  })

type Values = z.input<typeof schema>
const FIELDS = ['name', 'organization_id', 'main_contact_id', 'stage', 'value', 'probability', 'close_date'] as const
const NONE = 'none'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  deal?: Deal
  /** For a new deal: the stage of the column it's added in */
  initialStage?: StageKey
  /** For a new deal added from an organization's page */
  organizationId?: number
  onSaved?: (deal: Deal) => void
}

function initial(deal?: Deal, initialStage: StageKey = 'new', organizationId?: number): Values {
  const stage = deal?.stage ?? initialStage
  return {
    name: deal?.name ?? '',
    // A deal left with no organization asks for one (concern 4).
    organization_id: deal ? (deal.organization ? String(deal.organization.id) : '') : organizationId ? String(organizationId) : '',
    main_contact_id: deal?.main_contact ? String(deal.main_contact.id) : NONE,
    stage,
    value: deal ? String(deal.value) : '',
    probability: String(deal?.probability ?? usualProbability(stage)),
    close_date: deal?.close_date ?? '',
  }
}

export default function DealForm({ open, onOpenChange, deal, initialStage, organizationId, onSaved }: Props) {
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initial(deal, initialStage, organizationId) })
  const { register, handleSubmit, formState, watch, reset, setError, setValue, control } = form
  const meta = useMeta()
  const organizations = useOrganizations()
  const contacts = useContacts()

  useResetOnOpen(open, () => reset(initial(deal, initialStage, organizationId)))

  const done = (saved: Deal) => {
    onOpenChange(false)
    onSaved?.(saved)
  }
  const create = useCreateDeal(done)
  const update = useUpdateDeal(deal?.id ?? 0, done)
  const saving = create.isPending || update.isPending

  const stage = watch('stage')
  const organizationValue = watch('organization_id')
  const closed = CLOSED_STAGES.includes(stage)

  // The organization's contacts first, then everyone else.
  const contactGroups = useMemo<OptionGroup[]>(() => {
    const all = contacts.data ?? []
    const orgId = Number(organizationValue)
    const orgName = organizations.data?.find((o) => o.id === orgId)?.name
    const theirs = all.filter((c) => orgId && c.organization?.id === orgId)
    const others = all.filter((c) => !(orgId && c.organization?.id === orgId))
    const option = (c: (typeof all)[number]) => ({ value: String(c.id), label: c.name })
    return [
      { label: '', options: [{ value: NONE, label: 'No main contact' }] },
      { label: orgName ? `${orgName} contacts` : 'Organization contacts', options: theirs.map(option) },
      { label: 'Everyone else', options: others.map(option) },
    ]
  }, [contacts.data, organizations.data, organizationValue])

  const changeStage = (next: StageKey) => {
    setValue('stage', next, { shouldDirty: true })
    // The new stage's usual probability, and today for Won or Lost (spec 1.3).
    setValue('probability', String(usualProbability(next)), { shouldDirty: true, shouldValidate: true })
    if (CLOSED_STAGES.includes(next) && meta.data) setValue('close_date', meta.data.today, { shouldDirty: true })
  }

  const submit = handleSubmit((values) => {
    const input = {
      name: values.name.trim(),
      organization_id: Number(values.organization_id),
      main_contact_id: values.main_contact_id === NONE ? null : Number(values.main_contact_id),
      stage: values.stage,
      value: Number(number(values.value)),
      probability: CLOSED_STAGES.includes(values.stage) ? usualProbability(values.stage) : Number(values.probability),
      close_date: orNull(values.close_date),
    }
    const onError = (error: unknown) => showSaveError(error, setError, FIELDS)
    if (deal) update.mutate(input, { onError })
    else create.mutate(input, { onError })
  })

  const errors = formState.errors
  const required = [watch('name'), organizationValue, watch('value')]
  const missing = required.some((v) => !v?.trim())

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={deal ? 'Edit deal' : 'New deal'}>
      <form onSubmit={submit} noValidate>
        <Field id="deal-name" label="Name" required error={errors.name?.message}>
          <input id="deal-name" className="input" aria-invalid={!!errors.name} aria-required="true" {...register('name')} />
        </Field>
        <Field
          id="deal-organization"
          label="Organization"
          required
          error={errors.organization_id?.message}
          hint={deal && !deal.organization ? 'This deal has no organization. Choose one to save it.' : undefined}
        >
          <Controller
            control={control}
            name="organization_id"
            render={({ field }) => (
              <Select
                id="deal-organization"
                value={field.value}
                onValueChange={field.onChange}
                placeholder="Choose an organization"
                invalid={!!errors.organization_id}
                options={(organizations.data ?? []).map((o) => ({ value: String(o.id), label: o.name }))}
              />
            )}
          />
        </Field>
        <Field id="deal-contact" label="Main contact" error={errors.main_contact_id?.message}>
          <Controller
            control={control}
            name="main_contact_id"
            render={({ field }) => (
              <Select id="deal-contact" value={field.value} onValueChange={field.onChange} groups={contactGroups} />
            )}
          />
        </Field>
        <FieldRow>
          <Field id="deal-stage" label="Stage" required error={errors.stage?.message}>
            <Select
              id="deal-stage"
              value={stage}
              onValueChange={(next) => changeStage(next as StageKey)}
              options={STAGES.map((s) => ({ value: s.key, label: s.name }))}
            />
          </Field>
          <Field id="deal-value" label="Value ($)" required error={errors.value?.message}>
            <input
              id="deal-value"
              className="input num"
              inputMode="numeric"
              aria-invalid={!!errors.value}
              aria-required="true"
              {...register('value')}
            />
          </Field>
        </FieldRow>
        <FieldRow>
          <Field
            id="deal-probability"
            label="Probability (%)"
            error={errors.probability?.message}
            hint={closed ? `Fixed at ${usualProbability(stage)}% for ${stage === 'won' ? 'Won' : 'Lost'}.` : undefined}
          >
            <input
              id="deal-probability"
              className="input num"
              inputMode="numeric"
              disabled={closed}
              aria-invalid={!!errors.probability}
              {...register('probability')}
            />
          </Field>
          <Field id="deal-close-date" label="Close date" error={errors.close_date?.message}>
            <input id="deal-close-date" className="input num" type="date" {...register('close_date')} />
          </Field>
        </FieldRow>
        <DialogActions>
          <button type="button" className="btn btn-quiet" onClick={() => onOpenChange(false)}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={missing || saving}>
            Save
          </button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
