/**
 * Reads a barcode or QR code with the camera, using the browser's own reader.
 * A handheld scanner needs none of this: it types into the search box.
 */
import * as React from "react";
import { Modal } from "./shared";

interface Detector {
  detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]>;
}
type DetectorClass = new () => Detector;

const reader = () =>
  typeof window === "undefined"
    ? undefined
    : (window as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector;

export const canScan = () => !!reader() && !!navigator.mediaDevices?.getUserMedia;

export function Scanner({
  onCode,
  onClose,
}: {
  onCode: (code: string) => void;
  onClose: () => void;
}) {
  const video = React.useRef<HTMLVideoElement>(null);
  const [error, setError] = React.useState("");
  const found = React.useRef(onCode);
  found.current = onCode;

  React.useEffect(() => {
    const Reader = reader();
    if (!Reader || !navigator.mediaDevices?.getUserMedia) {
      setError(
        "This browser cannot read codes with the camera. Use a handheld scanner, or type the number under the barcode.",
      );
      return;
    }
    let stream: MediaStream | undefined;
    let timer = 0;
    let open = true;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" } })
      .then(async (s) => {
        if (!open) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        const view = video.current!;
        view.srcObject = s;
        await view.play();
        const detector = new Reader();
        const look = async () => {
          const [code] = await detector.detect(view).catch(() => []);
          if (!open) return;
          if (code?.rawValue) {
            navigator.vibrate?.(80);
            return found.current(code.rawValue);
          }
          timer = window.setTimeout(look, 150);
        };
        look();
      })
      .catch(() => setError("The camera could not be opened. Allow camera access and try again."));
    return () => {
      open = false;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <Modal title="Scan a code" onClose={onClose}>
      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : (
        <>
          <video ref={video} muted playsInline className="w-full rounded-xl bg-black" />
          <p className="text-center text-sm text-muted-foreground">
            Hold the barcode or QR code in front of the camera.
          </p>
        </>
      )}
    </Modal>
  );
}
