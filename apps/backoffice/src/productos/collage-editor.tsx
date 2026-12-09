import { useEffect, useRef, useState, type PointerEvent } from 'react';
import './collage-editor.css';

export type CollageLabel = {
  text: string;
  x: number;
  y: number;
  textSize?: number;
  lines?: 1 | 2;
};
type Panel = {
  src: string;
  label: CollageLabel;
  x: number;
  y: number;
  zoom?: number;
  fit?: boolean;
};
export type Collage = { layout: string; title: CollageLabel; panels: Panel[] };
type PhotoSource = { src: string; color: string };
type Box = { x: number; y: number; w: number; h: number };
type Template = { id: string; name: string; boxes: Box[]; landscape?: boolean };

function rows(...counts: number[]): Box[] {
  return counts.flatMap((count, row) =>
    Array.from({ length: count }, (_, column) => ({
      x: column / count,
      y: row / counts.length,
      w: 1 / count,
      h: 1 / counts.length,
    })),
  );
}

export const templates: Template[] = [
  { id: '2', name: '2 lado a lado', boxes: rows(2) },
  { id: '2-1', name: '2 arriba + 1 abajo', boxes: rows(2, 1) },
  {
    id: 'stack-right',
    name: '2 a la izquierda + 1 grande',
    landscape: true,
    boxes: [
      { x: 0, y: 0, w: 0.43, h: 0.5 },
      { x: 0, y: 0.5, w: 0.43, h: 0.5 },
      { x: 0.43, y: 0, w: 0.57, h: 1 },
    ],
  },
  { id: '2-2', name: '2 + 2', boxes: rows(2, 2) },
  { id: '2-3', name: '2 arriba + 3 abajo', boxes: rows(2, 3) },
  { id: '3-2', name: '3 arriba + 2 abajo', boxes: rows(3, 2) },
  {
    id: 'featured-five',
    name: 'Una destacada',
    boxes: [
      { x: 0, y: 0, w: 1 / 3, h: 1 / 3 },
      { x: 1 / 3, y: 0, w: 1 / 3, h: 1 / 3 },
      { x: 0, y: 1 / 3, w: 2 / 3, h: 2 / 3 },
      { x: 2 / 3, y: 0, w: 1 / 3, h: 1 / 2 },
      { x: 2 / 3, y: 1 / 2, w: 1 / 3, h: 1 / 2 },
    ],
  },
  { id: '3-3', name: '3 + 3', boxes: rows(3, 3) },
  { id: '3-4', name: '3 arriba + 4 abajo', boxes: rows(3, 4) },
  { id: '4-3', name: '4 arriba + 3 abajo', boxes: rows(4, 3) },
  { id: '4-4', name: '4 + 4', boxes: rows(4, 4) },
  { id: '3-3-2', name: '3 + 3 + 2', boxes: rows(3, 3, 2) },
];

const defaultCaption = { text: '', x: 0.5, y: 0.88 };
const defaultTitle = { text: '', x: 0.5, y: 0.5 };
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const panelFrom = (src: string, color = ''): Panel => ({
  src,
  label: { ...defaultCaption, text: color },
  fit: true,
  x: 0.5,
  y: 0.5,
});

function imageFrame(
  panel: Panel,
  imageWidth: number,
  imageHeight: number,
  width: number,
  height: number,
  gap: number,
) {
  const measure = panel.fit ? Math.min : Math.max;
  const scale =
    measure((width - gap) / imageWidth, (height - gap) / imageHeight) *
    (panel.zoom ?? 1);
  const w = imageWidth * scale;
  const h = imageHeight * scale;
  return {
    x: gap / 2 + (width - gap - w) * panel.x,
    y: gap / 2 + (height - gap - h) * panel.y,
    w,
    h,
  };
}

