/** Picks one of a few options. A white pill slides to the chosen one. */
export function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (value: T) => void }) {
  const at = Math.max(0, options.findIndex((option) => option.value === value));
  return (
    <div role="group" aria-label={label} className="segmented" style={{ '--count': options.length, '--at': at } as React.CSSProperties}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>{option.label}</button>
      ))}
    </div>
  );
}
