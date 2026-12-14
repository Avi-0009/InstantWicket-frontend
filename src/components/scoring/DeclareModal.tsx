import { useRef } from "react";
import { CircleAlert } from "lucide-react";
import { AlertDialog } from "radix-ui";
import { Button } from "@/components/ui/button";

interface DeclareModalProps {
  isOpen: boolean;
  busy: boolean;
  score: number;
  wickets: number;
  overs: number;
  onConfirm: () => void;
  onCancel: () => void;
}

export function DeclareModal({ isOpen, busy, score, wickets, overs, onConfirm, onCancel }: DeclareModalProps) {
  const previousFocus = useRef<HTMLElement | null>(null);

  return (
    <AlertDialog.Root open={isOpen} onOpenChange={(open) => { if (!open) onCancel(); }}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="dialog-overlay" />
        <AlertDialog.Content
          className="dialog-panel foundation-card"
          onOpenAutoFocus={() => {
            previousFocus.current = document.activeElement instanceof HTMLElement
              ? document.activeElement : null;
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            previousFocus.current?.focus();
          }}
        >
          <span className="mb-4 inline-flex size-10 items-center justify-center rounded-lg bg-destructive-soft text-destructive">
            <CircleAlert size={20} aria-hidden="true" />
          </span>
          <AlertDialog.Title className="mb-2 font-display text-2xl font-bold">
            Declare innings?
          </AlertDialog.Title>
          <AlertDialog.Description className="mb-4 text-sm text-muted-foreground">
            This ends the current innings.
          </AlertDialog.Description>
          <dl className="mb-5 grid grid-cols-2 gap-3 rounded-lg border border-border bg-background p-3">
            <div><dt className="text-xs text-muted-foreground">Final score</dt><dd className="font-bold">{score}/{wickets}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Overs played</dt><dd className="font-bold">{overs}</dd></div>
          </dl>
          <div className="flex justify-end gap-2">
            <AlertDialog.Cancel asChild><Button variant="outline">Cancel</Button></AlertDialog.Cancel>
            <Button disabled={busy} variant="destructive" onClick={onConfirm}>End innings</Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
