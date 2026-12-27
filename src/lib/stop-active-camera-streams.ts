/** Fecha todas as tracks de câmara ainda ligadas a `<video>` na página. */
export function stopActiveCameraStreams(): void {
  if (typeof document === "undefined") {
    return;
  }
  for (const video of document.querySelectorAll("video")) {
    const stream = video.srcObject;
    if (stream instanceof MediaStream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
    }
    video.srcObject = null;
  }
}