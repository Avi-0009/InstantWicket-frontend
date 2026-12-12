import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export interface Option {
  id: string;
  name: string;
  is_captain?: boolean;
  is_wicket_keeper?: boolean;
}

interface Props {
  options: Option[];
  value: string;
  onChange: (id: string) => void;
  placeholder: string;
  label?: string;
  direction?: "up" | "down";
}

export default function CustomDropdown({
  options,
  value,
  onChange,
  placeholder,
  label = placeholder,
  direction = "down",
}: Props) {
  const selected = options.some((option) => option.id === value) ? value : "";

  return (
    <Select value={selected} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="font-semibold">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent side={direction === "up" ? "top" : "bottom"}>
        {options.length ? options.map(({ id, name }) => (
          <SelectItem value={id} key={id}>{name}</SelectItem>
        )) : <p className="px-3 py-2 text-sm text-muted-foreground">No options available</p>}
      </SelectContent>
    </Select>
  );
}
