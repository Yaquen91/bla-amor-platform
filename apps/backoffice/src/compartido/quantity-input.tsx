import type { ComponentProps } from 'react';

export function QuantityInput(props: Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <input
      {...props}
      type="number"
      onFocus={(event) => {
        props.onFocus?.(event);
        if (!event.defaultPrevented) event.currentTarget.select();
      }}
      onClick={(event) => {
        props.onClick?.(event);
        if (!event.defaultPrevented) event.currentTarget.select();
      }}
    />
  );
}
