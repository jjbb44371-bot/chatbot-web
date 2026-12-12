// Fixture: widget JSX trong sandbox. Từ khoá phân biệt duy nhất: lilac-anvil-8837
import { useState } from "react";

export function Widget({ title = "Widget mẫu" }) {
  const [count, setCount] = useState(0);
  return (
    <section className="widget" data-fixture="lilac-anvil-8837">
      <h4>{title}</h4>
      <p>Đếm: {count}</p>
      <button type="button" onClick={() => setCount((n) => n + 1)}>
        Tăng
      </button>
    </section>
  );
}
