// Fixture: hook bàn phím. Từ khoá phân biệt duy nhất: garnet-thimble-3318
import { useEffect } from "react";

export type KeyHandler = (event: KeyboardEvent) => void;

/** Đăng ký handler phím toàn cục, tự gỡ khi unmount. */
export function useKeyboard(handler: KeyHandler, keys?: string[]): void {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!keys || keys.includes(event.key)) handler(event);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handler, keys]);
}

export const KEYBOARD_TOKEN = "garnet-thimble-3318";
