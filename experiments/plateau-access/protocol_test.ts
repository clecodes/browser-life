import { comparable, decide, duration } from "./protocol.ts";
import { cleanRecovery } from "../recovery-accessibility/observer.ts";
function expect(ok: boolean) {
  if (!ok) throw Error("unexpected screen decision");
}
const win = {
  silent: true,
  matched: true,
  clean: [1, 1, 1, 1],
  alive: [1, 1, 1, 1],
  light: [1, 1, 1, 1],
  times: [500, 500, 450, 350],
};
const test = (r: typeof win) => decide(Array(16).fill(r)).pass;
Deno.test("both edits must beat the best single, regardless of turnover", () => {
  expect(test(win));
  expect(!test({ ...win, times: [500, 500, 250, 350] }));
  const turnover = {
    ...win,
    times: [500, 500, 500, 500],
    reproduction: [0, 0, 0, 100],
  };
  expect(!test(turnover));
  expect(!test({ ...win, silent: false }));
  expect(!test({ ...win, matched: false }));
  expect(!test({ ...win, light: [1, 1, 1, 0] }));
});
Deno.test("substitute components and late setbacks", () => {
  expect(!cleanRecovery(true, 100, 30, 0, true, true));
  expect(!cleanRecovery(true, 100, 30, 1, false, true));
  const o = {
    R_clean: true,
    target: { mass: 100, lesion: {} },
    originalCellsInRemnant: 1,
    immediateMass: 70,
    removedMass: 30,
    tracks: { normal: { history: [90, 89, 91, 90].map((mass) => ({ mass })) } },
  } as unknown as Parameters<typeof duration>[0];
  expect(duration(o) === 150);
  expect(duration({ ...o, R_clean: false }) === 2050);
  expect(comparable([o, o, o, o]));
  expect(!comparable([o, o, o, { ...o, removedMass: 23 }]));
});
