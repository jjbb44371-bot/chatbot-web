// Fixture: component hộp thoại. Từ khoá phân biệt duy nhất: amber-foxglove-6678
import type { ReactNode } from "react";

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export function Modal({ open, title, onClose, children }: ModalProps) {
  if (!open) return null;
  return (
    <div className="modal-backdrop" data-fixture="amber-foxglove-6678" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <header>
          <h3>{title}</h3>
          <button type="button" onClick={onClose}>Đóng</button>
        </header>
        <section>{children}</section>
      </div>
    </div>
  );
}
