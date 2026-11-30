import { useEffect } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  body: string;
  cancelLabel: string;
  confirmLabel: string;
  destructive?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  title,
  body,
  cancelLabel,
  confirmLabel,
  destructive = false,
  busy = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !busy) {
        onCancel();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1D1B]/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-[2px] border border-[#DCD8CE] bg-[#FFFFFF] p-7">
        <h3 id="confirm-dialog-title" className="font-display text-xl font-medium text-[#1A1D1B]">
          {title}
        </h3>
        <p className="mt-2.5 text-sm leading-relaxed text-[#5C615D]">{body}</p>

        <div className="mt-7 flex items-center justify-end gap-3 border-t border-[#DCD8CE] pt-5">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[40px] rounded-[2px] border border-[#DCD8CE] bg-[#FFFFFF] px-4 py-2 text-sm font-medium text-[#1A1D1B] hover:bg-[#F3F1EC] disabled:opacity-50 cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`min-h-[40px] rounded-[2px] px-4 py-2 text-sm font-semibold text-[#FFFFFF] disabled:opacity-50 cursor-pointer ${
              destructive
                ? 'bg-[#8B2121] hover:bg-[#701919]'
                : 'bg-[#164E33] hover:bg-[#113D28]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
