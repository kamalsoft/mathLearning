import { describe, expect, it } from "vitest";
import { tiltFromPointer } from "@/lib/tilt";

describe("tiltFromPointer", () => {
  it("is flat in the centre", () => {
    expect(tiltFromPointer(50, 25, 100, 50)).toEqual({ x: 0, y: 0 });
  });

  it("reaches the maximum at the far corners and never beyond", () => {
    expect(tiltFromPointer(100, 50, 100, 50, 6)).toEqual({ x: -6, y: 6 });
    expect(tiltFromPointer(-40, -40, 100, 50, 6)).toEqual({ x: 6, y: -6 });
  });

  it("returns flat for an element with no size", () => {
    expect(tiltFromPointer(5, 5, 0, 0)).toEqual({ x: 0, y: 0 });
  });
});
