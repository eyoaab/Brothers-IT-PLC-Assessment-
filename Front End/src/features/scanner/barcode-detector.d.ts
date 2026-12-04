// Minimal typing for the Shape Detection API (Chrome, Edge, Android). Not yet in TypeScript's DOM lib.
interface DetectedBarcode {
  rawValue: string
}

interface BarcodeDetector {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>
}

declare const BarcodeDetector:
  | {
      new (options?: { formats: string[] }): BarcodeDetector
    }
  | undefined
