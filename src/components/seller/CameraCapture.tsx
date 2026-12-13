import { useEffect, useRef, useState } from 'react';
import { Camera, RotateCcw, Check } from 'lucide-react';
import Button from '../ui/Button';

/**
 * Takes one live photo of a CNIC side with the device camera (spec 6.4). There is deliberately no
 * file picker: the photo has to be taken now, of a card in front of the camera, not chosen from a
 * gallery. Without a camera (no mediaDevices, none found, or permission refused) it says so and
 * offers nothing else.
 */

type Side = 'front' | 'back';
type Phase = 'starting' | 'live' | 'captured' | 'unavailable';

export const CAMERA_NEEDED = 'A camera is needed for verification. Open this page on your phone.';

const SIDE_LABEL: Record<Side, string> = { front: 'Front of your CNIC', back: 'Back of your CNIC' };
const JPEG_QUALITY = 0.9;

function cameraSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function';
}

interface CameraCaptureProps {
  side: Side;
  onCaptured: (jpeg: Blob) => void;
}

export default function CameraCapture({ side, onCaptured }: CameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [phase, setPhase] = useState<Phase>(() => (cameraSupported() ? 'starting' : 'unavailable'));
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);

  // One stream for the life of the component; every track stops when it goes away.
  useEffect(() => {
    if (!cameraSupported()) return;
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        // 'live' waits for the video's first frame (onLoadedData below): before it the video has no
        // size, and a photo taken then would be empty.
        if (videoRef.current) videoRef.current.srcObject = stream;
      })
      .catch(() => {
        if (!cancelled) setPhase('unavailable');
      });
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, []);

  // A preview URL lives only as long as the photo it shows.
  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo.url);
  }, [photo]);

  const capture = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        setPhoto({ blob, url: URL.createObjectURL(blob) });
        setPhase('captured');
      },
      'image/jpeg',
      JPEG_QUALITY,
    );
  };

  const retake = () => {
    setPhoto(null);
    setPhase('live');
  };

  if (phase === 'unavailable') {
    return (
      <div role="alert" className="rounded-md border border-warning-border bg-warning-bg px-4 py-3 text-sm text-navy">
        {CAMERA_NEEDED}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold text-navy">{SIDE_LABEL[side]}</p>
      <div className="relative overflow-hidden rounded-lg bg-navy aspect-[4/3]">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          aria-label={`Camera view for the ${side} of your CNIC`}
          onLoadedData={() => setPhase((p) => (p === 'starting' ? 'live' : p))}
          className={`h-full w-full object-cover ${phase === 'captured' ? 'hidden' : ''}`}
        />
        {photo && phase === 'captured' && (
          <img src={photo.url} alt={`Photo of the ${side} of your CNIC`} className="h-full w-full object-cover" />
        )}
        {phase !== 'captured' && (
          // The card's own shape (85.6 x 54 mm), so the seller fills the frame with it.
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 w-[82%] -translate-x-1/2 -translate-y-1/2 aspect-[85.6/54] rounded-xl border-2 border-dashed border-white/90"
          />
        )}
        {phase === 'starting' && (
          <p className="absolute inset-0 flex items-center justify-center text-sm text-white">Starting the camera…</p>
        )}
      </div>
      <p className="text-xs text-secondary">Place the card inside the frame, in good light, with all four corners showing.</p>
      {phase === 'captured' && photo ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={retake}>
            <RotateCcw size={16} aria-hidden="true" /> Retake
          </Button>
          <Button onClick={() => onCaptured(photo.blob)}>
            <Check size={16} aria-hidden="true" /> Use this photo
          </Button>
        </div>
      ) : (
        <Button onClick={capture} disabled={phase !== 'live'}>
          <Camera size={16} aria-hidden="true" /> Take photo
        </Button>
      )}
    </div>
  );
}
