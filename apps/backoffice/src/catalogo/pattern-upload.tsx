import { useEffect, useRef, useState } from 'react';

const format = ['image/png', 'image/jpeg', 'image/webp'];
type Crop = { x: number; y: number; zoom: number };
const initial: Crop = { x: 0.5, y: 0.5, zoom: 1 };

function frame(image: HTMLImageElement, crop: Crop) {
  const side = Math.min(image.naturalWidth, image.naturalHeight) / crop.zoom;
  const left = Math.max(
    0,
    Math.min(image.naturalWidth - side, crop.x * image.naturalWidth - side / 2),
  );
  const top = Math.max(
    0,
    Math.min(
      image.naturalHeight - side,
      crop.y * image.naturalHeight - side / 2,
    ),
  );
  return { side, left, top };
}

function draw(canvas: HTMLCanvasElement, image: HTMLImageElement, crop: Crop) {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No se pudo preparar el recorte.');
  const { side, left, top } = frame(image, crop);
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(
    image,
    left,
    top,
    side,
    side,
    0,
    0,
    canvas.width,
    canvas.height,
  );
}

async function compact(image: HTMLImageElement, crop: Crop) {
  const canvas = document.createElement('canvas');
  for (const size of [384, 320, 256, 192]) {
    canvas.width = canvas.height = size;
    draw(canvas, image, crop);
    for (const quality of [0.88, 0.72, 0.56]) {
      let result = canvas.toDataURL('image/webp', quality);
      if (!result.startsWith('data:image/webp;'))
        result = canvas.toDataURL('image/jpeg', quality);
      const base64 = result.slice(result.indexOf(',') + 1);
      const bytes =
        (base64.length * 3) / 4 - (base64.match(/=+$/)?.[0].length ?? 0);
      if (bytes <= 70000) return { result, bytes };
    }
  }
  throw new Error('No se pudo ajustar la miniatura a 70 KB.');
}

export function PatternUpload({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const generation = useRef(0);
  const pointer = useRef<{ id: number; x: number; y: number } | null>(null);
  const [source, setSource] = useState<HTMLImageElement>();
  const [crop, setCrop] = useState(initial);
  const [bytes, setBytes] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (source && canvas.current) draw(canvas.current, source, crop);
  }, [source, crop]);

  async function select(files: FileList | null) {
    if (!files?.length) return;
    const file = files[0];
    if (
      files.length !== 1 ||
      !file ||
      !format.includes(file.type) ||
      !file.size ||
      file.size > 20_000_000
    ) {
      setError('Elegí una imagen PNG, JPG o WebP de hasta 20 MB.');
      return;
    }
    const attempt = ++generation.current;
    const url = URL.createObjectURL(file);
    const image = new Image();
    try {
      image.src = url;
      await image.decode();
      if (generation.current !== attempt) return;
      setSource(image);
      setCrop(initial);
      onChange(null);
      setError('');
    } catch {
      if (generation.current === attempt)
        setError('No se pudo leer la imagen.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function move(dx: number, dy: number) {
    if (!source) return;
    setCrop((current) => {
      const { side, left, top } = frame(source, current);
      const half = side / 2;
      return {
        ...current,
        x:
          Math.max(
            half,
            Math.min(source.naturalWidth - half, left + half - dx * side),
          ) / source.naturalWidth,
        y:
          Math.max(
            half,
            Math.min(source.naturalHeight - half, top + half - dy * side),
          ) / source.naturalHeight,
      };
    });
  }

  return (
    <div className="pattern-editor">
      <input
        ref={input}
        hidden
        type="file"
        accept={format.join(',')}
        aria-label="Imagen del estampado"
        onChange={(event) => {
          void select(event.currentTarget.files);
          event.currentTarget.value = '';
        }}
      />
      {!source ? (
        <button
          className="pattern-dropzone"
          type="button"
          data-dragging={dragging}
          onClick={() => input.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            void select(event.dataTransfer.files);
          }}
        >
          <strong>Arrastrá la imagen o elegí un archivo</strong>
          <span>PNG, JPG o WebP · hasta 20 MB</span>
        </button>
      ) : (
        <>
          <p>Arrastrá la imagen para centrar el estampado y ajustá el zoom.</p>
          <canvas
            ref={canvas}
            width={420}
            height={420}
            className="pattern-crop-frame"
            tabIndex={0}
            aria-label="Marco de recorte. Usá las flechas para mover la imagen."
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              pointer.current = {
                id: event.pointerId,
                x: event.clientX,
                y: event.clientY,
              };
            }}
            onPointerMove={(event) => {
              const previous = pointer.current;
              if (!previous || previous.id !== event.pointerId) return;
              const edge = event.currentTarget.getBoundingClientRect().width;
              move(
                (event.clientX - previous.x) / edge,
                (event.clientY - previous.y) / edge,
              );
              pointer.current = {
                id: event.pointerId,
                x: event.clientX,
                y: event.clientY,
              };
              onChange(null);
            }}
            onLostPointerCapture={() => {
              pointer.current = null;
            }}
            onKeyDown={(event) => {
              const delta = {
                ArrowLeft: [-1, 0],
                ArrowRight: [1, 0],
                ArrowUp: [0, -1],
                ArrowDown: [0, 1],
              }[event.key];
              if (!delta) return;
              event.preventDefault();
              move((delta[0] ?? 0) * 0.04, (delta[1] ?? 0) * 0.04);
              onChange(null);
            }}
          />
          <label>
            Zoom{' '}
            <input
              type="range"
              min={1}
              max={10}
              step={0.05}
              value={crop.zoom}
              onChange={(event) => {
                setCrop({ ...crop, zoom: event.target.valueAsNumber });
                onChange(null);
              }}
            />
          </label>
          <div className="shipping-form-actions">
            <button type="button" onClick={() => input.current?.click()}>
              Cambiar imagen
            </button>
            <button
              type="button"
              className="shipping-primary"
              onClick={() => {
                const attempt = ++generation.current;
                setError('');
                void compact(source, crop)
                  .then(({ result, bytes: size }) => {
                    if (generation.current !== attempt) return;
                    setBytes(size);
                    onChange(result);
                  })
                  .catch((failure: unknown) => {
                    setError(
                      failure instanceof Error
                        ? failure.message
                        : 'No se pudo guardar el recorte.',
                    );
                  });
              }}
            >
              Aplicar recorte
            </button>
          </div>
        </>
      )}
      {value && (
        <div className="pattern-result">
          <img src={value} width={80} height={80} alt="Miniatura recortada" />
          <span role="status">
            Miniatura lista ·{' '}
            {(bytes / 1000).toLocaleString('es-AR', {
              maximumFractionDigits: 1,
            })}{' '}
            KB
          </span>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
