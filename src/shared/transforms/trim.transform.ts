export const trim = ({ value, }: { value: unknown }): unknown => (typeof value === 'string' ? value.trim() : value);

// an empty optional string means "no value"
export const trimToNull = ({ value, }: { value: unknown }): unknown => {
  const trimmed = trim({ value, });
  return trimmed === '' ? null : trimmed;
};
