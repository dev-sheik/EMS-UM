/** The validation message of one form field, shown right under it. Renders nothing when there is none. */
export function FieldError({ message }: Readonly<{ message?: string }>) {
  return message ? <p role="alert" className="mt-0.5 text-xs text-red-700">{message}</p> : null;
}
