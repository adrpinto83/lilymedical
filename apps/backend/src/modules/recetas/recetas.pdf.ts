import { Prisma } from "@prisma/client";
import {
  TamanoPdf,
  dibujarEncabezadoTarjeta,
  dibujarLineaCredenciales,
  dibujarCajaContenido,
  dibujarCamposPaciente,
  dibujarPieContacto,
  Membrete,
} from "../../lib/pdf";

type RecetaConDetalle = Prisma.RecetaGetPayload<{
  include: { items: true; paciente: true; historiaClinica: { select: { alergias: true } } };
}>;

const BOX_Y = 128;
const BOX_ALTURA = 400;
const BOX_X = 34;
const BOX_ANCHO = 328;
const ANCHO_TARJETA = 396; // media carta; la hoja es carta horizontal (2 tarjetas)

const ETIQUETA_RECIPE: Record<RecetaConDetalle["tipo"], string> = {
  MEDICAMENTO: "Recipe",
  ORDEN_TERAPIA: "Orden de terapia",
  ORDEN_ESTUDIOS: "Orden de exámenes",
};

// La orden de exámenes es una sola tarjeta de media carta (la preparación
// va debajo de cada estudio); récipes y órdenes de terapia llevan dos.
export function tamanoPdfReceta(tipo: RecetaConDetalle["tipo"]): TamanoPdf {
  return tipo === "ORDEN_ESTUDIOS" ? "MEDIA_CARTA" : "CARTA_DOS_TARJETAS";
}

// Hoja carta horizontal con dos tarjetas de media carta, igual que el
// talonario físico: a la izquierda el récipe (qué se indica) y a la derecha
// las indicaciones (cómo usarlo). Se imprimen juntas y se cortan por la mitad.
// El documento debe crearse con `tamanoPdfReceta(receta.tipo)`.
export async function generarRecetaPdf(
  doc: PDFKit.PDFDocument,
  receta: RecetaConDetalle,
  membrete: Membrete
) {
  if (receta.tipo === "ORDEN_ESTUDIOS") {
    await dibujarTarjeta(doc, receta, membrete, ETIQUETA_RECIPE[receta.tipo], dibujarOrdenEstudios(doc, receta));
    return;
  }

  await dibujarTarjeta(doc, receta, membrete, ETIQUETA_RECIPE[receta.tipo], dibujarRecipe(doc, receta));

  doc.save();
  doc.translate(ANCHO_TARJETA, 0);
  await dibujarTarjeta(doc, receta, membrete, "Indicaciones", dibujarIndicaciones(doc, receta));
  doc.restore();

  // Guía de corte entre las dos mitades
  doc
    .strokeColor("#dbe7ee")
    .lineWidth(0.5)
    .dash(4, { space: 4 })
    .moveTo(ANCHO_TARJETA, 12)
    .lineTo(ANCHO_TARJETA, 600)
    .stroke()
    .undash();
}

async function dibujarTarjeta(
  doc: PDFKit.PDFDocument,
  receta: RecetaConDetalle,
  membrete: Membrete,
  etiqueta: string,
  dibujarContenido: (y: number) => void
) {
  await dibujarEncabezadoTarjeta(doc, membrete, receta.codigoVerificacion);
  dibujarLineaCredenciales(doc, membrete, 100);
  dibujarCajaContenido(doc, BOX_Y, BOX_ALTURA);

  let y = dibujarCamposPaciente(doc, BOX_Y + 14, receta.paciente, receta.fecha);

  if (receta.historiaClinica?.alergias) {
    doc
      .font("Body-Bold")
      .fillColor("#b91c1c")
      .fontSize(8.5)
      .text(`⚠ Alergias: ${receta.historiaClinica.alergias}`, BOX_X, y, { width: BOX_ANCHO });
    y = doc.y + 8;
  }

  doc.fillColor("#7c8c81").font("Display-Semi").fontSize(12).text(etiqueta, BOX_X, y);
  dibujarContenido(doc.y + 8);

  dibujarPieContacto(doc, membrete, BOX_Y + BOX_ALTURA + 16);
}

