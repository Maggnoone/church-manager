import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveDialog } from "@/components/ResponsiveDialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { DeleteDialog } from "@/components/DeleteDialog";
import { TableSkeleton } from "@/components/TableSkeleton";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { useGrupos, useProfiles, useUserRoles } from "@/hooks/use-data";
import type { UserRoleInsert, AppRole, Grupo, GrupoInsert, GrupoUpdate } from "@/integrations/supabase/types";

export const Route = createFileRoute("/app/configuracion")({ component: ConfigPage });

function ConfigPage() {
  const { isAdmin, isCatequista } = useAuth();
  const canManageGrupos = isAdmin || isCatequista;
  const qc = useQueryClient();
  const [openGrupo, setOpenGrupo] = useState(false);
  const [editingGrupo, setEditingGrupo] = useState<Grupo | null>(null);
  const [grupoForm, setGrupoForm] = useState({ nombre: "", anio: new Date().getFullYear(), descripcion: "" });
  const [openRol, setOpenRol] = useState(false);
  const [rolForm, setRolForm] = useState({ user_id: "", role: "catequista" as AppRole });

  const { data: grupos = [], isLoading: loadingGrupos } = useGrupos();
  const { data: profiles = [], isLoading: loadingProfiles } = useProfiles({ enabled: isAdmin });
  const { data: roles = [] } = useUserRoles({ enabled: isAdmin });

  const emptyGrupoForm = () => ({ nombre: "", anio: new Date().getFullYear(), descripcion: "" });
  const openNewGrupo = () => { setEditingGrupo(null); setGrupoForm(emptyGrupoForm()); setOpenGrupo(true); };
  const openEditGrupo = (g: Grupo) => { setEditingGrupo(g); setGrupoForm({ nombre: g.nombre, anio: g.anio, descripcion: g.descripcion ?? "" }); setOpenGrupo(true); };

  const rolesByUser = roles.reduce<Record<string, string[]>>((acc, r) => { (acc[r.user_id] ||= []).push(r.role); return acc; }, {});

  const saveGrupo = useMutation({
    mutationFn: async () => {
      const nombre = grupoForm.nombre.trim();
      if (!nombre) throw new Error("El nombre del grupo es obligatorio");
      const payload: GrupoInsert & GrupoUpdate = { nombre, anio: Number(grupoForm.anio), descripcion: grupoForm.descripcion || null };
      const { error } = editingGrupo
        ? await supabase.from("grupos").update(payload).eq("id", editingGrupo.id)
        : await supabase.from("grupos").insert(payload);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(editingGrupo ? "Grupo actualizado" : "Grupo creado");
      qc.invalidateQueries({ queryKey: ["grupos"] });
      qc.invalidateQueries({ queryKey: ["grupos-simple"] });
      setOpenGrupo(false);
      setEditingGrupo(null);
      setGrupoForm(emptyGrupoForm());
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeGrupo = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("grupos").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Grupo eliminado. Los confirmandos y las charlas asociados quedaron sin grupo.");
      qc.invalidateQueries({ queryKey: ["grupos"] });
      qc.invalidateQueries({ queryKey: ["grupos-simple"] });
      qc.invalidateQueries({ queryKey: ["confirmandos"] });
      qc.invalidateQueries({ queryKey: ["charlas"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const saveRol = useMutation({
    mutationFn: async () => {
      const payload: UserRoleInsert = { user_id: rolForm.user_id, role: rolForm.role };
      const { error } = await supabase.from("user_roles").insert(payload); if (error) throw error;
    },
    onSuccess: () => { toast.success("Rol asignado"); qc.invalidateQueries({ queryKey: ["user-roles"] }); setOpenRol(false); },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeRol = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("user_roles").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => { toast.success("Eliminado"); qc.invalidateQueries({ queryKey: ["user-roles"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!canManageGrupos) return <Navigate to="/app" />;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold">Configuración</h1>
        <p className="text-sm text-muted-foreground">{isAdmin ? "Gestiona grupos y permisos." : "Gestiona los grupos de catequesis."}</p>
      </div>

      <Card className="shadow-soft">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div><CardTitle className="text-base">Grupos / Promociones</CardTitle><CardDescription>Organiza los confirmandos por grupo de catequesis.</CardDescription></div>
          <Button size="sm" onClick={openNewGrupo} className="max-sm:w-full"><Plus className="mr-2 h-4 w-4" />Nuevo grupo</Button>
        </CardHeader>
        <CardContent>
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <Table>
              <TableHeader><TableRow><TableHead>Nombre</TableHead><TableHead>Año</TableHead><TableHead>Descripción</TableHead><TableHead className="text-right">Acciones</TableHead></TableRow></TableHeader>
              <TableBody>
                {loadingGrupos ? (
                  <TableRow><TableCell colSpan={4} className="py-0"><TableSkeleton cols={4} rows={3} /></TableCell></TableRow>
                ) : grupos.length === 0 ? (
                  <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-6">No hay grupos creados.</TableCell></TableRow>
                ) : (
                  grupos.map((g) => <TableRow key={g.id}><TableCell className="font-medium">{g.nombre}</TableCell><TableCell>{g.anio}</TableCell><TableCell className="text-muted-foreground">{g.descripcion ?? "—"}</TableCell><TableCell className="text-right"><Button size="icon" variant="ghost" title={`Editar grupo ${g.nombre}`} aria-label={`Editar grupo ${g.nombre}`} onClick={() => openEditGrupo(g)}><Pencil className="h-4 w-4" /></Button><DeleteDialog title={`¿Eliminar el grupo "${g.nombre}"?`} description="Los confirmandos y las charlas asociados no se eliminarán, pero quedarán sin grupo." trigger={<Button size="icon" variant="ghost" title={`Eliminar grupo ${g.nombre}`} aria-label={`Eliminar grupo ${g.nombre}`} disabled={removeGrupo.isPending}><Trash2 className="h-4 w-4 text-destructive" /></Button>} onConfirm={() => removeGrupo.mutate(g.id)} isPending={removeGrupo.isPending} /></TableCell></TableRow>)
                )}
              </TableBody>
            </Table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {loadingGrupos ? (
              Array.from({ length: 2 }).map((_, i) => (
                <Card key={i} className="shadow-soft"><CardContent className="p-4 space-y-2"><Skeleton className="h-5 w-3/4" /><Skeleton className="h-4 w-1/2" /></CardContent></Card>
              ))
            ) : grupos.length === 0 ? (
              <p className="text-center text-muted-foreground py-6">No hay grupos creados.</p>
            ) : (
              grupos.map((g) => (
                <Card key={g.id} className="shadow-soft">
                  <CardContent className="p-4 space-y-2 max-[375px]:p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold leading-snug max-[375px]:text-[13px]">{g.nombre}</span>
                      <Badge variant="secondary" className="shrink-0">{g.anio}</Badge>
                    </div>
                    {g.descripcion ? (
                      <p className="break-words text-sm text-muted-foreground line-clamp-3 max-[375px]:text-[13px]">{g.descripcion}</p>
                    ) : (
                      <p className="text-sm text-muted-foreground/70 max-[375px]:text-[13px]">Sin descripción</p>
                    )}
                    <div className="flex justify-end gap-1 pt-1"><Button size="sm" variant="ghost" onClick={() => openEditGrupo(g)}><Pencil className="mr-2 h-4 w-4" />Editar</Button><DeleteDialog title={`¿Eliminar el grupo "${g.nombre}"?`} description="Los confirmandos y las charlas asociados no se eliminarán, pero quedarán sin grupo." trigger={<Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" disabled={removeGrupo.isPending}><Trash2 className="mr-2 h-4 w-4" />Eliminar grupo</Button>} onConfirm={() => removeGrupo.mutate(g.id)} isPending={removeGrupo.isPending} /></div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      {isAdmin && (<Card className="shadow-soft">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div><CardTitle className="text-base">Usuarios y roles</CardTitle><CardDescription>Asigna roles: admin, catequista o tesorero.</CardDescription></div>
          <Button size="sm" onClick={() => setOpenRol(true)}><Plus className="mr-2 h-4 w-4" />Asignar rol</Button>
        </CardHeader>
        <CardContent>
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <Table>
              <TableHeader><TableRow><TableHead>Usuario</TableHead><TableHead>Email</TableHead><TableHead>Roles</TableHead><TableHead className="text-right">Acciones</TableHead></TableRow></TableHeader>
              <TableBody>
                {loadingProfiles ? (
                  <TableRow><TableCell colSpan={4} className="py-0"><TableSkeleton cols={4} rows={3} /></TableCell></TableRow>
                ) : profiles.length === 0 ? (
                  <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-6">No hay usuarios registrados.</TableCell></TableRow>
                ) : (
                  profiles.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">{p.full_name || "—"}</TableCell>
                      <TableCell>{p.email}</TableCell>
                      <TableCell><div className="flex gap-1 flex-wrap">{(rolesByUser[p.id] ?? []).map((r) => <Badge key={r} variant="secondary">{r}</Badge>)}</div></TableCell>
                      <TableCell className="text-right">
                        {roles.filter((r) => r.user_id === p.id).map((r) => (
                          <DeleteDialog
                            key={r.id}
                            title={`¿Quitar rol "${r.role}"?`}
                            description={`Se eliminará el rol de ${p.full_name || p.email}.`}
                            trigger={
                              <Button size="icon" variant="ghost" title={`Quitar ${r.role}`} aria-label={`Quitar rol ${r.role} a ${p.full_name || p.email}`} disabled={removeRol.isPending}>
                                <Trash2 className="h-3 w-3 text-destructive" />
                              </Button>
                            }
                            onConfirm={() => removeRol.mutate(r.id)}
                            isPending={removeRol.isPending}
                          />
                        ))}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {/* Mobile cards */}
          <div className="md:hidden space-y-3">
            {loadingProfiles ? (
              Array.from({ length: 2 }).map((_, i) => (
                <Card key={i} className="shadow-soft"><CardContent className="p-4 space-y-2"><Skeleton className="h-5 w-3/4" /><Skeleton className="h-4 w-1/2" /></CardContent></Card>
              ))
            ) : profiles.length === 0 ? (
              <p className="text-center text-muted-foreground py-6">No hay usuarios registrados.</p>
            ) : (
              profiles.map((p) => (
                <Card key={p.id} className="shadow-soft">
                  <CardContent className="p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{p.full_name || p.email}</span>
                      <div className="flex gap-1">
                        {roles.filter((r) => r.user_id === p.id).map((r) => (
                          <DeleteDialog
                            key={r.id}
                            title={`¿Quitar rol "${r.role}"?`}
                            description={`Se eliminará el rol de ${p.full_name || p.email}.`}
                            trigger={
                              <Button size="icon" variant="ghost" title={`Quitar ${r.role}`} aria-label={`Quitar rol ${r.role} a ${p.full_name || p.email}`} disabled={removeRol.isPending}>
                                <Trash2 className="h-3 w-3 text-destructive" />
                              </Button>
                            }
                            onConfirm={() => removeRol.mutate(r.id)}
                            isPending={removeRol.isPending}
                          />
                        ))}
                      </div>
                    </div>
                    <div className="flex items-start justify-between gap-2 text-sm"><span className="text-muted-foreground">Email</span><span>{p.email}</span></div>
                    <div className="flex items-start justify-between gap-2 text-sm"><span className="text-muted-foreground">Roles</span><div className="flex gap-1 flex-wrap">{(rolesByUser[p.id] ?? []).map((r) => <Badge key={r} variant="secondary">{r}</Badge>)}</div></div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </CardContent>
      </Card>)}

      <ResponsiveDialog open={openGrupo} onOpenChange={setOpenGrupo} title={editingGrupo ? "Editar grupo" : "Nuevo grupo"}>
        <div className="space-y-4">
          <div><Label htmlFor="grupo-nombre">Nombre *</Label><Input id="grupo-nombre" value={grupoForm.nombre} onChange={(e) => setGrupoForm({ ...grupoForm, nombre: e.target.value })} /></div>
          <div><Label htmlFor="grupo-anio">Año</Label><Input id="grupo-anio" type="number" value={grupoForm.anio} onChange={(e) => setGrupoForm({ ...grupoForm, anio: Number(e.target.value) })} /></div>
          <div><Label htmlFor="grupo-descripcion">Descripción</Label><Input id="grupo-descripcion" value={grupoForm.descripcion} onChange={(e) => setGrupoForm({ ...grupoForm, descripcion: e.target.value })} /></div>
        </div>
        <div className="flex flex-wrap gap-2 justify-end mt-4">
          <Button variant="outline" onClick={() => setOpenGrupo(false)}>Cancelar</Button>
          <Button onClick={() => saveGrupo.mutate()} disabled={saveGrupo.isPending}>{editingGrupo ? "Guardar" : "Crear"}</Button>
        </div>
      </ResponsiveDialog>

      {isAdmin && (<ResponsiveDialog open={openRol} onOpenChange={setOpenRol} title="Asignar rol">
        <div className="space-y-4">
          <div><Label>Usuario</Label>
            <Select value={rolForm.user_id} onValueChange={(v) => setRolForm({ ...rolForm, user_id: v })}>
              <SelectTrigger><SelectValue placeholder="Seleccionar" /></SelectTrigger>
              <SelectContent>{profiles.map((p) => <SelectItem key={p.id} value={p.id}>{p.email}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div><Label>Rol</Label>
            <Select value={rolForm.role} onValueChange={(v) => setRolForm({ ...rolForm, role: v as AppRole })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="catequista">Catequista</SelectItem>
                <SelectItem value="tesorero">Tesorero</SelectItem>
                <SelectItem value="secretaria">Secretaria</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 justify-end mt-4">
          <Button variant="outline" onClick={() => setOpenRol(false)}>Cancelar</Button>
          <Button onClick={() => saveRol.mutate()}>Asignar</Button>
        </div>
      </ResponsiveDialog>)}
    </div>
  );
}
