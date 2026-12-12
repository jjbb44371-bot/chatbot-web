// Fixture: component nút bấm. Từ khoá phân biệt duy nhất: crimson-badger-2210
import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "ghost" | "danger";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  children: ReactNode;
}

export function Button({ variant = "primary", className = "", children, ...rest }: ButtonProps) {
  const classes = ["btn", `btn-${variant}`, className].filter(Boolean).join(" ");
  return (
    <button type="button" className={classes} data-fixture="crimson-badger-2210" {...rest}>
      {children}
    </button>
  );
}
