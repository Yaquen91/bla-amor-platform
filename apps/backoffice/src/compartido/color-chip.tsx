import './color-chip.css';

export function ColorChip({
  name,
  hex,
}: {
  name: string;
  hex?: string | null;
}) {
  return (
    <span className="color-chip">
      {hex && (
        <span
          className="color-chip-swatch"
          aria-hidden="true"
          style={{ backgroundColor: hex }}
        />
      )}
      {name}
    </span>
  );
}
