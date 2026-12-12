import React from "react";

export function Card({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <section className="fixture-card">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
// marker: thanh-phan-card-005