function PanelImage({
  panel,
  width,
  height,
}: {
  panel: Panel;
  width: number;
  height: number;
}) {
  const [natural, setNatural] = useState<{ width: number; height: number }>();
  const frame =
    natural &&
    imageFrame(panel, natural.width, natural.height, width, height, 6);
  return (
    <>
      <img
        src={panel.src}
        alt=""
        hidden
        onLoad={(event) => {
          const image = event.currentTarget;
          setNatural({
            width: image.naturalWidth,
            height: image.naturalHeight,
          });
        }}
      />
      {frame && (
        <svg
          className="collage-panel-image"
          aria-hidden="true"
          viewBox={'0 0 ' + width + ' ' + height}
          preserveAspectRatio="none"
        >
          <svg
            x={3}
            y={3}
            width={width - 6}
            height={height - 6}
            overflow="hidden"
          >
            <image
              href={panel.src}
              x={frame.x - 3}
              y={frame.y - 3}
              width={frame.w}
              height={frame.h}
              preserveAspectRatio="none"
            />
          </svg>
        </svg>
      )}
    </>
  );
}

function captionLayout(
  ctx: CanvasRenderingContext2D,
  label: CollageLabel,
  baseSize: number,
  maxWidth: number,
) {
  const text = label.text.trim();
  let rows = [text];
  if (label.lines === 2 && text.length > 1) {
    const spaces = Array.from(text.matchAll(/\s+/g));
    const middle = text.length / 2;
    const split =
      spaces.reduce<number | undefined>(
        (best, match) =>
          best === undefined ||
          Math.abs(match.index - middle) < Math.abs(best - middle)
            ? match.index
            : best,
        undefined,
      ) ?? Math.ceil(middle);
    rows = [text.slice(0, split).trimEnd(), text.slice(split).trimStart()];
  }
  const desired = (baseSize * (label.textSize ?? 100)) / 100;
  ctx.font = '700 ' + desired + 'px system-ui';
  const measured = Math.max(...rows.map((row) => ctx.measureText(row).width));
  const size = desired * Math.min(1, maxWidth / (measured + desired * 0.7));
  return {
    rows,
    size,
    width: (measured / desired + 0.7) * size,
    height: (rows.length * 1.2 + 0.3) * size,
  };
}

const captionMeasure = document.createElement('canvas').getContext('2d')!;

function Label({
  label,
  region,
  change,
  heading = false,
}: {
  label: CollageLabel;
  region: Box;
  change: (value: CollageLabel) => void;
  heading?: boolean;
}) {
  const drag = useRef<
    { x: number; y: number; region: DOMRect; id: number } | undefined
  >(undefined);
  function start(event: PointerEvent<HTMLSpanElement>) {
    if (event.button !== 0 || !event.isPrimary) return;
    const rect = event.currentTarget
      .closest('.collage-stage')
      ?.getBoundingClientRect();
    if (!rect) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      region: rect,
      id: event.pointerId,
    };
  }
  const layout = captionLayout(
    captionMeasure,
    label,
    heading ? 46 : 38,
    region.w * 1000 - 12,
  );
  return (
    <span
      className="collage-caption"
      style={{
        left: 100 * (region.x + region.w * label.x) + '%',
        top: 100 * (region.y + region.h * label.y) + '%',
        width: layout.width / 10 + '%',
        fontSize: layout.size / 10 + 'cqw',
        transform:
          'translate(' + -label.x * 100 + '%, ' + -label.y * 100 + '%)',
      }}
      onPointerDown={start}
      onPointerMove={(event) => {
        const previous = drag.current;
        if (!previous || previous.id !== event.pointerId) return;
        change({
          ...label,
          x: clamp(
            label.x +
              (event.clientX - previous.x) / (previous.region.width * region.w),
          ),
          y: clamp(
            label.y +
              (event.clientY - previous.y) /
                (previous.region.height * region.h),
          ),
        });
        drag.current = { ...previous, x: event.clientX, y: event.clientY };
      }}
      onLostPointerCapture={() => {
        drag.current = undefined;
      }}
    >
      {layout.rows.map((row, index) => (
        <span key={index}>{row}</span>
      ))}
    </span>
  );
}

function TextSize({
  label,
  value,
  change,
}: {
  label: string;
  value?: number;
  change: (size: number) => void;
}) {
  const size = value ?? 100;
  return (
    <div className="collage-text-size">
      <label>
        {label}
        <input
          type="range"
          min={60}
          max={160}
          step={5}
          value={size}
          aria-valuetext={size + '%'}
          onChange={(event) => change(event.target.valueAsNumber)}
        />
      </label>
      <output>{size}%</output>
      <button
        type="button"
        disabled={size === 100}
        aria-label={'Restablecer ' + label.toLowerCase()}
        onClick={() => change(100)}
      >
        Restablecer
      </button>
    </div>
  );
}

