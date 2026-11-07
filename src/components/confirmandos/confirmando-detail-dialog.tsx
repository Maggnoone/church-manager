import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  CalendarCheck,
  CalendarClock,
  Church,
  Droplets,
  Mail,
  MapPin,
  Phone,
  User,
  Users,
  Wheat,
} from "lucide-react";
import { ResponsiveDialog } from "@/components/ResponsiveDialog";
import { Badge } from "@/components/ui/badge";
import { calculateAge, formatDate, formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ConfirmandoStatus, ConfirmandoWithRelations } from "@/integrations/supabase/types";

interface ConfirmandoDetailDialogProps {
  confirmando: ConfirmandoWithRelations | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const statusLabel: Record<ConfirmandoStatus, string> = {
  activo: "Activo",
  apto: "Apto",
  confirmado: "Confirmado",
  baja: "Baja",
};

function Empty() {
  return <span className="font-normal text-muted-foreground">—</span>;
}

function DetailField({
  icon: Icon,
  label,
  value,
  className,
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Icon className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm font-medium text-foreground">{value || <Empty />}</dd>
    </div>
  );
}

function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border p-4">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h3>
      <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">{children}</dl>
    </section>
  );
}

function SacramentValue({ received, date }: { received: boolean; date: string | null }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Badge variant={received ? "default" : "outline"}>
        {received ? "Recibido" : "Pendiente"}
      </Badge>
      {received && date && (
        <span className="font-normal text-muted-foreground">{formatDate(date)}</span>
      )}
    </span>
  );
}

function SummaryItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      <div className="mt-1 truncate text-sm font-semibold">{children}</div>
    </div>
  );
}

export function ConfirmandoDetailDialog({
  confirmando: c,
  open,
  onOpenChange,
}: ConfirmandoDetailDialogProps) {
  const age = calculateAge(c?.fecha_nacimiento);

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={c?.full_name ?? "Confirmando"}
      description="Ficha completa del confirmando"
      className="sm:max-w-2xl"
    >
      {c && (
        <div className="scrollbar-themed max-h-[65vh] space-y-4 overflow-y-auto py-2 pr-1">
          <div className="grid grid-cols-2 gap-4 rounded-lg bg-secondary/40 p-4 sm:grid-cols-4">
            <SummaryItem label="Estado">
              <Badge
                variant={
                  c.status === "confirmado"
                    ? "default"
                    : c.status === "apto"
                      ? "secondary"
                      : "outline"
                }
              >
                {statusLabel[c.status] ?? c.status}
              </Badge>
            </SummaryItem>
            <SummaryItem label="CI">{c.dni ?? <Empty />}</SummaryItem>
            <SummaryItem label="Edad">{age !== null ? `${age} años` : <Empty />}</SummaryItem>
            <SummaryItem label="Grupo">{c.grupos?.nombre ?? <Empty />}</SummaryItem>
          </div>

          <DetailSection title="Datos personales">
            <DetailField icon={Phone} label="Teléfono" value={c.telefono} />
            <DetailField icon={Mail} label="Email" value={c.email} />
            <DetailField
              icon={CalendarClock}
              label="Fecha de nacimiento"
              value={c.fecha_nacimiento ? formatDate(c.fecha_nacimiento) : null}
            />
            <DetailField icon={MapPin} label="Dirección" value={c.direccion} />
          </DetailSection>

          <DetailSection title="Familia y padrino">
            <DetailField icon={User} label="Padre" value={c.nombre_padre} />
            <DetailField icon={User} label="Madre" value={c.nombre_madre} />
            <DetailField icon={Phone} label="Contacto de los padres" value={c.contacto_padres} />
            <DetailField
              icon={Users}
              label="Padrino / Madrina"
              value={
                c.padrinos?.full_name ?? <span className="text-muted-foreground">Sin asignar</span>
              }
            />
          </DetailSection>

          <DetailSection title="Sacramentos">
            <DetailField
              icon={Droplets}
              label="Bautismo"
              value={<SacramentValue received={c.has_baptism} date={c.fecha_bautismo} />}
            />
            <DetailField icon={Church} label="Parroquia de bautismo" value={c.parroquia_bautismo} />
            <DetailField
              icon={Wheat}
              label="Primera comunión"
              value={<SacramentValue received={c.has_communion} date={c.fecha_comunion} />}
            />
            <DetailField
              icon={CalendarCheck}
              label="Fecha de confirmación"
              value={c.fecha_confirmacion ? formatDate(c.fecha_confirmacion) : null}
            />
          </DetailSection>

          <section className="rounded-lg border p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Notas
            </h3>
            <p
              className={cn(
                "mt-3 whitespace-pre-wrap break-words text-sm",
                !c.notas?.trim() && "text-muted-foreground",
              )}
            >
              {c.notas?.trim() || "Sin notas."}
            </p>
          </section>

          <div className="flex flex-col gap-1 border-t pt-3 text-xs text-muted-foreground sm:flex-row sm:justify-between">
            <span>Registrado: {formatDateTime(c.created_at)}</span>
            <span>Última actualización: {formatDateTime(c.updated_at)}</span>
          </div>
        </div>
      )}
    </ResponsiveDialog>
  );
}
