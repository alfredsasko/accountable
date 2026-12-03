/** Who added and last changed a record, as the API sends them. */

export type Person = { id: string; name: string }

/** The fields every organization, contact, deal and activity carries. */
export type Authored = {
  created_at: string
  created_by: Person | null
  updated_at: string
  updated_by: Person | null
}

/** The person's name. The API already gives the email when there's no display name.
 *  "Sample data" is for records from before people were recorded, which have nobody. */
export function personName(person: Person | null): string {
  return person ? person.name : 'Sample data'
}