export function CollageEditor({
  initial,
  sources,
  prepare,
  close,
  save,
}: {
  initial?: Collage;
  sources: PhotoSource[];
  prepare: (file: File) => Promise<string>;
  close: () => void;
  save: (src: string, collage: Collage) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const files = useRef<HTMLInputElement>(null);
  const [panels, setPanels] = useState<Panel[]>(initial?.panels ?? []);
  const [layout, setLayout] = useState(initial?.layout ?? '');
  const [title, setTitle] = useState<CollageLabel>(
    initial?.title ?? defaultTitle,
  );
  const [selected, setSelected] = useState(0);
  const [dragged, setDragged] = useState<number>();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [over, setOver] = useState(false);
  const options = templates.filter(
    (item) => item.boxes.length === panels.length,
  );
  const template = options.find((item) => item.id === layout) ?? options[0];
  const current = panels[selected];
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  function update(index: number, values: Partial<Panel>) {
    setPanels((items) =>
      items.map((item, key) => (key === index ? { ...item, ...values } : item)),
    );
  }

  async function add(make: (() => Promise<Panel>)[]) {
    if (!make.length || working) return;
    setError('');
    if (panels.length + make.length > 8) {
      setError('El collage admite hasta ocho fotos.');
      return;
    }
    setWorking(true);
    try {
      const next: Panel[] = [];
      for (const factory of make) next.push(await factory());
      setPanels((items) => [...items, ...next]);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'No se pudieron cargar las fotos.',
      );
    } finally {
      setWorking(false);
    }
  }

  function upload(list: FileList | null) {
    void add(
      Array.from(list ?? []).map(
        (file) => async () => panelFrom(await prepare(file)),
      ),
    );
  }

  async function confirm() {
    if (!template || working) return;
    setWorking(true);
    setError('');
    try {
      const collage = { layout: template.id, title, panels };
      save(await renderCollage(template, collage), collage);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : 'No se pudo crear el collage.',
      );
    } finally {
      setWorking(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="collage-dialog"
      aria-labelledby="collage-title"
      onClose={close}
    >
      <div className="collage-header">
        <h2 id="collage-title">
          {initial ? 'Editar collage' : 'Crear collage'}
        </h2>
        <button type="button" onClick={() => dialog.current?.close()}>
          Cerrar
        </button>
      </div>
      <div className="collage-editor">
        <div className="collage-controls">
          <section
            className="backoffice-block collage-control-block"
            aria-labelledby="collage-photos-heading"
          >
            <h3 id="collage-photos-heading">Fotos y distribución</h3>
            <input
              ref={files}
              type="file"
              hidden
              multiple
              accept="image/jpeg,image/png,image/webp"
              aria-label="Fotos del collage"
              onChange={(event) => {
                upload(event.currentTarget.files);
                event.currentTarget.value = '';
              }}
            />
            <button
              type="button"
              className="pattern-dropzone"
              disabled={working || panels.length >= 8}
              data-dragging={over}
              onClick={() => files.current?.click()}
              onDragOver={(event) => {
                if (event.dataTransfer.types.includes('Files')) {
                  event.preventDefault();
                  setOver(true);
                }
              }}
              onDragLeave={() => setOver(false)}
              onDrop={(event) => {
                event.preventDefault();
                setOver(false);
                upload(event.dataTransfer.files);
              }}
            >
              <strong>Arrastrá fotos o elegí archivos</strong>
              <span>{panels.length} de 8 fotos · mínimo 2</span>
            </button>
            {sources.length > 0 && (
              <details className="collage-sources">
                <summary>Usar fotos de la galería</summary>
                <div>
                  {sources.map((item, index) => (
                    <button
                      key={index}
                      type="button"
                      disabled={working || panels.length >= 8}
                      aria-label={
                        'Agregar foto de galería ' +
                        (index + 1) +
                        (item.color ? ' · ' + item.color : '')
                      }
                      onClick={() =>
                        void add([
                          async () => {
                            const response = await fetch(item.src);
                            const blob = await response.blob();
                            return panelFrom(
                              await prepare(
                                new File([blob], 'foto de galería', {
                                  type: blob.type,
                                }),
                              ),
                              item.color,
                            );
                          },
                        ])
                      }
                    >
                      <img src={item.src} alt="" />
                      {item.color || 'Foto ' + (index + 1)}
                    </button>
                  ))}
                </div>
              </details>
            )}
            {options.length > 0 && (
              <fieldset className="collage-layouts">
                <legend>
                  <span className="collage-layout-heading">
                    Distribución
                    <span className="collage-layout-help">
                      <button
                        type="button"
                        className="collage-info"
                        aria-label="Distribuciones según la cantidad de fotos"
                        aria-describedby="collage-layout-guide"
                      >
                        ⓘ
                      </button>
                      <span
                        id="collage-layout-guide"
                        role="tooltip"
                        className="collage-layout-guide"
                      >
                        {Array.from({ length: 7 }, (_, index) => index + 2).map(
                          (count) => (
                            <span
                              key={count}
                              data-current={count === panels.length}
                            >
                              <strong>{count} fotos</strong>
                              {' · '}
                              {templates
                                .filter((item) => item.boxes.length === count)
                                .map((item) => item.name)
                                .join(' / ')}
                            </span>
                          ),
                        )}
                      </span>
                    </span>
                  </span>
                </legend>
                {options.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    aria-pressed={template?.id === item.id}
                    onClick={() => {
                      if (item.id === template?.id) return;
                      setLayout(item.id);
                      if (item.id === 'featured-five') {
                        setPanels((items) =>
                          items.map((panel) => ({
                            ...panel,
                            fit: true,
                            zoom: 1,
                            x: 0.5,
                            y: 0.5,
                          })),
                        );
                      }
                    }}
                  >
                    <span className="collage-layout-symbol" aria-hidden="true">
                      {item.boxes.map((box, index) => (
                        <i key={index} style={boxStyle(box)} />
                      ))}
                    </span>
                    {item.name}
                  </button>
                ))}
              </fieldset>
            )}
          </section>
          <section
            className="backoffice-block collage-control-block"
            aria-labelledby="collage-title-heading"
          >
            <h3 id="collage-title-heading">Rótulo general</h3>
            <label className="collage-control-field">
              Texto del rótulo
              <input
                maxLength={42}
                value={title.text}
                onChange={(event) =>
                  setTitle({ ...title, text: event.target.value })
                }
              />
            </label>
            {title.text && (
              <TextSize
                label="Tamaño del rótulo"
                value={title.textSize}
                change={(textSize) => setTitle({ ...title, textSize })}
              />
            )}
            {title.text && (
              <div className="shipping-row-actions collage-presets">
                <button
                  type="button"
                  onClick={() => setTitle({ ...title, x: 0.5, y: 0.5 })}
                >
                  Centro
                </button>
                <button
                  type="button"
                  onClick={() => setTitle({ ...title, x: 0.5, y: 0.94 })}
                >
                  Al pie
                </button>
              </div>
            )}
          </section>
          {current && (
            <section
              className="backoffice-block collage-control-block collage-panel-settings"
              aria-labelledby="collage-selected-heading"
            >
              <h3 id="collage-selected-heading">Foto seleccionada</h3>
              <label className="collage-control-field">
                Foto
                <select
                  value={selected}
                  onChange={(event) => setSelected(Number(event.target.value))}
                >
                  {panels.map((_, index) => (
                    <option key={index} value={index}>
                      Foto {index + 1} de {panels.length}
                    </option>
                  ))}
                </select>
              </label>
              <label className="collage-control-field">
                Etiqueta{' '}
                <input
                  maxLength={28}
                  value={current.label.text}
                  onChange={(event) =>
                    update(selected, {
                      label: { ...current.label, text: event.target.value },
                    })
                  }
                />
              </label>
              {current.label.text && (
                <label className="collage-control-field">
                  Líneas de la etiqueta
                  <select
                    value={current.label.lines ?? 1}
                    onChange={(event) =>
                      update(selected, {
                        label: {
                          ...current.label,
                          lines: event.target.value === '2' ? 2 : 1,
                        },
                      })
                    }
                  >
                    <option value={1}>1 línea</option>
                    <option value={2}>2 líneas</option>
                  </select>
                </label>
              )}
              {current.label.text && (
                <TextSize
                  label="Tamaño de la etiqueta"
                  value={current.label.textSize}
                  change={(textSize) =>
                    update(selected, { label: { ...current.label, textSize } })
                  }
                />
              )}
              {current.label.text && (
                <div className="shipping-row-actions collage-presets">
                  <button
                    type="button"
                    onClick={() =>
                      update(selected, {
                        label: { ...current.label, x: 0.5, y: 0.88 },
                      })
                    }
                  >
                    Al pie
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      update(selected, {
                        label: { ...current.label, x: 0.5, y: 0.5 },
                      })
                    }
                  >
                    Centro
                  </button>
                </div>
              )}
              <label className="collage-control-field">
                Zoom · {Math.round((current.zoom ?? 1) * 100)}%
                <input
                  type="range"
                  min={0.25}
                  max={2}
                  step={0.01}
                  value={current.zoom ?? 1}
                  onChange={(event) =>
                    update(selected, { zoom: event.target.valueAsNumber })
                  }
                />
              </label>
              <div className="shipping-row-actions collage-presets">
                <button
                  type="button"
                  aria-pressed={!!current.fit}
                  onClick={() =>
                    update(selected, {
                      fit: !current.fit,
                      zoom: 1,
                      x: 0.5,
                      y: 0.5,
                    })
                  }
                >
                  {current.fit ? 'Llenar panel' : 'Ver foto completa'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    update(selected, { fit: true, zoom: 1, x: 0.5, y: 0.5 })
                  }
                >
                  Restablecer encuadre
                </button>
              </div>
              <p className="product-gallery-hint">
                Bajá el zoom para ver más de la foto. Los controles de posición
                la mueven dentro del panel.
              </p>
              <label className="collage-control-field">
                Posición de izquierda a derecha · {Math.round(current.x * 100)}%
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={current.x}
                  aria-valuetext={Math.round(current.x * 100) + '%'}
                  onChange={(event) =>
                    update(selected, { x: event.target.valueAsNumber })
                  }
                />
              </label>
              <label className="collage-control-field">
                Posición de arriba hacia abajo · {Math.round(current.y * 100)}%
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={current.y}
                  aria-valuetext={Math.round(current.y * 100) + '%'}
                  onChange={(event) =>
                    update(selected, { y: event.target.valueAsNumber })
                  }
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setPanels((items) =>
                    items.filter((_, index) => index !== selected),
                  );
                  setSelected(Math.max(0, selected - 1));
                }}
              >
                Quitar foto
              </button>
            </section>
          )}
        </div>
        <div className="collage-preview">
          <h3>Vista previa</h3>
          {template && (
            <div className="shipping-row-actions collage-presets">
              <button
                type="button"
                onClick={() =>
                  setPanels((items) =>
                    items.map((panel) => ({
                      ...panel,
                      fit: true,
                      zoom: 1,
                      x: 0.5,
                      y: 0.5,
                    })),
                  )
                }
              >
                Mostrar todas completas
              </button>
            </div>
          )}
          {template ? (
            <>
              <p>
                Arrastrá las fotos para intercambiarlas y las etiquetas para
                moverlas.
              </p>
              <div
                className="collage-stage"
                data-landscape={!!template.landscape}
              >
                {panels.map((panel, index) => (
                  <button
                    className="collage-cell"
                    type="button"
                    key={index}
                    draggable
                    style={boxStyle(template.boxes[index]!)}
                    aria-label={'Seleccionar foto ' + (index + 1)}
                    aria-pressed={index === selected}
                    onClick={() => setSelected(index)}
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = 'move';
                      event.dataTransfer.setData('text/plain', String(index));
                      setDragged(index);
                    }}
                    onDragEnd={() => setDragged(undefined)}
                    onDragOver={(event) => {
                      if (dragged !== undefined) event.preventDefault();
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      if (dragged === undefined || dragged === index) return;
                      setPanels((items) =>
                        items.map((item, key) =>
                          key === index
                            ? items[dragged]!
                            : key === dragged
                              ? items[index]!
                              : item,
                        ),
                      );
                      setSelected(index);
                      setDragged(undefined);
                    }}
                  >
                    <PanelImage
                      key={panel.src}
                      panel={panel}
                      width={template.boxes[index]!.w * 1000}
                      height={
                        template.boxes[index]!.h *
                        (template.landscape ? (1000 * 2) / 3 : 1250)
                      }
                    />
                  </button>
                ))}
                {panels.map(
                  (panel, index) =>
                    panel.label.text && (
                      <Label
                        key={index}
                        region={template.boxes[index]!}
                        label={panel.label}
                        change={(label) => update(index, { label })}
                      />
                    ),
                )}

                {title.text && (
                  <Label
                    region={{ x: 0, y: 0, w: 1, h: 1 }}
                    heading
                    label={title}
                    change={setTitle}
                  />
                )}
              </div>
            </>
          ) : panels.length ? (
            <button
              type="button"
              className="collage-first"
              onClick={() => setSelected(0)}
            >
              <img src={panels[0]?.src} alt="Primera foto" />
            </button>
          ) : (
            <p>Agregá al menos dos fotos para elegir una distribución.</p>
          )}
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="shipping-form-actions">
        <button type="button" onClick={() => dialog.current?.close()}>
          Cancelar
        </button>
        <button
          type="button"
          className="shipping-primary"
          disabled={!template || working}
          onClick={() => void confirm()}
        >
          {working
            ? 'Preparando…'
            : initial
              ? 'Guardar collage'
              : 'Agregar collage'}
        </button>
      </div>
    </dialog>
  );
}

