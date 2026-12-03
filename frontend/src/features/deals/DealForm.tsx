import { useMemo, useRef } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import Dialog, { DialogActions } from '@/components/Dialog'
import Field, { FieldRow } from '@/components/Field'
import Select, { type OptionGroup } from '@/components/Select'
import { orNull, showSaveError } from '@/lib/forms'
import { useMeta } from '@/lib/meta'
import { useResetOnOpen } from '@/lib/useResetOnOpen'
import { useOrganizations } from '@/features/organizations/api'
import { useContacts } from '@/features/contacts/api'
import { useCreateDeal, useUpdateDeal } from '@/features/deals/api'
import { CLOSED_STAGES, STAGES, stageChangeMessage, usualProbability, type StageKey } from '@/features/deals/stages'
import type { Deal, DealSaved } from '@/features/deals/types'

const WHOLE = /^\d+$/
// The most the database holds, as the backend checks (deals/schemas.py).
const MAX_VALUE = 2_147_483_647
// The same message as the backend's.
const CLOSED_NEEDS_DATE = 'A won or lost deal needs a close date.'
// Commas, spaces and a dollar sign are allowed while typing, such as $12,500.
const number = (text: string) => text.replace(/[\s,$]/g, '')

const fields = z.object({
  name: z.string().trim().min(1, 'Name is required.'),
  organization_id: z.string().min(1, 'Choose an organization.'),
  main_contact_id: z.string(),
  stage: z.enum(['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost']),
  value: z
    .string()
    .refine((v) => WHOLE.test(number(v)), 'Enter a whole number, 0 or more.')
    .refine((v) => Number(number(v)) <= MAX_VALUE, `Enter ${MAX_VALUE.toLocaleString('en-US')} or less.`),
  // Fixed, and so not checked, at Won and Lost
  probability: z.string().optional(),
  close_date: z.string(),
})

/** When editing, a won or lost deal needs its close date. A new one left
 *  without a date gets today from the server (spec 1.3). */
const makeSchema = (editing: boolean) =>
  fields.superRefine((values, ctx) => {
    const p = (values.probability ?? '').trim()
    if (!CLOSED_STAGES.includes(values.stage) && !(WHOLE.test(p) && Number(p) <= 100)) {
      ctx.addIssue({ code: 'custom', path: ['probability'], message: 'Enter a whole number from 0 to 100.' })
    }
    if (editing && CLOSED_STAGES.includes(values.stage) && !values.close_date.trim()) {
      ctx.addIssue({ code: 'custom', path: ['close_date'], message: CLOSED_NEEDS_DATE })
    }
  })

type Values = z.input<typeof fields>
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
  if (!deal) {
    return {
      name: '',
      organization_id: organizationId ? String(organizationId) : '',
      main_contact_id: NONE,
      stage: initialStage,
      value: '',
      probability: String(usualProbability(initialStage)),
      close_date: '',
    }
  }
  return {
    name: deal.name,
    // A deal left with no organization asks for one (concern 4).
    organization_id: deal.organization ? String(deal.organization.id) : '',
    main_contact_id: deal.main_contact ? String(deal.main_contact.id) : NONE,
    stage: deal.stage,
    value: String(deal.value),
    probability: String(deal.probability),
    close_date: deal.close_date ?? '',
  }
}

