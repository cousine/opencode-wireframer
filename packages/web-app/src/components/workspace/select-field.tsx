import { Select } from "@/components/ui/select";

export interface SelectFieldOption {
  value: string;
  label: string;
}

export interface SelectFieldProps {
  label: string;
  value: string;
  options: SelectFieldOption[];
  placeholder?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}

/**
 * A labelled native select. Native controls keep keyboard behaviour and
 * accessibility for free; the workspace only needs a compact presentation.
 */
export function SelectField({
  label,
  value,
  options,
  placeholder,
  disabled,
  onChange,
}: SelectFieldProps) {
  const hasValue = options.some((option) => option.value === value);

  return (
    <label className="block space-y-1">
      <span className="text-[10px] font-medium text-muted-foreground">
        {label}
      </span>
      <Select
        aria-label={label}
        value={hasValue ? value : ""}
        disabled={disabled || options.length === 0}
        onChange={(event) => onChange(event.target.value)}
      >
        {!hasValue ? (
          <option value="" disabled>
            {placeholder ?? "Select…"}
          </option>
        ) : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
    </label>
  );
}
