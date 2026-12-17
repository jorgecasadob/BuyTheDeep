/**
 * Optional demographic validation
 *
 * Defines the permitted categories and normalises absent selections without guessing a value.
 */

// Only the two requested categories are selectable. Missing responses stay null.
export const SEX_OPTIONS = Object.freeze([
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
])
export function isSex(value) {
  return SEX_OPTIONS.some((option) => option.value === value)
}
export function normalizeSex(value) {
  if (value == null || value === '') return null
  if (!isSex(value)) throw new Error('Select Male or Female, or leave this optional field blank.')
  return value
}
export function sexLabel(value) {
  return SEX_OPTIONS.find((option) => option.value === value)?.label || 'Not provided'
}
