export const genderOptions = [
  { value: 'M', label: 'Male' },
  { value: 'F', label: 'Female' },
];

export const getGenderLabel = (gender?: string) => {
  if (!gender) return undefined;
  return genderOptions?.find(
    (g) => g?.value === gender || g.label.toLowerCase() === gender.toLowerCase()
  )?.label;
};

/** Row "more actions" trigger in tables: a quiet icon button that fills on hover, focus and while its menu is open. */
export const ellipsisHClassName = `inline-grid size-(--control-sm) shrink-0 cursor-pointer place-items-center rounded-md text-(--muted) transition-colors duration-(--dur-state) hover:bg-(--surface) hover:text-(--ink) focus-visible:bg-(--surface) focus-visible:text-(--ink) data-[state=open]:bg-(--surface) data-[state=open]:text-(--ink) [&_svg]:size-4`;

/** An item inside a table row's action menu. */
export const tableActionClassName = `flex h-[34px] w-full items-center gap-2 rounded-md px-2 type-body text-(--ink) hover:bg-(--surface) [&_svg]:size-4 [&_svg]:text-(--muted)`;

/** Shared chrome for every floating menu: white, one hairline, 6px radius, the menu shadow, 4px padding. */
export const menuContentClassName = `rounded-md border border-(--line) bg-(--paper) p-1 text-(--ink) shadow-(--shadow-menu)`;

/** Shared option row for every menu: 34px, 13px. Highlighted = surface, selected = signal-soft with a check. No ring, no solid fill. */
const menuItemBaseClassName = `relative flex h-[34px] w-full cursor-pointer select-none items-center gap-2 rounded-md px-2 type-body text-(--ink) outline-hidden`;

/** Radix Select items: `data-disabled` is present only when disabled. */
export const menuItemClassName = `${menuItemBaseClassName} data-highlighted:bg-(--surface) data-[state=checked]:bg-(--signal-soft) data-disabled:pointer-events-none data-disabled:opacity-50`;

/** cmdk items: `data-disabled` and `data-selected` are always set to "true" or "false". */
export const commandItemClassName = `${menuItemBaseClassName} data-[selected=true]:bg-(--surface) data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50`;

/** Icon-only ghost button, e.g. edit or delete inside a list row. Always pair with an aria-label. */
export const iconButtonClassName = `inline-grid size-(--control-sm) shrink-0 cursor-pointer place-items-center rounded-md text-(--muted) transition-colors duration-(--dur-state) hover:bg-(--surface) hover:text-(--ink) disabled:cursor-not-allowed disabled:opacity-45`;

/** Destructive variant of iconButtonClassName. */
export const iconButtonDangerClassName = `${iconButtonClassName} hover:bg-(--danger-soft) hover:text-(--danger)`;
