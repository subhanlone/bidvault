import { useEffect, useId, useRef, useState } from 'react';
import { ImagePlus, Loader2 } from 'lucide-react';

/**
 * One side of the CNIC, as a photo the seller chooses: on a phone the browser offers the camera or
 * the gallery, on a computer a file (the user's decision of 2026-12-13, replacing live capture).
 *
 * The chosen file is never sent as it is: it is drawn again, at most 2000 px on its longest side, and
 * saved as a JPEG. That keeps the upload small, and leaves behind what the file carried besides the
 * picture (the location and the device in a phone photo's metadata). The admin review is the check
 * on what the picture shows.
 */

type Side = 'front' | 'back';

const SIDE_LABEL: Record<Side, string> = { front: 'Front of your CNIC', back: 'Back of your CNIC' };
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_SIDE = 2000;
const JPEG_QUALITY = 0.9;

const WRONG_TYPE = 'Choose a JPG, PNG or WebP photo.';
const TOO_LARGE = 'The photo must be 10 MB or smaller.';
const UNREADABLE = 'This photo could not be opened. Choose another one.';

/** The picture alone, as a JPEG no larger than MAX_SIDE; the browser turns it the right way up first. */
async function toJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('No 2D canvas.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The photo could not be saved.'))), 'image/jpeg', JPEG_QUALITY);
    });
  } finally {
    bitmap.close();
  }
}

interface CnicPhotoPickerProps {
  side: Side;
  /** The photo as it will be sent, or null when none is chosen. */
  photo: Blob | null;
  onChange: (photo: Blob) => void;
}

export default function CnicPhotoPicker({ side, photo, onChange }: CnicPhotoPickerProps) {
  const inputId = useId();
  const errorId = useId();
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const previewRef = useRef<HTMLImageElement>(null);

  // The preview's URL is made and revoked by the same effect, so it lives exactly as long as the
  // photo it shows.
  useEffect(() => {
    const img = previewRef.current;
    if (!photo || !img) return;
    const url = URL.createObjectURL(photo);
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const choose = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    // Cleared at once, so choosing the same file again still counts as a choice.
    input.value = '';
    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) return setError(WRONG_TYPE);
    if (file.size > MAX_BYTES) return setError(TOO_LARGE);
    setReading(true);
    try {
      const jpeg = await toJpeg(file);
      setError(null);
      onChange(jpeg);
    } catch {
      setError(UNREADABLE);
    } finally {
      setReading(false);
    }
  };

  return (
    <div className="min-w-0 space-y-2">
      <input
        id={inputId}
        type="file"
        accept={ACCEPTED_TYPES.join(',')}
        className="peer sr-only"
        onChange={choose}
        disabled={reading}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
      />
      <label
        htmlFor={inputId}
        className={`block cursor-pointer overflow-hidden rounded-lg border-2 border-dashed bg-surface transition-colors hover:border-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary ${
          error ? 'border-error' : 'border-border'
        }`}
      >
        <span className="flex items-center justify-between gap-2 px-3 pt-3 text-sm font-semibold text-navy">
          {SIDE_LABEL[side]}
          {photo && <span className="text-xs font-semibold text-primary">Choose another photo</span>}
        </span>
        <span className="relative m-3 flex aspect-[85.6/54] items-center justify-center overflow-hidden rounded-md bg-surface-raised">
          {photo ? (
            <img ref={previewRef} alt={`${SIDE_LABEL[side]}, as it will be sent`} className="h-full w-full object-contain" />
          ) : (
            <span className="flex flex-col items-center gap-1 px-4 text-center text-xs text-muted">
              <ImagePlus size={22} strokeWidth={1.5} className="text-placeholder" aria-hidden="true" />
              <span className="font-semibold text-secondary">Choose a photo</span>
              JPG, PNG or WebP, up to 10 MB
            </span>
          )}
          {reading && (
            <span className="absolute inset-0 flex items-center justify-center bg-surface/80">
              <Loader2 size={20} className="animate-spin text-primary" aria-hidden="true" />
              <span className="sr-only">Preparing the photo</span>
            </span>
          )}
        </span>
      </label>
      {error && (
        <p id={errorId} role="alert" className="text-[12px] text-primary">{error}</p>
      )}
    </div>
  );
}
