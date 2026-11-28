import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { parseISO } from 'date-fns'
import Dialog, { DialogActions } from '@/components/Dialog'
import Field, { FieldRow } from '@/components/Field'
import SegmentedControl from '@/components/SegmentedControl'
import { localInputDateTime } from '@/lib/format'
import { orNull, showSaveError } from '@/lib/forms'
import { useResetOnOpen } from '@/lib/useResetOnOpen'
import { TYPE_NAMES } from '@/features/activities/icons'
import { useUpdateActivity } from '@/features/activities/api'
import type { ActivityType, TimelineEntry } from '@/features/activities/types'

export const activitySchema = z.object({
  type: z.enum(['note', 'call', 'email']),
  description: z.string().trim().min(1, 'Description is required.'),
  occurred_at: z.string().min(1, 'When is required.'),
  follow_up_date: z.string(),
})

type Values = z.input<typeof activitySchema>
const FIELDS = ['type', 'description', 'occurred_at', 'follow_up_date'] as const
export const TYPE_OPTIONS = (Object.keys(TYPE_NAMES) as ActivityType[]).map((t) => ({ value: t, label: TYPE_NAMES[t] }))

function initial(entry: TimelineEntry): Values {
  return {
    type: entry.type ?? 'note',
    description: entry.description ?? '',
    occurred_at: localInputDateTime(parseISO(entry.at)),
    follow_up_date: entry.follow_up_date ?? '',
  }
}

/** Edits an activity. */
export default function ActivityForm({
  entry,
  open,
  onOpenChange,
}: {
  entry: TimelineEntry
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const form = useForm<Values>({ resolver: zodResolver(activitySchema), defaultValues: initial(entry) })
  const { register, handleSubmit, formState, reset, setError, control } = form
  const [description, occurredAt] = useWatch({ control, name: ['description', 'occurred_at'] })
  const update = useUpdateActivity(() => onOpenChange(false))

  useResetOnOpen(open, () => reset(initial(entry)))

  const submit = handleSubmit((values) => {
    update.mutate(
      {
        id: entry.id,
        type: values.type,
        description: values.description.trim(),
        // Sent only when changed: the field holds minutes, so sending it back
        // unchanged would drop the seconds and could reorder the timeline.
        ...(values.occurred_at !== initial(entry).occurred_at && {
          occurred_at: new Date(values.occurred_at).toISOString(),
        }),
        follow_up_date: orNull(values.follow_up_date),
      },
      { onError: (error) => showSaveError(error, setError, FIELDS) },
    )
  })

  const errors = formState.errors
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Edit activity">
      <form onSubmit={submit} noValidate>
        <Field id="activity-type" label="Type" required>
          <Controller
            control={control}
            name="type"
            render={({ field }) => (
              <SegmentedControl
                aria-label="Type"
                value={field.value}
                onValueChange={field.onChange}
                options={TYPE_OPTIONS}
              />
            )}
          />
        </Field>
        <Field id="activity-description" label="Description" required error={errors.description?.message}>
          <textarea
            id="activity-description"
            className="input"
            rows={3}
            aria-invalid={!!errors.description}
            {...register('description')}
          />
        </Field>
        <FieldRow>
          <Field id="activity-when" label="When" required error={errors.occurred_at?.message}>
            <input id="activity-when" className="input num" type="datetime-local" {...register('occurred_at')} />
          </Field>
          <Field id="activity-follow-up" label="Follow-up date" error={errors.follow_up_date?.message}>
            <input id="activity-follow-up" className="input num" type="date" {...register('follow_up_date')} />
          </Field>
        </FieldRow>
        <DialogActions>
          <button type="button" className="btn btn-quiet" onClick={() => onOpenChange(false)}>
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!description?.trim() || !occurredAt || update.isPending}
          >
            Save
          </button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
