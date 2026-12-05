import { useRef, useState } from 'react';

export function PatternUpload({
  file,
  onChange,
}: {
  file: File | null;
  onChange: (file: File | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');

  function select(files: FileList | null) {
    if (!files?.length) return;
    const candidate = files[0];
    if (
      files.length !== 1 ||
      !candidate ||
      !['image/png', 'image/jpeg', 'image/webp'].includes(candidate.type) ||
      candidate.size === 0 ||
      candidate.size > 70000
    ) {
      setError('Elegí una sola imagen PNG, JPG o WebP de hasta 70 KB.');
      return;
    }
    setError('');
    onChange(candidate);
  }

  return (
    <div>
      <input
        ref={input}
        hidden
        type="file"
        accept="image/png,image/jpeg,image/webp"
        aria-label="Miniatura del estampado"
        onChange={(event) => {
          select(event.currentTarget.files);
          event.currentTarget.value = '';
        }}
      />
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
          select(event.dataTransfer.files);
        }}
      >
        <strong>
          {file ? 'Cambiar imagen' : 'Arrastrá la imagen o elegí un archivo'}
        </strong>
        <span>PNG, JPG o WebP · hasta 70 KB</span>
      </button>
      {file && <p role="status">Imagen seleccionada: {file.name}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
