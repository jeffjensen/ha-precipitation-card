/**
 * The scale of a chart axis: round values in even steps, from 0 to just above
 * the largest amount.
 */
const ROUND_STEPS = [1, 2, 2.5, 5, 10];
const FEWEST_STEPS = 2;
const MOST_STEPS = 3;

export interface AxisScale {
  /** The values to label, from 0 to the end of the axis. */
  readonly values: readonly number[];
  /** Returns how far along the axis an amount is, from 0 to 100. */
  percentOf(amount: number): number;
}

interface Steps {
  readonly size: number;
  readonly count: number;
}

function endOf({ size, count }: Steps): number {
  return size * count;
}

/**
 * Creates the shortest axis that has round values and holds every amount.
 *
 * @param largest the largest amount
 * @param minimum the amount that the axis reaches in any case, so that a trace
 *   does not look like a storm
 */
export function createAxisScale(largest: number, minimum: number): AxisScale {
  const reach = Math.max(largest, minimum);
  const magnitude = 10 ** Math.floor(Math.log10(reach / MOST_STEPS));
  const candidates = ROUND_STEPS.map((step): Steps => {
    const size = step * magnitude;
    return { size, count: Math.max(FEWEST_STEPS, Math.ceil(reach / size)) };
  }).filter(({ count }) => count <= MOST_STEPS);
  const steps = candidates.reduce((best, candidate) =>
    endOf(candidate) < endOf(best) ? candidate : best,
  );

  const end = endOf(steps);
  const values = Array.from(
    { length: steps.count + 1 },
    (_, index) => index * steps.size,
  );
  return { values, percentOf: (amount) => (amount / end) * 100 };
}
