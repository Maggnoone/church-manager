import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useMemo, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  attendanceStatusCellStyle,
  formatDateTime,
  exportToCSV,
  exportToXLSX,
  exportToPDF,
} from "@/lib/export";
import {
  ClipboardCheck,
  Download,
  FileCheck,
  FileSpreadsheet,
  FileText,
  PenLine,
  Search,
  X,
} from "lucide-react";
import { useCharlasList, useConfirmandosActivos, useAsistencia, useGruposSimple } from "@/hooks/use-data";
import { ListPagination, LIST_PAGE_SIZE } from "@/components/ListPagination";
import { JustificacionDialog } from "@/components/asistencia/justificacion-dialog";
import { useAuth } from "@/hooks/use-auth";
import type { Asistencia } from "@/integrations/supabase/types";
import { getAttendanceExportDate } from "@/lib/attendance-export-data";
import { attendanceStatusLabel, getAttendanceStatus } from "@/lib/attendance-status";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app/asistencia")({ component: AsistenciaPage });

type AsistenciaChange = { confirmando_id: string; presente: boolean; justificacion: string | null };

// Minúsculas y sin acentos, para que "rondon" encuentre "Rondón".
function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function AsistenciaPage() {
  const qc = useQueryClient();
  const [charlaId, setCharlaId] = useState<string>("");
  const [grupoFilter, setGrupoFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const { user } = useAuth();

  const { data: charlas = [] } = useCharlasList();
  const { data: confirmandos = [] } = useConfirmandosActivos();
  const { data: asistencia = [] } = useAsistencia(charlaId);
  const { data: grupos = [] } = useGruposSimple();

  const asistMap = useMemo(() => {
    const m = new Map<string, Asistencia>();
    asistencia.forEach((a) => m.set(a.confirmando_id, a));
    return m;
  }, [asistencia]);

  // Una justificación solo puede existir con presente = false (CHECK en la BD).
  const saveAsistencia = useMutation({
    mutationFn: async ({ confirmando_id, presente, justificacion }: AsistenciaChange) => {
      const existing = asistMap.get(confirmando_id);
      if (existing?.id) {
        const { error } = await supabase
          .from("asistencia")
          .update({ presente, justificacion })
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("asistencia").insert({
          charla_id: charlaId,
          confirmando_id,
          presente,
          justificacion,
          registered_by: user?.id,
        });
        if (error) throw error;
      }
    },
    onMutate: async ({ confirmando_id, presente, justificacion }) => {
      await qc.cancelQueries({ queryKey: ["asistencia", charlaId] });
      const previous = qc.getQueryData<Asistencia[]>(["asistencia", charlaId]);
      qc.setQueryData<Asistencia[]>(["asistencia", charlaId], (old = []) => {
        const exists = old.some((a) => a.confirmando_id === confirmando_id);
        return exists
          ? old.map((a) =>
              a.confirmando_id === confirmando_id ? { ...a, presente, justificacion } : a,
            )
          : [
              ...old,
              { confirmando_id, presente, justificacion, charla_id: charlaId } as Asistencia,
            ];
      });
      return { previous };
    },
    onError: (e: Error, _vars, ctx) => {
      if (ctx?.previous) qc.setQueryData(["asistencia", charlaId], ctx.previous);
      toast.error(e.message);
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ["asistencia", charlaId] });
      qc.invalidateQueries({ queryKey: ["asistencias"] });
      qc.invalidateQueries({ queryKey: ["asistencia-resumen"] });
      qc.invalidateQueries({ queryKey: ["asistencia-por-confirmando"] });
      qc.invalidateQueries({ queryKey: ["asistencia-historial"] });
    },
  });

  // La justificación se copia al abrir el diálogo para que la actualización optimista no lo altere.
  const [justificando, setJustificando] = useState<{
    id: string;
    nombre: string;
    justificacion: string | null;
  } | null>(null);
  const [savingJustificacion, setSavingJustificacion] = useState(false);

  const handleToggle = (confirmandoId: string, nombre: string, presente: boolean) => {
    const previousJustificacion = asistMap.get(confirmandoId)?.justificacion?.trim() || null;
    saveAsistencia
      .mutateAsync({ confirmando_id: confirmandoId, presente, justificacion: null })
      .then(() => {
        if (!presente || !previousJustificacion) return;
        toast(`Se quitó la justificación de ${nombre}`, {
          action: {
            label: "Deshacer",
            onClick: () =>
              saveAsistencia.mutate({
                confirmando_id: confirmandoId,
                presente: false,
                justificacion: previousJustificacion,
              }),
          },
        });
      })
      .catch(() => {
        // onError ya revirtió el cambio y mostró el error.
      });
  };

  const commitJustificacion = async (justificacion: string | null, successMessage: string) => {
    if (!justificando) return;
    setSavingJustificacion(true);
    try {
      await saveAsistencia.mutateAsync({
        confirmando_id: justificando.id,
        presente: false,
        justificacion,
      });
      setJustificando(null);
      toast.success(successMessage);
    } catch {
      // onError ya revirtió el cambio y mostró el error; el diálogo queda abierto con el texto.
    } finally {
      setSavingJustificacion(false);
    }
  };

  const filteredConfirmandos = useMemo(() => {
    if (grupoFilter === "all") return confirmandos;
    return confirmandos.filter((c) => c.group_id === grupoFilter);
  }, [confirmandos, grupoFilter]);

  // La búsqueda solo afecta la lista visible; los conteos y exportaciones siguen el filtro de grupo.
  const visibleConfirmandos = useMemo(() => {
    const s = normalizeSearch(search);
    if (!s) return filteredConfirmandos;
    return filteredConfirmandos.filter((c) => normalizeSearch(c.full_name ?? "").includes(s));
  }, [filteredConfirmandos, search]);

  const totalPages = Math.max(1, Math.ceil(visibleConfirmandos.length / LIST_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedConfirmandos = visibleConfirmandos.slice(
    (currentPage - 1) * LIST_PAGE_SIZE,
    currentPage * LIST_PAGE_SIZE,
  );

  const { presentes, justificados } = useMemo(() => {
    let presentes = 0;
    let justificados = 0;
    for (const c of filteredConfirmandos) {
      const status = getAttendanceStatus(asistMap.get(c.id));
      if (status === "presente") presentes += 1;
      else if (status === "justificado") justificados += 1;
    }
    return { presentes, justificados };
  }, [filteredConfirmandos, asistMap]);
  const ausentes = filteredConfirmandos.length - presentes - justificados;

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
  }, [charlaId, grupoFilter, search]);

  const charlaSeleccionada = charlas.find((c) => c.id === charlaId);

  const exportData = useMemo(() => {
    if (!charlaId || filteredConfirmandos.length === 0) return [];
    return filteredConfirmandos.map((c) => {
      const a = asistMap.get(c.id);
      const status = getAttendanceStatus(a);
      return {
        Confirmando: c.full_name,
        Grupo: c.grupos?.nombre ?? "Sin grupo",
        Estado: attendanceStatusLabel[status],
        Justificación: status === "justificado" ? (a?.justificacion?.trim() ?? "") : "",
        "Fecha y hora de charla": getAttendanceExportDate(charlaSeleccionada, a),
      };
    });
  }, [charlaId, charlaSeleccionada, filteredConfirmandos, asistMap]);

  const handleExportCSV = () => {
    if (!exportData.length) { toast.error("No hay datos para exportar"); return; }
    const filename = `asistencia-${charlaSeleccionada?.titulo || "charla"}-${new Date().toISOString().split("T")[0]}`;
    exportToCSV(exportData, filename);
    toast.success("CSV exportado correctamente");
  };

  const handleExportXLSX = () => {
    if (!exportData.length) { toast.error("No hay datos para exportar"); return; }
    const filename = `asistencia-${charlaSeleccionada?.titulo || "charla"}-${new Date().toISOString().split("T")[0]}`;
    exportToXLSX(exportData, filename, "Asistencia");
    toast.success("Excel exportado correctamente");
  };

  const handleExportPDF = () => {
    if (!exportData.length) { toast.error("No hay datos para exportar"); return; }
    const filename = `asistencia-${charlaSeleccionada?.titulo || "charla"}-${new Date().toISOString().split("T")[0]}`;
    const columns = ["Confirmando", "Grupo", "Estado", "Justificación", "Fecha y hora de charla"];
    const rows = exportData.map((item) => [
      item["Confirmando"],
      item["Grupo"],
      item["Estado"],
      item["Justificación"] || "—",
      item["Fecha y hora de charla"],
    ]);
    const subtitle = `${formatDateTime(charlaSeleccionada?.fecha)} | ${presentes}/${filteredConfirmandos.length} presentes`;
    exportToPDF(
      "Reporte de Asistencia",
      columns,
      rows,
      filename,
      subtitle,
      attendanceStatusCellStyle(2),
      {
        brandedAttendance: {
          summary: `${filteredConfirmandos.length} confirmandos · ${presentes} presentes · ${justificados} justificados · ${ausentes} ausentes`,
          context: charlaSeleccionada?.titulo || "—",
        },
      },
    );
    toast.success("PDF exportado correctamente");
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold">Pase de Lista</h1>
        <p className="text-sm text-muted-foreground">Selecciona una sesión y marca la asistencia. Optimizado para móvil.</p>
      </div>

      <Card className="shadow-soft">
        <CardHeader><CardTitle className="text-base">Sesión</CardTitle></CardHeader>
        <CardContent>
          <Select value={charlaId} onValueChange={setCharlaId}>
            <SelectTrigger className="min-w-0 gap-2 overflow-hidden [&>span]:min-w-0 [&>span]:flex-1 [&>svg]:shrink-0"><SelectValue placeholder="Selecciona una charla" /></SelectTrigger>
            <SelectContent className="max-w-[calc(100vw-2rem)]">
              {charlas.map((c) => (
                <SelectItem key={c.id} value={c.id} className="min-w-0 items-start py-2 text-left [&>span:last-child]:min-w-0 [&>span:last-child]:flex-1 [&>span:last-child]:whitespace-normal [&>span:last-child]:break-words [&>span:last-child]:line-clamp-2 [&>span:last-child]:leading-snug max-[375px]:[&>span:last-child]:text-[13px]">{formatDateTime(c.fecha)} — {c.titulo}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {charlaId && (
        <Card className="shadow-soft">
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 space-y-0">
            <div className="min-w-0 flex-1">
              <CardTitle className="text-base flex items-center gap-2 min-w-0"><ClipboardCheck className="h-4 w-4 shrink-0" /> Confirmandos</CardTitle>
            </div>
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <Badge className="bg-success hover:bg-success/90 text-success-foreground max-sm:flex-1 max-sm:justify-center">{presentes} presentes</Badge>
              <Badge className="bg-warning hover:bg-warning/90 text-warning-foreground max-sm:flex-1 max-sm:justify-center">
                {justificados} justificados
              </Badge>
              <Badge variant="destructive" className="max-sm:flex-1 max-sm:justify-center">
                {ausentes} ausentes
              </Badge>
              <div className="flex flex-wrap items-center gap-1 max-md:w-full max-md:px-1">
                <Button variant="outline" size="sm" onClick={handleExportCSV} disabled={!exportData.length} className="px-2 sm:px-3 rounded-md max-md:flex-1"><Download className="h-4 w-4" /><span className="ml-1">CSV</span></Button>
                <Button variant="outline" size="sm" onClick={handleExportXLSX} disabled={!exportData.length} className="px-2 sm:px-3 rounded-md max-md:flex-1"><FileSpreadsheet className="h-4 w-4" /><span className="ml-1">Excel</span></Button>
                <Button variant="outline" size="sm" onClick={handleExportPDF} disabled={!exportData.length} className="px-2 sm:px-3 rounded-md max-md:flex-1"><FileText className="h-4 w-4" /><span className="ml-1">PDF</span></Button>
              </div>
            </div>
            <div className="flex w-full flex-col gap-2 sm:flex-row">
              <Select value={grupoFilter} onValueChange={setGrupoFilter}>
                <SelectTrigger className="w-full sm:w-[240px]">
                  <SelectValue placeholder="Todos los grupos" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los grupos</SelectItem>
                  {grupos.map((g) => (
                    <SelectItem key={g.id} value={g.id}>{g.nombre}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="relative w-full sm:w-[280px]">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar confirmando"
                  aria-label="Buscar confirmando por nombre"
                  className="w-full pl-8 pr-8"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm text-muted-foreground hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {paginatedConfirmandos.length === 0 ? (
              <p className="text-center text-sm text-muted-foreground py-8">
                {search.trim() ? `No se encontraron confirmandos con "${search.trim()}".` : "No hay confirmandos en este grupo."}
              </p>
            ) : (
              paginatedConfirmandos.map((c) => {
                const a = asistMap.get(c.id);
                const status = getAttendanceStatus(a);
                const pill = "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold max-[375px]:px-2 max-[375px]:text-[11px]";
                return (
                  <div key={c.id} className="flex items-center justify-between gap-2 rounded-lg border bg-card p-3 shadow-soft max-[375px]:gap-1.5 max-[375px]:rounded-md max-[375px]:p-2">
                    <div className="min-w-0 flex-1 pr-2 max-[375px]:pr-1">
                      <span className="block min-w-0 break-words font-medium text-[15px] leading-snug line-clamp-2 sm:line-clamp-none sm:truncate sm:text-base max-[375px]:text-[13px] max-[375px]:leading-tight">{c.full_name}</span>
                      <span className="block truncate text-xs text-muted-foreground max-[375px]:text-[11px]">
                        {c.grupos?.nombre ?? "Sin grupo"}
                        {status === "justificado" && (
                          <span className="italic"> · “{a?.justificacion?.trim()}”</span>
                        )}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 max-[375px]:gap-1.5">
                      {status === "presente" ? (
                        <span className={cn(pill, "bg-success/10 text-success")}>Presente</span>
                      ) : (
                        <button
                          type="button"
                          aria-haspopup="dialog"
                          onClick={() =>
                            setJustificando({
                              id: c.id,
                              nombre: c.full_name,
                              justificacion: a?.justificacion?.trim() || null,
                            })
                          }
                          className={cn(
                            pill,
                            "relative transition-colors before:absolute before:-inset-x-1 before:-inset-y-2 before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
                            status === "justificado"
                              ? "bg-warning/10 text-warning hover:bg-warning/20"
                              : "bg-destructive/10 text-destructive hover:bg-destructive/20",
                          )}
                        >
                          {status === "justificado" && (
                            <FileCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          )}
                          {attendanceStatusLabel[status]}
                          {status === "ausente" && (
                            <PenLine className="h-3 w-3 shrink-0" aria-hidden="true" />
                          )}
                          <span className="sr-only">
                            {status === "justificado"
                              ? `, ver justificación de ${c.full_name}`
                              : `, justificar ausencia de ${c.full_name}`}
                          </span>
                        </button>
                      )}
                      <Switch
                        checked={!!a?.presente}
                        onCheckedChange={(v) => handleToggle(c.id, c.full_name, v)}
                        aria-label={`Marcar presente a ${c.full_name}`}
                      />
                    </div>
                  </div>
                );
              })
            )}
            <ListPagination
              page={currentPage}
              totalPages={totalPages}
              total={visibleConfirmandos.length}
              itemLabel="confirmandos"
              onPageChange={setPage}
            />
          </CardContent>
        </Card>
      )}

      <JustificacionDialog
        open={!!justificando}
        onOpenChange={(open) => {
          if (!open && !savingJustificacion) setJustificando(null);
        }}
        confirmandoNombre={justificando?.nombre ?? ""}
        charlaLabel={
          charlaSeleccionada
            ? `${charlaSeleccionada.titulo} — ${formatDateTime(charlaSeleccionada.fecha)}`
            : ""
        }
        initialValue={justificando?.justificacion ?? null}
        saving={savingJustificacion}
        onSave={(texto) => commitJustificacion(texto, "Justificación guardada")}
        onRemove={() => commitJustificacion(null, "Justificación quitada")}
      />
    </div>
  );
}
