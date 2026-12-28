import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Camera, Monitor, Upload, ScanEye, Square } from 'lucide-react';
import { OverlayFrame } from './OverlayFrame';

interface ScreenOverlayProps {
  onAnalyzeImage: (params: {
    base64: string;
    mimeType: string;
    previewUrl: string;
    prompt: string;
    sourceLabel: 'camera' | 'screen' | 'upload';
  }) => Promise<void>;
  onClose: () => void;
}

export function ScreenOverlay({ onAnalyzeImage, onClose }: ScreenOverlayProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [source, setSource] = useState<'none' | 'camera' | 'screen' | 'upload'>('none');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadMeta, setUploadMeta] = useState<{ base64: string; mimeType: string } | null>(null);
  const [prompt, setPrompt] = useState('What do you see? Flag anything important or actionable.');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  useEffect(() => {
    return () => {
      stopStream();
    };
  }, []);

  const startCamera = async () => {
    setError('');
    setPreviewUrl(null);
    setUploadMeta(null);
    stopStream();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 } });
      streamRef.current = stream;
      setSource('camera');
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 20);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Camera access denied or unavailable.');
    }
  };

  const startScreen = async () => {
    setError('');
    setPreviewUrl(null);
    setUploadMeta(null);
    stopStream();
    try {
      if (!navigator.mediaDevices?.getDisplayMedia) {
        setError('Screen sharing is not supported in this browser context.');
        return;
      }
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      streamRef.current = stream;
      setSource('screen');
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        stopStream();
        setSource('none');
      });
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 20);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Screen capture cancelled or blocked.');
    }
  };

  const handleUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopStream();
    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const [header, b64] = result.split(',');
      const mimeMatch = header?.match(/data:([^;]+);base64/);
      if (!b64) {
        setError('Unable to read image file.');
        return;
      }
      setSource('upload');
      setPreviewUrl(result);
      setUploadMeta({ base64: b64, mimeType: mimeMatch?.[1] || file.type || 'image/png' });
    };
    reader.readAsDataURL(file);
  };

  const handleCaptureAndAnalyze = async () => {
    setError('');
    setBusy(true);
    try {
      if (source === 'upload' && uploadMeta && previewUrl) {
        await onAnalyzeImage({
          base64: uploadMeta.base64,
          mimeType: uploadMeta.mimeType,
          previewUrl,
          prompt,
          sourceLabel: 'upload',
        });
        onClose();
        return;
      }

      const video = videoRef.current;
      if (!video || video.videoWidth === 0) {
        setError('Start a camera, screen share, or upload an image first.');
        setBusy(false);
        return;
      }
      const canvas = document.createElement('canvas');
      const maxW = 1280;
      const scale = Math.min(1, maxW / video.videoWidth);
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable.');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      const base64 = dataUrl.split(',')[1];
      await onAnalyzeImage({
        base64,
        mimeType: 'image/jpeg',
        previewUrl: dataUrl,
        prompt,
        sourceLabel: source === 'camera' ? 'camera' : 'screen',
      });
      stopStream();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Vision analysis failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <OverlayFrame
      title="SCREEN & VISION"
      subtitle="Capture your webcam, share a screen frame, or upload an image for live Gemini analysis."
      onClose={() => {
        stopStream();
        onClose();
      }}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={startCamera}
            className="h-9 px-3.5 border flex items-center gap-2 font-mono-num text-[11px] tracking-[0.08em] cursor-pointer"
            style={{
              borderColor: source === 'camera' ? 'var(--c-pri)' : 'var(--c-border-b)',
              backgroundColor: source === 'camera' ? 'var(--c-pri-gho)' : 'transparent',
              color: 'var(--c-white)',
            }}
          >
            <Camera className="w-3.5 h-3.5" />
            CAMERA
          </button>
          <button
            type="button"
            onClick={startScreen}
            className="h-9 px-3.5 border flex items-center gap-2 font-mono-num text-[11px] tracking-[0.08em] cursor-pointer"
            style={{
              borderColor: source === 'screen' ? 'var(--c-pri)' : 'var(--c-border-b)',
              backgroundColor: source === 'screen' ? 'var(--c-pri-gho)' : 'transparent',
              color: 'var(--c-white)',
            }}
          >
            <Monitor className="w-3.5 h-3.5" />
            SCREEN
          </button>
          <label
            className="h-9 px-3.5 border flex items-center gap-2 font-mono-num text-[11px] tracking-[0.08em] cursor-pointer"
            style={{
              borderColor: source === 'upload' ? 'var(--c-pri)' : 'var(--c-border-b)',
              backgroundColor: source === 'upload' ? 'var(--c-pri-gho)' : 'transparent',
              color: 'var(--c-white)',
            }}
          >
            <Upload className="w-3.5 h-3.5" />
            UPLOAD IMAGE
            <input type="file" accept="image/*" onChange={handleUpload} className="hidden" />
          </label>
          {(source === 'camera' || source === 'screen') && (
            <button
              type="button"
              onClick={() => {
                stopStream();
                setSource('none');
              }}
              className="h-9 px-3 border flex items-center gap-1.5 font-mono-num text-[11px] cursor-pointer ml-auto"
              style={{ borderColor: 'var(--c-red)', color: 'var(--c-red)' }}
            >
              <Square className="w-3 h-3" />
              STOP
            </button>
          )}
        </div>

        {/* Preview viewport */}
        <div
          className="relative aspect-video w-full border flex items-center justify-center overflow-hidden"
          style={{
            borderColor: 'var(--c-border-a)',
            backgroundColor: 'var(--c-dark)',
          }}
        >
          {source === 'camera' || source === 'screen' ? (
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-contain"
            />
          ) : previewUrl ? (
            <img
              src={previewUrl}
              alt="Selected frame preview"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="text-center px-4">
              <ScanEye className="w-8 h-8 mx-auto mb-2" style={{ color: 'var(--c-text-dim)' }} />
              <p className="text-xs" style={{ color: 'var(--c-text-med)' }}>
                Select Camera, Screen, or Upload Image to preview a frame.
              </p>
            </div>
          )}
        </div>

        {error && (
          <p className="text-xs" style={{ color: 'var(--c-red)' }}>
            {error}
          </p>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Question about the frame…"
            className="flex-1 px-3 py-2 text-xs border focus:outline-none"
            style={{
              backgroundColor: 'var(--c-dark)',
              borderColor: 'var(--c-border-a)',
              color: 'var(--c-white)',
            }}
          />
          <button
            type="button"
            disabled={busy || source === 'none'}
            onClick={handleCaptureAndAnalyze}
            className="px-4 py-2 font-display text-xs font-semibold tracking-[0.14em] cursor-pointer disabled:opacity-45 shrink-0"
            style={{ backgroundColor: 'var(--c-pri)', color: 'var(--c-bg)' }}
          >
            {busy ? 'ANALYZING…' : 'ANALYZE FRAME'}
          </button>
        </div>
      </div>
    </OverlayFrame>
  );
}
