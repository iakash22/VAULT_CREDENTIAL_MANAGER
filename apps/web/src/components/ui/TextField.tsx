import type { InputHTMLAttributes } from "react";

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange"> {
  id: string;
  label: string;
  error?: string | null;
  onChange: (value: string) => void;
}

export function TextField({ id, label, error, onChange, className = "", ...rest }: TextFieldProps) {
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <input
        {...rest}
        id={id}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`field ${className}`}
      />
      {error ? <p id={`${id}-error`} className="mt-2 text-sm text-coral-300">{error}</p> : null}
    </div>
  );
}
