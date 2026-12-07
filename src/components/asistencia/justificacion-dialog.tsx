import { useEffect, useId, useState, type FormEvent } from "react";
import { ResponsiveDialog } from "@/components/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { JUSTIFICACION_MAX_LENGTH, normalizeJustificacion } from "@/lib/attendance-status";

interface JustificacionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  confirmandoNombre: string;
  charlaLabel: string;
  /** Justificación guardada; null si la ausencia aún no está justificada. */
  initialValue: string | null;
  saving?: boolean;
  onSave: (justificacion: string) => void;
  onRemove: () => void;
}

export function JustificacionDialog({
  open,
  onOpenChange,
  confirmandoNombre,
  charlaLabel,
  initialValue,
  saving = false,
  onSave,
  onRemove,
}: JustificacionDialogProps) {
  const fieldId = useId();
  const [text, setText] = useState(initialValue ?? "");

  useEffect(() => {
    if (open) setText(initialValue ?? "");
  }, [open, initialValue]);

  const normalized = normalizeJustificacion(text);
  const isEditing = !!initialValue;
  const canSave = !!normalized && normalized !== initialValue && !saving;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (canSave && normalized) onSave(normalized);
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? "Justificación de ausencia" : "Justificar ausencia"}
      description={`${confirmandoNombre} · ${charlaLabel}`}
      footer={
        <>
          {isEditing && (
            <Button
              type="button"
              variant="ghost"
              className="text-destructive hover:bg-destructive/10 hover:text-destructive sm:mr-auto"
              onClick={onRemove}
              disabled={saving}
            >
              Quitar justificación
            </Button>
          )}
          <Button type="submit" form={fieldId} disabled={!canSave}>
            {saving ? "Guardando…" : "Guardar"}
          </Button>
        </>
      }
    >
      <form id={fieldId} onSubmit={handleSubmit} className="space-y-2 pb-2">
        <Label htmlFor={`${fieldId}-motivo`}>Motivo *</Label>
        <Textarea
          id={`${fieldId}-motivo`}
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, JUSTIFICACION_MAX_LENGTH))}
          placeholder="Describe la justificación de la ausencia…"
          rows={4}
          maxLength={JUSTIFICACION_MAX_LENGTH}
          autoFocus={!isEditing}
          className="resize-none"
        />
        <p className="text-right text-xs text-muted-foreground">
          {text.length}/{JUSTIFICACION_MAX_LENGTH}
        </p>
      </form>
    </ResponsiveDialog>
  );
}
