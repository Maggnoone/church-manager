import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ResponsiveDialog } from "@/components/ResponsiveDialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CharlaDateTimeField } from "@/components/charla-date-time-field";
import { Badge } from "@/components/ui/badge";
import { Plus, Pencil, Trash2, Inbox } from "lucide-react";
import { DeleteDialog } from "@/components/DeleteDialog";
import { TableSkeleton } from "@/components/TableSkeleton";
import { FieldError } from "@/components/FieldError";
import { ListPagination, LIST_PAGE_SIZE } from "@/components/ListPagination";
import { toast } from "sonner";
import { formatDateTime } from "@/lib/export";
import { localDateTimeFields, localDateTimeToISOString, timestampToLocalDateTimeFields } from "@/lib/session-date-time";
import { useAuth } from "@/hooks/use-auth";
import { useCharlas, useGruposSimple } from "@/hooks/use-data";
import type { Charla, CharlaInsert, SessionType } from "@/integrations/supabase/types";

export const Route = createFileRoute("/app/charlas")({ component: CharlasPage });

const schema = z.object({
  titulo: z.string().min(2).max(120),
  descripcion: z.string().max(2000).optional().or(z.literal("")),
  fecha: z.string().min(1, "Requerido"),
  hora: z.string().min(1, "Requerido"),
  minuto: z.string().min(1, "Requerido"),
  periodo: z.enum(["AM", "PM"]),
  duracion_min: z.coerce.number().int().min(15).max(600),
  ponente: z.string().max(120).optional().or(z.literal("")),
  ubicacion: z.string().max(120).optional().or(z.literal("")),
  tipo: z.enum(["charla", "convivencia", "retiro", "celebracion"]),
  group_id: z.string().nullable(),
});
type FormValues = z.infer<typeof schema>;

