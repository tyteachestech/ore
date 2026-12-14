// Preloaded by make.sh: the clock runs ORE_FAKE_OFFSET ms ahead or behind, so a fixture's reviews fall on the days it names.
const Real = Date;
const off = Number(process.env.ORE_FAKE_OFFSET);
globalThis.Date = class extends Real {
  constructor(...a: unknown[]) {
    // @ts-expect-error Date's overloads
    super(...(a.length ? a : [Real.now() + off]));
  }
  static override now() {
    return Real.now() + off;
  }
} as DateConstructor;
