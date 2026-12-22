import * as React from "react"

import { cn } from "@/lib/utils"

export interface SwitchProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onChange"> {
  checked: boolean
  onCheckedChange?: (checked: boolean) => void
}

/**
 * An on/off setting that applies at once. Checked: the brand fill. Unchecked:
 * a gray track. Give it a visible label or an `aria-label`.
 */
const Switch = React.forwardRef<HTMLButtonElement, SwitchProps>(
  ({ checked, onCheckedChange, className, disabled, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onCheckedChange?.(!checked)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-(--dur-state) focus-visible:shadow-(--ring-signal) focus-visible:outline-hidden disabled:cursor-not-allowed disabled:opacity-45",
        checked ? "bg-(--signal)" : "bg-(--surface-hover)",
        className
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none block size-4 rounded-full bg-(--paper) transition-transform duration-(--dur-state)",
          checked ? "translate-x-[18px]" : "translate-x-0.5"
        )}
      />
    </button>
  )
)
Switch.displayName = "Switch"

export { Switch }
