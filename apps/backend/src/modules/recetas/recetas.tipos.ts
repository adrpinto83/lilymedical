export const TIPOS_RECETA = ["MEDICAMENTO", "ORDEN_TERAPIA", "ORDEN_ESTUDIOS"] as const;
export type TipoReceta = (typeof TIPOS_RECETA)[number];

// Cómo se nombra cada tipo en el PDF, el correo y la verificación pública.
export const NOMBRE_TIPO_RECETA: Record<TipoReceta, string> = {
  MEDICAMENTO: "Receta médica",
  ORDEN_TERAPIA: "Orden de terapia",
  ORDEN_ESTUDIOS: "Orden de exámenes",
};
