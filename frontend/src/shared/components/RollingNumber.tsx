/** A figure whose digits roll into place, like a counter. Anything that is not a digit stays still. */
export function RollingNumber({ value }: { value: number | string }) {
  const text = String(value);
  return (
    <span className="roll">
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {[...text].map((letter, index) => (/\d/.test(letter) ? (
          <span key={index} className="roll-digit">
            <span className="roll-strip" style={{ '--digit': Number(letter) + 10, '--place': index } as React.CSSProperties}>
              {Array.from({ length: 20 }, (_, row) => <span key={row}>{row % 10}</span>)}
            </span>
          </span>
        ) : <span key={index}>{letter}</span>))}
      </span>
    </span>
  );
}