function boxStyle(box: Box) {
  return {
    left: box.x * 100 + '%',
    top: box.y * 100 + '%',
    width: box.w * 100 + '%',
    height: box.h * 100 + '%',
  };
}

async function renderCollage(template: Template, collage: Collage) {
  const images = await Promise.all(
    collage.panels.map(async (panel) => {
      const image = new Image();
      image.src = panel.src;
      await image.decode();
      return image;
    }),
  );
  const canvas = document.createElement('canvas');
  for (const width of [1200, 960, 720, 540]) {
    const height = Math.round(width * (template.landscape ? 2 / 3 : 1.25));
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No se pudo preparar el collage.');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
    const gap = width * 0.006;
    function label(value: CollageLabel, box: Box, baseSize: number) {
      if (!ctx || !value.text.trim()) return;
      const {
        rows,
        size,
        width: w,
        height: h,
      } = captionLayout(ctx, value, baseSize, box.w - 2 * gap);
      ctx.font = '700 ' + size + 'px system-ui';
      const x = box.x + gap + (box.w - w - 2 * gap) * value.x;
      const y = box.y + gap + (box.h - h - 2 * gap) * value.y;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, size * 0.3);
      ctx.fill();
      ctx.fillStyle = '#211d1e';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      rows.forEach((row, index) =>
        ctx.fillText(row, x + w / 2, y + size * (0.75 + index * 1.2)),
      );
    }
    const boxes = template.boxes.map((box) => ({
      x: box.x * width,
      y: box.y * height,
      w: box.w * width,
      h: box.h * height,
    }));
    collage.panels.forEach((panel, index) => {
      const image = images[index]!,
        box = boxes[index]!;
      const w = box.w - gap,
        h = box.h - gap;
      const frame = imageFrame(
        panel,
        image.naturalWidth,
        image.naturalHeight,
        box.w,
        box.h,
        gap,
      );
      ctx.save();
      ctx.beginPath();
      ctx.rect(box.x + gap / 2, box.y + gap / 2, w, h);
      ctx.clip();
      ctx.drawImage(image, box.x + frame.x, box.y + frame.y, frame.w, frame.h);
      ctx.restore();
    });
    collage.panels.forEach((panel, index) =>
      label(panel.label, boxes[index]!, width * 0.038),
    );
    label(collage.title, { x: 0, y: 0, w: width, h: height }, width * 0.046);
    for (const quality of [0.86, 0.7, 0.5]) {
      const src = canvas.toDataURL('image/jpeg', quality);
      if (src.length <= 200000) return src;
    }
  }
  throw new Error('No se pudo ajustar el peso del collage.');
}
