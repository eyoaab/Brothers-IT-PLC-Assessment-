import { useEffect, useRef, useState } from 'react'
import { Alert } from '@/components/ui/States'

export const cameraScanningSupported = () =>
  typeof BarcodeDetector !== 'undefined' && typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

/**
 * Reads QR codes from the device camera with the browser's BarcodeDetector.
 * Calls onDetect once per new code; validation itself happens on the server.
 */
export function CameraScanner({ onDetect, paused }: { onDetect: (code: string) => void; paused: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  const lastCode = useRef<{ code: string; at: number } | null>(null)
  const onDetectRef = useRef(onDetect)
  const pausedRef = useRef(paused)
  useEffect(() => {
    onDetectRef.current = onDetect
    pausedRef.current = paused
  }, [onDetect, paused])

  useEffect(() => {
    if (typeof BarcodeDetector === 'undefined') return
    const detector = new BarcodeDetector({ formats: ['qr_code'] })
    let stream: MediaStream | null = null
    let frame = 0
    let stopped = false

    const scan = async () => {
      const video = videoRef.current
      if (stopped || !video) return
      if (!pausedRef.current && video.readyState >= 2) {
        try {
          const [code] = await detector.detect(video)
          const now = Date.now()
          // Ignore the same code for 3 s so one QR is not submitted repeatedly.
          if (code && !(lastCode.current?.code === code.rawValue && now - lastCode.current.at < 3000)) {
            lastCode.current = { code: code.rawValue, at: now }
            onDetectRef.current(code.rawValue)
          }
        } catch {
          // A frame that cannot be decoded is normal; keep scanning.
        }
      }
      frame = requestAnimationFrame(() => void scan())
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' } })
      .then((media) => {
        if (stopped) return media.getTracks().forEach((t) => t.stop())
        stream = media
        if (videoRef.current) {
          videoRef.current.srcObject = media
          void videoRef.current.play()
        }
        frame = requestAnimationFrame(() => void scan())
      })
      .catch(() => setError('Camera access was denied or no camera is available.'))

    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  if (error) return <Alert tone="warning">{error}</Alert>
  return (
    <div className="relative overflow-hidden rounded-xl bg-zinc-950">
      <video ref={videoRef} muted playsInline className="aspect-square w-full object-cover sm:aspect-video" />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="size-48 rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
      </div>
    </div>
  )
}
