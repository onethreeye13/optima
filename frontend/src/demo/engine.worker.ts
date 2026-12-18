import loadHighs from "highs";
import wasmURL from "highs/runtime?url";
import { solve } from "./schedule";
import { compare } from "./models";

let solver: ReturnType<typeof loadHighs> | undefined;
self.onmessage = async ({ data: { id, path, body } }) => {
  try {
    const value =
      path === "queue"
        ? compare(body)
        : solve(
            body,
            await (solver ??= loadHighs({ locateFile: () => wasmURL })),
          );
    self.postMessage({ id, value });
  } catch (error) {
    self.postMessage({ id, error: (error as Error).message });
  }
};
