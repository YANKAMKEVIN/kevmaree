/**
 * Faux contexte Canvas 2D pour tester le rendu sans navigateur : chaque appel est compté,
 * et tout argument numérique non fini (NaN, Infinity) est noté comme une faute.
 */
export interface CanvasLog {
  calls: Map<string, number>;
  bad: string[];
  texts: string[];
}

export function newLog(): CanvasLog {
  return { calls: new Map(), bad: [], texts: [] };
}

const gradient = () => ({ addColorStop: () => undefined });

export function fakeContext(canvas: { width: number; height: number }, log: CanvasLog): CanvasRenderingContext2D {
  const props: Record<string | symbol, unknown> = { canvas, lineWidth: 1, globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', font: '10px sans-serif' };
  const special: Record<string, (...a: unknown[]) => unknown> = {
    createPattern: () => ({ setTransform: () => undefined }),
    createLinearGradient: gradient,
    createRadialGradient: gradient,
    measureText: (t) => ({ width: String(t).length * 6 }),
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Number(w) * Number(h) * 4) }),
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Number(w) * Number(h) * 4) }),
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    getLineDash: () => [],
  };
  return new Proxy(props, {
    get(target, key) {
      if (key in target) return target[key];
      if (typeof key !== 'string') return undefined;
      return (...args: unknown[]) => {
        log.calls.set(key, (log.calls.get(key) ?? 0) + 1);
        args.forEach((a, i) => {
          if (typeof a === 'number' && !Number.isFinite(a)) log.bad.push(`${key}[${i}]=${a}`);
        });
        if (key === 'fillText' || key === 'strokeText') log.texts.push(String(args[0]));
        return special[key]?.(...args);
      };
    },
    set(target, key, value) {
      if (typeof value === 'number' && !Number.isFinite(value)) log.bad.push(`${String(key)}=${value}`);
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

/** Installe le faux contexte sur tous les <canvas> de happy-dom. */
export function installFakeCanvas(log: CanvasLog): void {
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    const self = this as HTMLCanvasElement & { __ctx?: CanvasRenderingContext2D };
    return (self.__ctx ??= fakeContext(this, log));
  } as never;
  if (typeof (globalThis as { DOMMatrix?: unknown }).DOMMatrix === 'undefined') {
    class M {
      scale() {
        return this;
      }
    }
    (globalThis as { DOMMatrix?: unknown }).DOMMatrix = M;
  }
}
