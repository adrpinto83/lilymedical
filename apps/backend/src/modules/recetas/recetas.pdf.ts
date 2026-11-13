import { Prisma } from "@prisma/client";
import {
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

// Cada tarjeta es media carta apaisada (8.5" x 5.5"); la hoja carta lleva dos.
const ANCHO_TARJETA = 612;
const ALTO_TARJETA = 396;
const BOX_Y = 108;
const BOX_ALTURA = 246;
const BOX_X = 34;
const BOX_ANCHO = ANCHO_TARJETA - 2 * BOX_X;

// Hoja carta con dos tarjetas: arriba el récipe (qué se indica) y abajo las
// indicaciones (cómo usarlo). Se imprimen juntas y se cortan por la mitad.
export async function generarRecetaPdf(
  doc: PDFKit.PDFDocument,
  receta: RecetaConDetalle,
  membrete: Membrete
) {
  await dibujarTarjeta(doc, receta, membrete, receta.tipo === "MEDICAMENTO" ? "Recipe" : "Orden de terapia", dibujarRecipe(doc, receta));

  doc.save();
  doc.translate(0, ALTO_TARJETA);
  await dibujarTarjeta(doc, receta, membrete, "Indicaciones", dibujarIndicaciones(doc, receta));
  doc.restore();

  // Guía de corte entre las dos mitades
  doc
    .strokeColor("#dbe7ee")
    .lineWidth(0.5)
    .dash(4, { space: 4 })
    .moveTo(12, ALTO_TARJETA)
    .lineTo(ANCHO_TARJETA - 12, ALTO_TARJETA)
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
  await dibujarEncabezadoTarjeta(doc, membrete, receta.codigoVerificacion, ANCHO_TARJETA);
  dibujarLineaCredenciales(doc, membrete, 82, ANCHO_TARJETA);
  dibujarCajaContenido(doc, BOX_Y, BOX_ALTURA, ANCHO_TARJETA);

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

  dibujarPieContacto(doc, membrete, BOX_Y + BOX_ALTURA + 8);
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

// Mitad de arriba: diagnóstico y lo que se indica (medicamento y
// presentación, o tipo de terapia y número de sesiones).
function dibujarRecipe(doc: PDFKit.PDFDocument, receta: RecetaConDetalle) {
  return (y: number) => {
    if (receta.diagnostico) {
      doc.font("Body-Bold").fillColor("#15304a").fontSize(8).text("Diagnóstico", BOX_X, y);
      doc.font("Body").fillColor("#4c6478").fontSize(9).text(receta.diagnostico, BOX_X, doc.y, {
        width: BOX_ANCHO,
      });
      y = doc.y + 8;
    }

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

// Mitad de abajo: cómo usar cada ítem (dosis, frecuencia, duración u
// observaciones de la terapia) y las indicaciones generales.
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

    if (receta.indicacionesGenerales) {
      doc.font("Body-Bold").fillColor("#15304a").fontSize(8).text("Indicaciones generales", BOX_X, y, {
        width: BOX_ANCHO,
      });
      doc.font("Body").fillColor("#4c6478").fontSize(9).text(receta.indicacionesGenerales, BOX_X, doc.y, {
        width: BOX_ANCHO,
      });
    }
  };
}
