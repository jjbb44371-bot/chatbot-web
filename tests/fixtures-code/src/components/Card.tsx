// Fixture: component thẻ nội dung. Từ khoá phân biệt duy nhất: silver-willow-3345
import type { ReactNode } from "react";

interface CardProps {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function Card({ title, children, footer }: CardProps) {
  return (
    <article className="card" data-fixture="silver-willow-3345">
      <header>
        <h3>{title}</h3>
      </header>
      <section>{children}</section>
      {footer ? <footer>{footer}</footer> : null}
    </article>
  );
}