export default function DealForm({ open, onOpenChange, deal, initialStage, organizationId, onSaved }: Props) {
  const schema = useMemo(() => makeSchema(!!deal), [deal])
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: initial(deal, initialStage, organizationId),
  })
  const { register, handleSubmit, formState, reset, setError, setValue, getValues, control } = form
  const meta = useMeta()
  const organizations = useOrganizations()
  const contacts = useContacts()
  // The close date from before the form filled in today for Won or Lost, so it
  // can go back if the stage returns to an open one, or to the deal's own, before saving.
  const dateBeforeToday = useRef<string | null>(null)

  useResetOnOpen(open, () => {
    dateBeforeToday.current = null
    reset(initial(deal, initialStage, organizationId))
  })

  const done = (saved: Deal | DealSaved) => {
    onOpenChange(false)
    // An edit that wins or loses the deal says what happened, as the board does
    // (spec 2.4): the close date, and a contact who is now a customer.
    if (deal && 'effects' in saved && saved.stage !== deal.stage && CLOSED_STAGES.includes(saved.stage)) {
      toast(stageChangeMessage(saved.name, saved.stage, saved.effects, saved.close_date))
    }
    onSaved?.(saved)
  }
  const create = useCreateDeal(done)
  const update = useUpdateDeal(deal?.id ?? 0, done)
  const saving = create.isPending || update.isPending

  const [stage, organizationValue, name, value, closeDate] = useWatch({
    control,
    name: ['stage', 'organization_id', 'name', 'value', 'close_date'],
  })
  const closed = CLOSED_STAGES.includes(stage)
  const needsDate = closed && !!deal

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
    const current = getValues('close_date')
    // Back at the deal's own stage, nothing changes stage when it's saved, so the
    // deal's own probability and close date come back.
    if (deal && next === deal.stage) {
      setValue('probability', String(deal.probability), { shouldDirty: true, shouldValidate: true })
      if (dateBeforeToday.current !== null && current === meta.data?.today) {
        setValue('close_date', dateBeforeToday.current, {
          shouldDirty: true,
          shouldValidate: !!formState.errors.close_date,
        })
      }
      dateBeforeToday.current = null
      return
    }
    // The new stage's usual probability, and today for Won or Lost (spec 1.3).
    setValue('probability', String(usualProbability(next)), { shouldDirty: true, shouldValidate: true })
    if (CLOSED_STAGES.includes(next)) {
      if (!meta.data) return
      if (dateBeforeToday.current === null) dateBeforeToday.current = current
      setValue('close_date', meta.data.today, { shouldDirty: true, shouldValidate: !!formState.errors.close_date })
    } else if (dateBeforeToday.current !== null) {
      // Back to an open stage: the date the form filled in goes, unless it was changed by hand.
      if (current === meta.data?.today) setValue('close_date', dateBeforeToday.current, { shouldDirty: true })
      dateBeforeToday.current = null
    }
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
  const errorOf = (field: keyof Values) => errors[field]?.message
  // When editing at Won and Lost, the close date is required too.
  const required = [name, organizationValue, value, ...(needsDate ? [closeDate] : [])]
  const missing = required.some((v) => !v?.trim())

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={deal ? 'Edit deal' : 'New deal'}>
      <form onSubmit={submit} noValidate>
        <Field id="deal-name" label="Name" required error={errorOf('name')}>
          <input
            id="deal-name"
            className="input"
            aria-invalid={!!errors.name}
            aria-required="true"
            {...register('name')}
          />
        </Field>
        <Field
          id="deal-organization"
          label="Organization"
          required
          error={errorOf('organization_id')}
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
        <Field id="deal-contact" label="Main contact" error={errorOf('main_contact_id')}>
          <Controller
            control={control}
            name="main_contact_id"
            render={({ field }) => (
              <Select id="deal-contact" value={field.value} onValueChange={field.onChange} groups={contactGroups} />
            )}
          />
        </Field>
        <FieldRow>
          <Field id="deal-stage" label="Stage" required error={errorOf('stage')}>
            <Select
              id="deal-stage"
              value={stage}
              onValueChange={(next) => changeStage(next as StageKey)}
              options={STAGES.map((s) => ({ value: s.key, label: s.name }))}
            />
          </Field>
          <Field id="deal-value" label="Value ($)" required error={errorOf('value')}>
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
            error={errorOf('probability')}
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
          <Field
            id="deal-close-date"
            label="Close date"
            required={needsDate}
            error={errorOf('close_date')}
            hint={closed && !deal ? 'Today if left empty.' : undefined}
          >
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
