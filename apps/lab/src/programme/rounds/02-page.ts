import { view } from "../view.ts";
import { spec } from "./02.ts";
view({ ...spec, arms: [...spec.arms.slice(3), ...spec.arms.slice(0, 3)] });
