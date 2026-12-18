import type { Day, Forecast, Store } from "../core";
import { plan, type Planning } from "./models";
type Pack = {
  units: Store[];
  draws: number[];
  models: { auto: Forecast; projections: Record<string, Forecast["rows"]> }[];
};
let examples: Pack | undefined,
  worker: Worker | undefined,
  sequence = 0;
const pending = new Map<
  number,
  { resolve: (v: unknown) => void; reject: (e: Error) => void }
>();

function run(path: string, body: unknown) {
  if (!worker) {
    worker = new Worker(new URL("./engine.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = ({ data: { id, value, error } }) => {
      const item = pending.get(id);
      pending.delete(id);
      if (error) item?.reject(Error(error));
      else item?.resolve(value);
    };
    worker.onerror = () => {
      for (const entry of pending.values())
        entry.reject(
          Error(
            "Could not load the simulation worker. Reload the page to retry.",
          ),
        );
      pending.clear();
      worker?.terminate();
      worker = undefined;
    };
  }
  const id = sequence++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    worker!.postMessage({ id, path, body });
  });
}
export async function request<T>(path: string, body?: unknown): Promise<T> {
  if (!examples) {
    const response = await fetch(import.meta.env.BASE_URL + "examples.json");
    if (!response.ok)
      throw Error("Could not load the sample locations. Please reload.");
    examples = (await response.json()) as Pack;
  }
  switch (path) {
    case "demo":
      return structuredClone(examples.units) as T;
    case "forecast": {
      const { days, method } = body as { days: Day[]; method: string };
      const idx = examples.units.findIndex(
        (s) =>
          s.days.length === days.length &&
          s.days.every(
            (d, i) => d.date === days[i].date && d.demand === days[i].demand,
          ),
      );
      const model = examples.models[idx];
      if (!model)
        throw Error(
          "The demo history has changed. Restore demo data to continue.",
        );
      if (method === "Auto") return model.auto as T;
      if (!Object.hasOwn(model.projections, method))
        throw Error("Choose another forecast model.");
      return { ...model.auto, method, rows: model.projections[method] } as T;
    }
    case "plan":
      return plan(body as Planning, examples.draws) as T;
    case "queue":
    case "schedule":
      return (await run(path, body)) as T;
    default:
      throw Error("Unsupported demo operation.");
  }
}
