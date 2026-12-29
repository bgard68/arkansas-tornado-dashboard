// A limit on the work that one input may cost, for loops whose length the input decides.
// Steps are counted because a timer cannot stop such a loop: it does not fire while it runs.

/**
 * @param {number} maxSteps the most steps allowed in all
 * @param {string} what whose work this is; the message starts with it
 * @returns {{spend: (count: number) => void, steps: () => number}} `spend` is called before a
 *   loop with the number of steps it is about to take, and throws once the limit is passed
 */
export function workLimit(maxSteps, what) {
  let steps = 0;
  return {
    spend(count) {
      steps += count;
      if (steps > maxSteps) throw new Error(`${what} would take more than ${maxSteps} steps of work, which no real roads come near`);
    },
    steps: () => steps,
  };
}
