'use client';

export function BotonImprimir() {
  return (
    <div className="no-imprimir fixed right-4 top-4 flex gap-2">
      <button className="btn-primario" onClick={() => window.print()}>
        Imprimir / Guardar PDF
      </button>
    </div>
  );
}