function CharlasPage() {
  const qc = useQueryClient();
  const { isAdmin, isCatequista, isSecretaria } = useAuth();
  const canDelete = isAdmin || isCatequista;
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Charla | null>(null);

  const { data: rows = [], isLoading } = useCharlas();
  const { data: grupos = [] } = useGruposSimple();
  const groupNames = new Map(grupos.map((grupo) => [grupo.id, grupo.nombre]));

  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(rows.length / LIST_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = rows.slice((currentPage - 1) * LIST_PAGE_SIZE, currentPage * LIST_PAGE_SIZE);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      titulo: "",
      duracion_min: 60,
      tipo: "charla",
      fecha: "",
      hora: "",
      minuto: "00",
      periodo: "AM",
      group_id: null,
    },
  });

  const openNew = () => {
    const time = localDateTimeFields(new Date());
    setEditing(null);
    form.reset({
      titulo: "",
      descripcion: "",
      duracion_min: 60,
      tipo: "charla",
      ponente: "",
      ubicacion: "",
      fecha: time.date,
      hora: time.hour,
      minuto: time.minute,
      periodo: time.period,
      group_id: null,
    });
    setOpen(true);
  };
  const openEdit = (r: Charla) => {
    const time = timestampToLocalDateTimeFields(r.fecha);
    setEditing(r);
    form.reset({
      titulo: r.titulo,
      descripcion: r.descripcion ?? "",
      fecha: time.date,
      hora: time.hour,
      minuto: time.minute,
      periodo: time.period,
      duracion_min: r.duracion_min ?? 60,
      ponente: r.ponente ?? "",
      ubicacion: r.ubicacion ?? "",
      tipo: r.tipo,
      group_id: r.group_id ?? null,
    });
    setOpen(true);
  };

  const buildPayload = (v: FormValues): CharlaInsert => ({
    titulo: v.titulo,
    fecha: localDateTimeToISOString({ date: v.fecha, hour: v.hora, minute: v.minuto, period: v.periodo }),
    duracion_min: v.duracion_min,
    tipo: v.tipo as SessionType,
    descripcion: v.descripcion || null,
    ponente: v.ponente || null,
    ubicacion: v.ubicacion || null,
    group_id: v.group_id,
  });

  const save = useMutation({
    mutationFn: async (v: FormValues) => {
      const payload = buildPayload(v);
      const { error } = editing ? await supabase.from("charlas").update(payload).eq("id", editing.id) : await supabase.from("charlas").insert(payload);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Guardado");
      qc.invalidateQueries({ queryKey: ["charlas"] });
      qc.invalidateQueries({ queryKey: ["asistencia-resumen"] });
      setOpen(false);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("charlas").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { toast.success("Eliminada"); qc.invalidateQueries({ queryKey: ["charlas"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  const tipoColor: Record<string, "default" | "secondary" | "outline"> = { retiro: "default", convivencia: "secondary", charla: "outline", celebracion: "default" };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold">Charlas y Encuentros</h1>
          <p className="text-sm text-muted-foreground">Itinerario formativo: catequesis, convivencias y retiro.</p>
        </div>
        {!isSecretaria && (<Button onClick={openNew} className="max-sm:w-full"><Plus className="mr-2 h-4 w-4" />Nueva</Button>)}
      </div>

      <Card className="shadow-soft">
        <CardHeader><CardTitle className="text-base">{rows.length} sesiones</CardTitle></CardHeader>
        <CardContent>
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Título</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Ponente</TableHead>
                  <TableHead>Ubicación</TableHead>
                  <TableHead>Grupo</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="py-0">
                      <TableSkeleton cols={7} rows={5} />
                    </TableCell>
                  </TableRow>
                ) : rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                    <div className="flex flex-col items-center gap-2">
                      <Inbox className="h-8 w-8 opacity-40" />
                      <p>No hay sesiones programadas.</p>
                      {!isSecretaria && (<Button size="sm" variant="outline" onClick={openNew}><Plus className="mr-2 h-4 w-4" />Nueva sesión</Button>)}
                    </div>
                    </TableCell>
                  </TableRow>
                ) : paginated.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>{formatDateTime(r.fecha)}</TableCell>
                    <TableCell className="font-medium">{r.titulo}</TableCell>
                    <TableCell><Badge variant={tipoColor[r.tipo] ?? "outline"}>{r.tipo}</Badge></TableCell>
                    <TableCell>{r.ponente ?? "—"}</TableCell>
                    <TableCell>{r.ubicacion ?? "—"}</TableCell>
                    <TableCell>{(r.group_id && groupNames.get(r.group_id)) || "—"}</TableCell>
                    <TableCell className="text-right">
                      {!isSecretaria && (<Button size="icon" variant="ghost" aria-label={`Editar charla ${r.titulo}`} onClick={() => openEdit(r)}><Pencil className="h-4 w-4" /></Button>)}
                      {canDelete && (
                        <DeleteDialog
                          title={`¿Eliminar charla "${r.titulo}"?`}
                          description="Esta acción eliminará permanentemente la sesión del itinerario, junto con la asistencia y los materiales registrados en ella."
                          trigger={
                            <Button size="icon" variant="ghost" aria-label={`Eliminar charla ${r.titulo}`} disabled={remove.isPending}>
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          }
                          onConfirm={() => remove.mutate(r.id)}
                          isPending={remove.isPending}
                        />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {isLoading ? (
              Array.from({ length: 3 }).map((_, i) => (
                <Card key={i} className="shadow-soft"><CardContent className="p-4 space-y-2"><Skeleton className="h-5 w-3/4" /><Skeleton className="h-4 w-1/2" /></CardContent></Card>
              ))
            ) : rows.length === 0 ? (
              <div className="text-center text-muted-foreground py-8">
                <div className="flex flex-col items-center gap-2">
                  <Inbox className="h-8 w-8 opacity-40" />
                  <p>No hay sesiones programadas.</p>
                  {!isSecretaria && (<Button size="sm" variant="outline" onClick={openNew}><Plus className="mr-2 h-4 w-4" />Nueva sesión</Button>)}
                </div>
              </div>
            ) : (
              paginated.map((r) => (
                <Card key={r.id} className="shadow-soft">
                  <CardContent className="p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{r.titulo}</span>
                      <div className="flex gap-1">
                        {!isSecretaria && (<Button size="icon" variant="ghost" aria-label={`Editar charla ${r.titulo}`} onClick={() => openEdit(r)}><Pencil className="h-4 w-4" /></Button>)}
                        {canDelete && (
                          <DeleteDialog
                            title={`¿Eliminar charla "${r.titulo}"?`}
                            description="Esta acción eliminará permanentemente la sesión del itinerario, junto con la asistencia y los materiales registrados en ella."
                            trigger={
                              <Button size="icon" variant="ghost" aria-label={`Eliminar charla ${r.titulo}`} disabled={remove.isPending}>
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            }
                            onConfirm={() => remove.mutate(r.id)}
                            isPending={remove.isPending}
                          />
                        )}
                      </div>
                    </div>
                    <div className="flex items-start justify-between gap-2 text-sm"><span className="text-muted-foreground">Fecha</span><span>{formatDateTime(r.fecha)}</span></div>
                    <div className="flex items-start justify-between gap-2 text-sm"><span className="text-muted-foreground">Tipo</span><Badge variant={tipoColor[r.tipo] ?? "outline"}>{r.tipo}</Badge></div>
                    <div className="flex items-start justify-between gap-2 text-sm"><span className="text-muted-foreground">Ponente</span><span>{r.ponente ?? "—"}</span></div>
                    <div className="flex items-start justify-between gap-2 text-sm"><span className="text-muted-foreground">Ubicación</span><span>{r.ubicacion ?? "—"}</span></div>
                    <div className="flex items-start justify-between gap-2 text-sm">
                      <span className="text-muted-foreground">Grupo</span>
                      <span>{(r.group_id && groupNames.get(r.group_id)) || "—"}</span>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
          <ListPagination
            page={currentPage}
            totalPages={totalPages}
            total={rows.length}
            itemLabel="sesiones"
            onPageChange={setPage}
          />
        </CardContent>
      </Card>

      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title={editing ? "Editar sesión" : "Nueva sesión"}
      >
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2 space-y-1">
            <Label htmlFor="titulo">Título <span className="text-destructive">*</span></Label>
            <Input id="titulo" {...form.register("titulo")} aria-invalid={!!form.formState.errors.titulo} />
            <FieldError name="titulo" form={form} />
          </div>
          <div className="sm:col-span-2 space-y-1">
            <Label>Fecha y hora <span className="text-destructive">*</span></Label>
            <CharlaDateTimeField
              date={form.watch("fecha")}
              hour={form.watch("hora")}
              minute={form.watch("minuto")}
              period={form.watch("periodo")}
              onDateChange={(date) => form.setValue("fecha", date, { shouldValidate: true })}
              onHourChange={(hour) => form.setValue("hora", hour, { shouldValidate: true })}
              onMinuteChange={(minute) => form.setValue("minuto", minute, { shouldValidate: true })}
              onPeriodChange={(period) => form.setValue("periodo", period, { shouldValidate: true })}
            />
            <FieldError name="fecha" form={form} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="duracion_min">Duración (min)</Label>
            <Input id="duracion_min" type="number" {...form.register("duracion_min")} aria-invalid={!!form.formState.errors.duracion_min} />
            <FieldError name="duracion_min" form={form} />
          </div>
          <div className="space-y-1">
            <Label>Tipo</Label>
            <Select value={form.watch("tipo")} onValueChange={(v) => form.setValue("tipo", v as SessionType)}>
              <SelectTrigger aria-invalid={!!form.formState.errors.tipo}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="charla">Charla</SelectItem>
                <SelectItem value="convivencia">Convivencia</SelectItem>
                <SelectItem value="retiro">Retiro</SelectItem>
                <SelectItem value="celebracion">Celebración</SelectItem>
              </SelectContent>
            </Select>
            <FieldError name="tipo" form={form} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="grupo">Grupo</Label>
            <Select
              value={form.watch("group_id") ?? "sin-grupo"}
              onValueChange={(value) =>
                form.setValue("group_id", value === "sin-grupo" ? null : value)
              }
            >
              <SelectTrigger id="grupo" aria-label="Grupo">
                <SelectValue placeholder="Sin grupo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="sin-grupo">Sin grupo</SelectItem>
                {grupos.map((grupo) => (
                  <SelectItem key={grupo.id} value={grupo.id}>
                    {grupo.nombre}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="ponente">Ponente</Label>
            <Input id="ponente" {...form.register("ponente")} aria-invalid={!!form.formState.errors.ponente} />
            <FieldError name="ponente" form={form} />
          </div>
          <div className="sm:col-span-2 space-y-1">
            <Label htmlFor="ubicacion">Ubicación</Label>
            <Input id="ubicacion" {...form.register("ubicacion")} aria-invalid={!!form.formState.errors.ubicacion} />
            <FieldError name="ubicacion" form={form} />
          </div>
          <div className="sm:col-span-2 space-y-1">
            <Label htmlFor="descripcion">Descripción</Label>
            <Textarea id="descripcion" rows={3} {...form.register("descripcion")} aria-invalid={!!form.formState.errors.descripcion} />
            <FieldError name="descripcion" form={form} />
          </div>
          <div className="flex flex-wrap gap-2 justify-end mt-4 sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={save.isPending}>Guardar</Button>
          </div>
        </form>
      </ResponsiveDialog>
    </div>
  );
}
