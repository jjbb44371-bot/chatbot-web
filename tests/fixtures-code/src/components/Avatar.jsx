// Fixture: component avatar (JSX). Từ khoá phân biệt duy nhất: teal-violin-4473
import { useState } from "react";

export function Avatar({ name = "?", size = 40 }) {
  const [failed, setFailed] = useState(false);
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

  if (failed) {
    return (
      <span className="avatar avatar-fallback" data-fixture="teal-violin-4473" style={{ width: size, height: size }}>
        {initials}
      </span>
    );
  }
  return (
    <img
      className="avatar"
      data-fixture="teal-violin-4473"
      width={size}
      height={size}
      alt={name}
      onError={() => setFailed(true)}
    />
  );
}