function dibujarTitulo(doc: PDFKit.PDFDocument, index: number, titulo: string, y: number) {
  doc
    .font("Body-Bold")
    .fillColor("#15304a")
    .fontSize(9.5)
    .text(`${index + 1}. `, BOX_X, y, { continued: true, width: BOX_ANCHO })
    .text(titulo);
}

function dibujarDetalle(doc: PDFKit.PDFDocument, partes: (string | null | undefined)[]) {
  const detalle = partes.filter(Boolean).join(" · ");
  if (detalle) {
    doc.font("Body").fillColor("#4c6478").fontSize(8.5).text(detalle, BOX_X + 12, doc.y, {
      width: BOX_ANCHO - 12,
    });
  }
}

// Mitad izquierda: diagnóstico y lo que se indica (medicamento y
// presentación, tipo de terapia y número de sesiones, o el estudio).
function dibujarRecipe(doc: PDFKit.PDFDocument, receta: RecetaConDetalle) {
  return (y: number) => {
    y = dibujarDiagnostico(doc, receta, y);

    receta.items.forEach((item, index) => {
      if (receta.tipo === "MEDICAMENTO") {
        dibujarTitulo(doc, index, item.medicamento ?? "—", y);
        dibujarDetalle(doc, [item.presentacion]);
      } else {
        dibujarTitulo(doc, index, item.tipoTerapia ?? "—", y);
        dibujarDetalle(doc, [item.sesiones ? `${item.sesiones} sesiones` : null]);
      }
      y = doc.y + 8;
    });

    if (receta.fechaVencimiento) {
      doc
        .font("Body")
        .fillColor("#4c6478")
        .fontSize(8)
        .text(`Válida hasta: ${receta.fechaVencimiento.toLocaleDateString("es-VE")}`, BOX_X, y, {
          width: BOX_ANCHO,
        });
    }
  };
}

// Tarjeta única de la orden de exámenes: diagnóstico, cada estudio con su
// preparación debajo y las indicaciones generales.
function dibujarOrdenEstudios(doc: PDFKit.PDFDocument, receta: RecetaConDetalle) {
  return (y: number) => {
    y = dibujarDiagnostico(doc, receta, y);
    receta.items.forEach((item, index) => {
      dibujarTitulo(doc, index, item.estudio ?? "—", y);
      dibujarDetalle(doc, [item.observaciones]);
      y = doc.y + 8;
    });
    dibujarIndicacionesGenerales(doc, receta, y);
  };
}

// Mitad derecha: cómo usar cada ítem (dosis, frecuencia, duración u
// observaciones de la terapia o preparación del estudio) y las indicaciones
// generales.
function dibujarIndicaciones(doc: PDFKit.PDFDocument, receta: RecetaConDetalle) {
  return (y: number) => {
    receta.items.forEach((item, index) => {
      if (receta.tipo === "MEDICAMENTO") {
        dibujarTitulo(doc, index, item.medicamento ?? "—", y);
        dibujarDetalle(doc, [item.dosis, item.frecuencia, item.duracion]);
      } else {
        dibujarTitulo(doc, index, item.tipoTerapia ?? "—", y);
        dibujarDetalle(doc, [item.observaciones]);
      }
      y = doc.y + 8;
    });

    dibujarIndicacionesGenerales(doc, receta, y);
  };
}

function dibujarDiagnostico(doc: PDFKit.PDFDocument, receta: RecetaConDetalle, y: number) {
  if (!receta.diagnostico) return y;
  doc.font("Body-Bold").fillColor("#15304a").fontSize(8).text("Diagnóstico", BOX_X, y);
  doc.font("Body").fillColor("#4c6478").fontSize(9).text(receta.diagnostico, BOX_X, doc.y, {
    width: BOX_ANCHO,
  });
  return doc.y + 8;
}

function dibujarIndicacionesGenerales(doc: PDFKit.PDFDocument, receta: RecetaConDetalle, y: number) {
  if (!receta.indicacionesGenerales) return;
  doc.font("Body-Bold").fillColor("#15304a").fontSize(8).text("Indicaciones generales", BOX_X, y, {
    width: BOX_ANCHO,
  });
  doc.font("Body").fillColor("#4c6478").fontSize(9).text(receta.indicacionesGenerales, BOX_X, doc.y, {
    width: BOX_ANCHO,
  });
}
