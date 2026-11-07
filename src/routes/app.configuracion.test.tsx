import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Route } from "@/routes/app.configuracion";

const mocks = vi.hoisted(() => ({
  insert: vi.fn(),
  update: vi.fn(),
  useProfiles: vi.fn(),
  useUserRoles: vi.fn(),
  invalidateQueries: vi.fn(),
  auth: { isAdmin: false, isCatequista: false },
  grupos: [{ id: "g1", nombre: "Grupo Norte", anio: 2026, descripcion: null, created_at: "2026-01-01T00:00:00.000Z" }],
}));

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return { ...actual, Navigate: ({ to }: { to: string }) => <div>redirect:{to}</div> };
});
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ insert: mocks.insert, update: mocks.update, delete: () => ({ eq: vi.fn().mockResolvedValue({ error: null }) }) }) },
}));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => mocks.auth }));
vi.mock("@/hooks/use-data", () => ({
  useGrupos: () => ({ data: mocks.grupos, isLoading: false }),
  useProfiles: (opts: unknown) => { mocks.useProfiles(opts); return { data: [], isLoading: false }; },
  useUserRoles: (opts: unknown) => { mocks.useUserRoles(opts); return { data: [] }; },
}));
vi.mock("@tanstack/react-query", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-query")>();
  return { ...actual, useQueryClient: () => ({ invalidateQueries: mocks.invalidateQueries }) };
});

const Page = (Route as unknown as { options: { component: ComponentType } }).options.component;

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><Page /></QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth = { isAdmin: false, isCatequista: false };
  mocks.insert.mockResolvedValue({ error: null });
  mocks.update.mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) });
});

describe("/app/configuracion permissions", () => {
  it("redirects users who are neither admin nor catequista", () => {
    renderPage();
    expect(screen.getByText("redirect:/app")).toBeInTheDocument();
  });

  it("lets a catequista manage grupos without seeing users and roles", () => {
    mocks.auth = { isAdmin: false, isCatequista: true };
    renderPage();
    expect(screen.getByText("Grupos / Promociones")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Nuevo grupo/ })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Editar grupo Grupo Norte" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "Eliminar grupo Grupo Norte" }).length).toBeGreaterThan(0);
    expect(screen.queryByText("Usuarios y roles")).toBeNull();
    expect(mocks.useProfiles).toHaveBeenCalledWith({ enabled: false });
    expect(mocks.useUserRoles).toHaveBeenCalledWith({ enabled: false });
  });

  it("shows users and roles to admins", () => {
    mocks.auth = { isAdmin: true, isCatequista: false };
    renderPage();
    expect(screen.getByText("Usuarios y roles")).toBeInTheDocument();
    expect(mocks.useProfiles).toHaveBeenCalledWith({ enabled: true });
  });
});

describe("/app/configuracion grupo editing", () => {
  it("creates a grupo", async () => {
    mocks.auth = { isAdmin: false, isCatequista: true };
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: /Nuevo grupo/ }));
    fireEvent.change(screen.getByLabelText(/Nombre/), { target: { value: "Grupo Sur" } });
    fireEvent.click(screen.getByRole("button", { name: "Crear" }));
    await waitFor(() => expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({ nombre: "Grupo Sur" })));
  });

  it("prefills and updates an existing grupo", async () => {
    mocks.auth = { isAdmin: false, isCatequista: true };
    renderPage();
    fireEvent.click(screen.getAllByRole("button", { name: "Editar grupo Grupo Norte" })[0]);
    const nombre = screen.getByLabelText(/Nombre/);
    expect(nombre).toHaveValue("Grupo Norte");
    fireEvent.change(nombre, { target: { value: "Grupo Norte A" } });
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ nombre: "Grupo Norte A" })));
    expect(mocks.insert).not.toHaveBeenCalled();
  });
});
