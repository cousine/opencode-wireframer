/**
 * Vitest environment shims for Excalidraw in jsdom.
 *
 * Excalidraw probes canvas capabilities at module load. jsdom does not
 * implement `getContext`, so tests provide a minimal stub.
 */
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import "@testing-library/jest-dom/vitest";

afterEach(cleanup);

const noop = () => {};

const fakeContext = new Proxy(
  {},
  {
    get: (_target, prop) => {
      if (prop === "measureText") {
        return (text: string) => ({
          width: text.length * 8,
          actualBoundingBoxAscent: 10,
          actualBoundingBoxDescent: 2,
          fontBoundingBoxAscent: 10,
          fontBoundingBoxDescent: 2,
        });
      }
      return noop;
    },
    has: () => true,
  },
);

HTMLCanvasElement.prototype.getContext = vi.fn(
  () => fakeContext,
) as unknown as HTMLCanvasElement["getContext"];

if (!("FontFace" in globalThis)) {
  class FontFaceStub {
    family: string;
    source: string;
    descriptors: Record<string, unknown>;
    status = "loaded";
    constructor(
      family: string,
      source: string,
      descriptors: Record<string, unknown> = {},
    ) {
      this.family = family;
      this.source = source;
      this.descriptors = descriptors;
    }
    load() {
      return Promise.resolve(this);
    }
  }
  Object.assign(globalThis, { FontFace: FontFaceStub });
}

if (!("ResizeObserver" in globalThis)) {
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  Object.assign(globalThis, { ResizeObserver: ResizeObserverStub });
}

if (!window.matchMedia) {
  Object.assign(window, {
    matchMedia: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: noop,
      removeListener: noop,
      addEventListener: noop,
      removeEventListener: noop,
      dispatchEvent: () => false,
    }),
  });
}
