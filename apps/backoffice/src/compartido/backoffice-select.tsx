import { useId, useRef, useState } from 'react';

export function BackofficeSelect({
  label,
  options,
  value,
  onChange,
  name,
  disabled,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  name?: string;
  disabled?: boolean;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const items = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  function focusOption(index: number) {
    const options =
      items.current?.querySelectorAll<HTMLElement>('[role="option"]');
    options?.item(index)?.focus();
  }

  const selected = options.findIndex((option) => option.value === value);
  return (
    <div
      className="backoffice-select"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <span id={id + '-label'}>{label}</span>
      {name && (
        <input type="hidden" name={name} value={value} disabled={disabled} />
      )}
      <button
        type="button"
        className="backoffice-select-trigger"
        ref={trigger}
        disabled={disabled}
        aria-labelledby={id + '-label ' + id + '-value'}
        aria-haspopup="listbox"
        aria-controls={id + '-options'}
        aria-expanded={open && !disabled}
        onClick={() => setOpen((shown) => !shown)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setOpen(true);
            requestAnimationFrame(() =>
              focusOption(selected >= 0 ? selected : 0),
            );
          }
        }}
      >
        <span id={id + '-value'}>{options[selected]?.label}</span>
        <span className="backoffice-select-chevron" aria-hidden="true" />
      </button>
      <div
        hidden={!open || disabled}
        className="sales-search-dropdown backoffice-select-options"
        id={id + '-options'}
        role="listbox"
        aria-labelledby={id + '-label'}
        ref={items}
      >
        {options.map((option, index) => (
          <button
            key={option.value}
            type="button"
            role="option"
            aria-selected={value === option.value}
            onClick={() => {
              onChange(option.value);
              setOpen(false);
              trigger.current?.focus();
            }}
            onKeyDown={(event) => {
              const next =
                event.key === 'ArrowDown'
                  ? Math.min(index + 1, options.length - 1)
                  : event.key === 'ArrowUp'
                    ? Math.max(index - 1, 0)
                    : event.key === 'Home'
                      ? 0
                      : event.key === 'End'
                        ? options.length - 1
                        : null;
              if (next !== null) {
                event.preventDefault();
                focusOption(next);
              }
            }}
          >
            {option.label}
            {value === option.value && <span aria-hidden="true">✓</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
