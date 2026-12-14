import { describe, expect, it } from "vitest";
import { generarPdfEnMemoria } from "../../lib/pdf";
import { generarRecetaPdf, tamanoPdfReceta } from "./recetas.pdf";

const membrete = { medicoNombre: "Lilia", medicoApellido: "Figuera", tituloProfesional: "Médico Fisiatra", colegiatura: "73766" };
const paginas = (pdf: Buffer) => (pdf.toString("latin1").match(/\/Type \/Page\b/g) ?? []).length;

describe("PDF de récipe", () => {
  it("el récipe y las indicaciones salen en la misma hoja", async () => {
    const receta = {
      tipo: "MEDICAMENTO",
      codigoVerificacion: "abc",
      fecha: new Date("2026-11-13T14:00:00Z"),
      diagnostico: "Lumbalgia mecánica",
      indicacionesGenerales: "Reposo relativo por 3 días",
      fechaVencimiento: null,
      paciente: { nombres: "Julio", apellidos: "Romero", documento: "5196083", fechaNacimiento: new Date("1960-03-01") },
      historiaClinica: { alergias: "Penicilina" },
      items: [
        { medicamento: "Ibuprofeno", presentacion: "Tabletas 400 mg", dosis: "1 tableta", frecuencia: "cada 8 horas", duracion: "5 días" },
        { medicamento: "Tiocolchicósido", presentacion: "Cápsulas 4 mg", dosis: "1 cápsula", frecuencia: "cada 12 horas", duracion: "7 días" },
      ],
    } as never;
    const pdf = await generarPdfEnMemoria("CARTA_DOS_TARJETAS", (doc) => generarRecetaPdf(doc, receta, membrete));
    expect(paginas(pdf)).toBe(1);
  });

  it("la orden de exámenes es una sola tarjeta de media carta con los estudios y su preparación", async () => {
    const orden = {
      tipo: "ORDEN_ESTUDIOS",
      codigoVerificacion: "def",
      fecha: new Date("2026-12-14T14:00:00Z"),
      diagnostico: "1) Lumbociática L4-L5\n2) Síndrome del túnel carpiano (D)",
      indicacionesGenerales: "Traer los resultados a la próxima consulta",
      fechaVencimiento: null,
      paciente: { nombres: "Julio", apellidos: "Romero", documento: "5196083", fechaNacimiento: new Date("1960-03-01") },
      historiaClinica: { alergias: null },
      items: [
        { estudio: "Rx de columna lumbosacra AP y lateral", observaciones: null },
        { estudio: "Hematología completa, VSG, PCR", observaciones: "Ayuno de 8 horas" },
        { estudio: "EMG y estudio de conducción nerviosa de miembros superiores", observaciones: null },
      ],
    } as never;
    expect(tamanoPdfReceta("ORDEN_ESTUDIOS")).toBe("MEDIA_CARTA");
    const pdf = await generarPdfEnMemoria("MEDIA_CARTA", (doc) => generarRecetaPdf(doc, orden, membrete));
    expect(paginas(pdf)).toBe(1);
    expect(pdf.toString("latin1")).toContain("/MediaBox [0 0 396 612]");
  });
});
