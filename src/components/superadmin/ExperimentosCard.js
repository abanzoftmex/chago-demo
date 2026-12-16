/**
 * Superadmin · Funciones en prueba de un negocio.
 *
 * Como el «Diseño nuevo» de la Torre de Control de pos-deluxe: un switch por
 * función. Encender pide confirmación (todo el personal del negocio lo verá);
 * apagar no, porque devuelve a lo de siempre. El cambio llega a cada persona
 * la próxima vez que cargue la aplicación.
 */

import { useState } from "react";
import { FlaskConical } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { EXPERIMENTOS } from "../../lib/diseno";

function Interruptor({ encendido, disabled, onClick, etiqueta }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={encendido}
      aria-label={etiqueta}
      disabled={disabled}
      onClick={onClick}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
        encendido ? "bg-primary" : "bg-muted-foreground/30"
      }`}
    >
      <span
        className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${
          encendido ? "translate-x-5" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

export function ExperimentosCard({ tenantId, nombreNegocio, experimentos, onCambio, onResult, onSessionExpired, style }) {
  const [trabajando, setTrabajando] = useState(null);
  const [aEncender, setAEncender] = useState(null);

  const guardar = async (clave, activo) => {
    setTrabajando(clave);
    try {
      const respuesta = await fetch("/api/admin/tenant-experiment", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenantId, experimento: clave, activo }),
      });
      const data = await respuesta.json().catch(() => ({}));
      if (respuesta.status === 401) onSessionExpired?.();
      if (!respuesta.ok) {
        onResult?.({ tone: "error", title: data?.message || "No se pudo guardar el cambio." });
        return;
      }
      onCambio?.(data.experimentos);
      onResult?.({
        tone: "success",
        title: `${EXPERIMENTOS[clave].nombre} ${activo ? "encendido" : "apagado"}.`,
        lines: ["Cada persona lo verá la próxima vez que cargue la aplicación."],
      });
    } catch (error) {
      onResult?.({ tone: "error", title: `Error guardando el cambio: ${error.message}` });
    } finally {
      setTrabajando(null);
      setAEncender(null);
    }
  };

  return (
    <Card className="sa-rise" style={style}>
      <CardHeader className="pb-4">
        <CardTitle>Funciones en prueba</CardTitle>
        <CardDescription>Se activan por negocio. Apagadas, el negocio ve todo como siempre.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 pt-0">
        {Object.entries(EXPERIMENTOS).map(([clave, meta]) => {
          const encendido = experimentos?.[clave] === true;
          return (
            <div key={clave} className="flex items-start justify-between gap-4 rounded-2xl border border-border/70 px-4 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-foreground">{meta.nombre}</p>
                  {encendido && <Badge variant="success">Activo</Badge>}
                </div>
                <p className="mt-1 text-[13px] leading-5 text-muted-foreground">{meta.descripcion}</p>
              </div>
              <Interruptor
                etiqueta={meta.nombre}
                encendido={encendido}
                disabled={trabajando !== null || !experimentos}
                onClick={() => (encendido ? guardar(clave, false) : setAEncender(clave))}
              />
            </div>
          );
        })}
      </CardContent>

      <Dialog open={aEncender !== null} onOpenChange={(open) => !open && !trabajando && setAEncender(null)}>
        <DialogContent>
          <DialogHeader>
            <div className="mb-1 flex size-11 items-center justify-center rounded-2xl bg-accent text-foreground">
              <FlaskConical className="size-5" strokeWidth={1.8} />
            </div>
            <DialogTitle>Encender «{aEncender && EXPERIMENTOS[aEncender].nombre}»</DialogTitle>
            <DialogDescription>
              Todo el personal de {nombreNegocio || "este negocio"} lo verá la próxima vez que cargue la
              aplicación. Puedes apagarlo cuando quieras y vuelven a ver lo de siempre.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAEncender(null)} disabled={trabajando !== null}>
              Cancelar
            </Button>
            <Button type="button" onClick={() => guardar(aEncender, true)} disabled={trabajando !== null}>
              Encender
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
