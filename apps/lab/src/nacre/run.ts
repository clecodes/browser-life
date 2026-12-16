import { advance, alter, position, PERIOD, type Trial } from "./protocol.ts";

// Keep snapshots only for navigation. A solver never receives a future
// graph. Starting from the same specimen makes an edit reversible.
export class Playback {
  private frames = new Map<number, Trial>();
  state: Trial;
  edited = false;
  readonly canEdit: boolean;
  constructor(readonly start: Trial) {
    this.state = structuredClone(start);
    const check = structuredClone(start);
    for (let i = 0; i < PERIOD; i++) advance(check);
    this.canEdit = alter(check.bed, check.at);
  }
  get end() {
    return this.state.n * PERIOD;
  }
  get now() {
    return position(this.state);
  }
  seek(n: number) {
    n = Math.round(Math.max(0, Math.min(this.end, n)));
    if (n < this.now) {
      let t = n;
      while (t > 0 && !this.frames.has(t)) t--;
      this.state = structuredClone(this.frames.get(t) ?? this.start);
    }
    while (this.now < n) {
      advance(this.state);
      const now = this.now;
      if (
        now === PERIOD &&
        this.edited &&
        !alter(this.state.bed, this.state.at)
      )
        throw Error("Cannot move bridge");
      if (now % 16 === 0 || now % PERIOD === 0)
        this.frames.set(now, structuredClone(this.state));
    }
  }
  recorded(pass: number) {
    return pass ? this.frames.get(pass * PERIOD) : this.start;
  }
  toggle() {
    if (!this.canEdit) return;
    this.edited = !this.edited;
    this.frames.clear();
    this.state = structuredClone(this.start);
    this.seek(PERIOD);
  }
}
