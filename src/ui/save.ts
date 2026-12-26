/** Guarda un archivo de texto. En la vista publicada en claude.ai hay que pedirlo al visor; en el resto, descarga normal. */
interface Downloads { save: (f: { filename: string; data: string }) => Promise<unknown> }
interface Host { claude?: { use?: (name: string) => Promise<unknown> } }

const host = (window as Host).claude;
const viewer = host?.use ? (host.use('downloads') as Promise<Downloads | null>).catch(() => null) : null;
/** Falso si esta vista no permite descargar: entonces la interfaz solo ofrece copiar. */
export const canSave: Promise<boolean> = viewer ? viewer.then((d) => !!d) : Promise.resolve(true);

export async function saveText(filename: string, data: string) {
  if (viewer) { await (await viewer)?.save({ filename, data }); return; }
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([data], { type: 'text/csv;charset=utf-8' }));
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
