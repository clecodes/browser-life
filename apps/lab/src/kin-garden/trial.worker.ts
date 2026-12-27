import { advance, census, encode, type Dawn } from "./dawn";
import { resumeTank } from "../emergence/r10/model";
import { DAY } from "../tidepool/water";

// Independently recompute the complete dawn including observer records, or
// compare a single removal with the untouched history for one tank day.
self.onmessage = async ({ data }: MessageEvent<{ from: Dawn; expected?: Dawn; remove?: number }>) => {
  const { from, expected, remove } = data;
  if (expected) {
    const match = encode(await advance(from)) === encode(expected);
    self.postMessage(match ? "Replay matched · state and notes" : "Mismatch · check this record");
  } else if (remove !== undefined) {
    const original = resumeTank(from.state);
    const altered = original.fork();
    altered.cull(new Set([remove]));
    for (let i = 0; i < DAY; i++) {
      original.step();
      altered.step();
    }
    original.check();
    altered.check();
    const a = census(original), b = census(altered);
    self.postMessage(`One day without #${remove} left ${b.hunters} hunters among ${b.total} bodies. With it, ${a.hunters} among ${a.total}. The shared tank stayed untouched.`);
  }
};
