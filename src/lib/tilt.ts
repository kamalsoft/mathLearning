// Maps a pointer position inside an element to a tilt in degrees. The centre is flat; the edges reach `max`.
// Pointer coordinates are relative to the element's top-left corner.
export function tiltFromPointer(x: number, y: number, width: number, height: number, max = 6): { x: number; y: number } {
  if (width <= 0 || height <= 0) return { x: 0, y: 0 };
  const clamp = (v: number) => Math.min(1, Math.max(-1, v));
  const nx = clamp((x / width) * 2 - 1);
  const ny = clamp((y / height) * 2 - 1);
  // Tilting the top edge away (rotateX positive) when the pointer is near the top.
  return { x: 0 - ny * max, y: 0 + nx * max }; // 0 +/- keeps a flat centre at +0, not -0
}
