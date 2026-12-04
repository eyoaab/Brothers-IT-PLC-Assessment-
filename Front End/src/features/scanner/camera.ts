/** Camera QR scanning needs the BarcodeDetector API and camera access. */
export const cameraScanningSupported = (): boolean =>
  typeof BarcodeDetector !== 'undefined' && typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia
