import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { z } from 'zod'
import Panel from '@/components/Panel'
import SegmentedControl from '@/components/SegmentedControl'
import { localInputDateTime } from '@/lib/format'
import { orNull, showSaveError } from '@/lib/forms'
import { TYPE_OPTIONS, activitySchema } from '@/features/activities/ActivityForm'
import { useLogActivity } from '@/features/activities/api'
import styles from './LogActivity.module.css'

type Values = z.input<typeof activitySchema>
const FIELDS = ['type', 'description', 'occurred_at', 'follow_up_date'] as const

// The type starts as Note, and "when" as now, from the browser's clock.
const fresh = (): Values => ({
  type: 'note',
  description: '',
  occurred_at: localInputDateTime(new Date()),
  follow_up_date: '',
})

/** The "Log activity" box at the top of a timeline. */
export default function LogActivity({ dealId, contactId }: { dealId?: number; contactId?: number }) {
  const form = useForm<Values>({ resolver: zodResolver(activitySchema), defaultValues: fresh() })
  const { register, handleSubmit, formState, reset, setError, setValue, control } = form
  const [description, occurredAt] = useWatch({ control, name: ['description', 'occurred_at'] })
  // Set only by typing or picking in "When" itself. The form's own "changed" flag
  // compares with the starting time, so a time set back to it would count as untouched.
  const [whenByHand, setWhenByHand] = useState(false)
  const log = useLogActivity(() => {
    setWhenByHand(false)
    reset(fresh())
  })
  const prefix = dealId ? `deal-${dealId}` : `contact-${contactId}`

  // "When" left as it was filled in means now, at the moment of saving. The box
  // may have been open for a while, and its starting time would be out of date.
  const when = (value: string) => (whenByHand ? new Date(value) : new Date()).toISOString()
  const whenField = register('occurred_at')

  const submit = handleSubmit((values) => {
    log.mutate(
      {
        type: values.type,
        description: values.description.trim(),
        occurred_at: when(values.occurred_at),
        follow_up_date: orNull(values.follow_up_date),
        deal_id: dealId ?? null,
        contact_id: contactId ?? null,
      },
      { onError: (error) => showSaveError(error, setError, FIELDS) },
    )
  })

  const errors = formState.errors
  return (
    <Panel title="Log activity" className={styles.box}>
      <form onSubmit={submit} noValidate aria-label="Log activity">
        <Controller
          control={control}
          name="type"
          render={({ field }) => (
            <SegmentedControl
              aria-label="Type"
              size="small"
              value={field.value}
              onValueChange={field.onChange}
              options={TYPE_OPTIONS}
            />
          )}
        />
        <label htmlFor={`${prefix}-description`} className="visually-hidden">
          Description
        </label>
        <textarea
          id={`${prefix}-description`}
          className={`input ${styles.description}`}
          rows={2}
          placeholder="What happened?"
          aria-invalid={!!errors.description}
          {...register('description')}
          // Starting to write brings "When" up to now, unless it was changed by hand.
          onFocus={() => {
            if (!whenByHand) setValue('occurred_at', localInputDateTime(new Date()))
          }}
        />
        {errors.description && (
          <p className={styles.error} role="alert">
            {errors.description.message}
          </p>
        )}
        <div className={styles.row}>
          <label className={styles.field}>
            <span>When</span>
            <input
              className="input num"
              type="datetime-local"
              {...whenField}
              onChange={(e) => {
                setWhenByHand(true)
                return whenField.onChange(e)
              }}
            />
          </label>
          <label className={styles.field}>
            <span>Follow-up date</span>
            <input className="input num" type="date" {...register('follow_up_date')} />
          </label>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!description?.trim() || !occurredAt || log.isPending}
          >
            Save
          </button>
        </div>
      </form>
    </Panel>
  )
}
