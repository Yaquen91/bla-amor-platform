import { useRef, useState } from 'react';
import { LoadingStatus } from '../compartido/backoffice-feedback';

type Cell = string | number | boolean | null;
type WorkbookRows = { products: Cell[][]; variants: Cell[][] };
type Preview = {
  products: { code: string; name: string; variants: number }[];
  variants: number;
  skipped: string[];
  issues: string[];
};
type Request = <T>(path: string, method: string, data: unknown) => Promise<T>;

const productHeaders = [
  'Código',
  'Nombre',
  'Categoría',
  'Precio',
  'POS',
  'Descripción',
];
const variantHeaders = [
  'Código',
  'Talle',
  'Color',
  'Estampado',
  'Stock',
  'SKU',
  'Precio',
];

async function readWorkbook(file: File): Promise<WorkbookRows> {
  if (!/\.xlsx$/i.test(file.name) || file.size > 5 * 1024 * 1024)
    throw new Error('Elegí un archivo .xlsx de hasta 5 MB.');
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());

  function read(name: string, headers: string[], limit: number) {
    const sheet = workbook.getWorksheet(name);
    if (!sheet) throw new Error('Falta la hoja ' + name + '.');
    if (sheet.rowCount > limit + 1)
      throw new Error(name + ' admite hasta ' + limit + ' filas de datos.');
    if (
      !headers.every(
        (header, index) =>
          sheet
            .getRow(1)
            .getCell(index + 1)
            .text.trim()
            .toLowerCase() === header.toLowerCase(),
      )
    )
      throw new Error(
        name + ' debe empezar con estas columnas: ' + headers.join(', ') + '.',
      );
    return Array.from(
      { length: Math.max(0, sheet.rowCount - 1) },
      (_, index) => {
        const row = sheet.getRow(index + 2);
        return headers.map((_, column): Cell => {
          const value = row.getCell(column + 1).value;
          if (
            value === null ||
            ['string', 'number', 'boolean'].includes(typeof value)
          )
            return value as Cell;
          throw new Error(
            name +
              ', fila ' +
              (index + 2) +
              '. Usá valores simples sin fórmulas ni fechas.',
          );
        });
      },
    );
  }
  return {
    products: read('Productos', productHeaders, 2000),
    variants: read('Variantes', variantHeaders, 12000),
  };
}

export function ProductImport({
  request,
  onImported,
}: {
  request: Request;
  onImported: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [rows, setRows] = useState<WorkbookRows>();
  const [preview, setPreview] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'No se pudo procesar el Excel.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        className="product-import-launch"
        type="button"
        onClick={() => dialog.current?.showModal()}
      >
        Importar Excel
      </button>
      <dialog
        ref={dialog}
        className="category-blocked-dialog product-import-dialog"
        aria-labelledby="product-import-title"
        onCancel={(event) => {
          if (busy) event.preventDefault();
        }}
        onClose={() => {
          setRows(undefined);
          setPreview(undefined);
          setError('');
          setFile(undefined);
          if (fileInput.current) fileInput.current.value = '';
        }}
      >
        <h2 id="product-import-title">Importar productos nuevos</h2>
        <p>
          Usá las hojas <strong>Productos</strong> y <strong>Variantes</strong>.
          Los códigos existentes se omiten.
        </p>
        <div className="product-import-file">
          <div className="product-import-file-info">
            <strong>{file?.name ?? 'Archivo Excel'}</strong>
            <small>
              {file ? 'Archivo seleccionado' : 'Formato .xlsx · Hasta 5 MB'}
            </small>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInput.current?.click()}
          >
            {file ? 'Cambiar archivo' : 'Elegir archivo'}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept=".xlsx"
            hidden
            aria-label="Archivo Excel"
            disabled={busy}
            onChange={(event) => {
              setFile(event.currentTarget.files?.[0]);
              setRows(undefined);
              setPreview(undefined);
              setError('');
            }}
          />
        </div>
        {busy && <LoadingStatus>Cargando importación…</LoadingStatus>}
        {error && <p role="alert">{error}</p>}
        {preview && (
          <section
            className="product-import-preview"
            aria-live="polite"
            aria-label="Vista previa"
          >
            <h3>Vista previa</h3>
            <dl className="product-import-totals">
              <div>
                <dt>Productos nuevos</dt>
                <dd>{preview.products.length}</dd>
              </div>
              <div>
                <dt>Variantes</dt>
                <dd>{preview.variants}</dd>
              </div>
              <div>
                <dt>Omitidos</dt>
                <dd>{preview.skipped.length}</dd>
              </div>
            </dl>

            {!!preview.issues.length && (
              <details open>
                <summary>Errores ({preview.issues.length})</summary>
                <ul>
                  {preview.issues.map((issue, index) => (
                    <li key={index}>{issue}</li>
                  ))}
                </ul>
              </details>
            )}
            {!!preview.skipped.length && (
              <details>
                <summary>Códigos existentes</summary>
                <ul>
                  {preview.skipped.map((code) => (
                    <li key={code}>{code}</li>
                  ))}
                </ul>
              </details>
            )}
            {!!preview.products.length && (
              <details open={!preview.issues.length}>
                <summary>Productos nuevos</summary>
                <ul>
                  {preview.products.map((product) => (
                    <li key={product.code}>
                      {product.code} · {product.name} · {product.variants}{' '}
                      variantes
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        )}
        <div className="product-import-footer">
          <button
            type="button"
            disabled={busy || !file}
            onClick={() =>
              void run(async () => {
                setRows(undefined);
                setPreview(undefined);

                if (!file) throw new Error('Seleccioná un archivo Excel.');
                const data = await readWorkbook(file);
                const result = await request<Preview>(
                  '/products/import/preview',
                  'POST',
                  data,
                );
                setRows(data);
                setPreview(result);
              })
            }
          >
            Revisar archivo
          </button>
          <button
            type="button"
            className="product-import-confirm"
            disabled={
              busy ||
              !rows ||
              !preview?.products.length ||
              Boolean(preview.issues.length)
            }
            onClick={() =>
              void run(async () => {
                if (!rows) return;
                const result = await request<Preview>(
                  '/products/import/commit',
                  'POST',
                  rows,
                );
                dialog.current?.close();
                onImported(
                  'Productos creados: ' +
                    result.products.length +
                    ' · Variantes: ' +
                    result.variants,
                );
              })
            }
          >
            Confirmar importación
          </button>
          <button
            type="button"
            disabled={busy}
            className="product-import-close"
            onClick={() => dialog.current?.close()}
          >
            Cerrar
          </button>
        </div>
      </dialog>
    </>
  );
}
