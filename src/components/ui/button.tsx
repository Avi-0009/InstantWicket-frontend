import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-transparent px-3 text-sm font-semibold whitespace-nowrap transition-[background-color,color,border-color,translate] active:translate-y-px disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary-hover",
        outline: "border-input bg-card text-foreground hover:bg-card-hover aria-expanded:bg-accent-soft",
        secondary: "bg-muted text-foreground hover:bg-card-hover",
        ghost: "text-foreground hover:bg-muted aria-expanded:bg-accent-soft",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        link: "text-accent-ink underline-offset-4 hover:underline",
      },
      size: {
        default: "min-h-11",
        xs: "min-h-8 px-2 text-xs",
        sm: "min-h-9 px-2.5 text-xs",
        lg: "min-h-12 px-5",
        icon: "size-11 p-0",
        "icon-xs": "size-8 p-0",
        "icon-sm": "size-9 p-0",
        "icon-lg": "size-12 p-0",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  type = "button",
  ...props
}: ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...(!asChild ? { type } : {})}
      {...props}
    />
  );
}

export { Button };
