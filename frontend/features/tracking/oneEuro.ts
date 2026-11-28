/**
 * One Euro filter (Casiez et al., CHI 2012): adaptive low-pass that removes jitter when
 * still and keeps lag low during fast movement, which is exactly what AR anchoring needs.
 */
class LowPass {
  private y: number | null = null;
  filter(x: number, a: number) {
    this.y = this.y === null ? x : a * x + (1 - a) * this.y;
    return this.y;
  }
  last() {
    return this.y;
  }
  reset() {
    this.y = null;
  }
}

export class OneEuro {
  private x = new LowPass();
  private dx = new LowPass();
  private tPrev: number | null = null;
  constructor(public minCutoff = 1.0, public beta = 0.0, public dCutoff = 1.0) {}

  private alpha(cutoff: number, dt: number) {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }

  filter(value: number, tSec: number) {
    const dt = this.tPrev === null ? 1 / 30 : Math.max(1e-3, tSec - this.tPrev);
    this.tPrev = tSec;
    const prev = this.x.last();
    const d = prev === null ? 0 : (value - prev) / dt;
    const ed = this.dx.filter(d, this.alpha(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(ed);
    return this.x.filter(value, this.alpha(cutoff, dt));
  }

  reset() {
    this.x.reset();
    this.dx.reset();
    this.tPrev = null;
  }
}

/** Filters an n-dimensional value with independent One Euro filters. */
export class OneEuroN {
  private f: OneEuro[];
  constructor(n: number, minCutoff: number, beta: number) {
    this.f = Array.from({ length: n }, () => new OneEuro(minCutoff, beta));
  }
  filter(v: number[], t: number) {
    return v.map((x, i) => this.f[i].filter(x, t));
  }
  reset() {
    this.f.forEach((f) => f.reset());
  }
}
