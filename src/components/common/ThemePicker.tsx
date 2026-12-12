import { useId } from "react";
import { Check, SlidersHorizontal } from "lucide-react";
import { Popover } from "radix-ui";
import { Button } from "@/components/ui/button";
import { themes, useThemeStore } from "@/store/useThemeStore";

export function ThemePicker() {
  const group = useId();
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);

  return (
    <fieldset className="theme-options">
      <legend className="sr-only">Color theme</legend>
      {themes.map(({ id, label, description }) => (
        <label className="theme-option" key={id}>
          <input
            type="radio"
            className="sr-only"
            name={group}
            value={id}
            checked={theme === id}
            onChange={() => setTheme(id)}
            aria-label={label}
          />
          <span className="theme-swatch" data-preview={id} aria-hidden="true">
            <i />
            <i />
          </span>
          <span className="theme-option-copy">
            <strong>{label}</strong>
            <small>{description}</small>
          </span>
          <Check className="theme-option-mark" size={16} aria-hidden="true" />
        </label>
      ))}
    </fieldset>
  );
}

export function AppearanceMenu() {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button variant="outline" size="icon" aria-label="Appearance" title="Appearance">
          <SlidersHorizontal aria-hidden="true" />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={9}
          collisionPadding={12}
          className="appearance-popover glass-surface"
          aria-label="Appearance"
        >
          <h2 className="px-1 pb-2 text-base font-bold">Appearance</h2>
          <ThemePicker />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
