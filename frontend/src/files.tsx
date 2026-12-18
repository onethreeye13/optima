import Papa from "papaparse";
import { useState, useRef } from "react";
import { type Store, download, csv } from "./core";
import { type Props, Panel, Select } from "./ui";
const schemas = {
  team: "name,role,skills,wage,minimum,maximum,availability",
  items: "sku,name,stock,usage,price,lead,deviation,order,holding,cover",
  stages: "name,group,minutes,resources",
};
type Key = keyof typeof schemas;
export function configCSV(key: Key, body: string): Partial<Store> {
  const parsed = Papa.parse<Record<string, string>>(body.trim(), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (x) => x.trim(),
  });
  const fields = schemas[key].split(",");
  if (
    parsed.errors.length ||
    !parsed.data.length ||
    !fields.every((k) => parsed.meta.fields?.includes(k))
  )
    throw Error("Use a completed " + key + " template.");
  const rows = parsed.data.map((r, i) =>
    Object.fromEntries(
      fields.map((k) => {
        const raw = r[k]?.trim() ?? "";
        if (k === "skills" || k === "availability")
          return [k, raw ? raw.split("|").map((x) => x.trim()) : []];
        if (!raw) throw Error("Missing " + k + " on row " + (i + 2));
        if (["name", "role", "sku"].includes(k)) return [k, raw];
        if (!Number.isFinite(+raw))
          throw Error("Expected number for " + k + " on row " + (i + 2));
        return [k, +raw];
      }),
    ),
  );
  return { [key]: rows };
}
export function ConfigFiles({ s, save }: { s: Store; save: Props["save"] }) {
  const [key, choose] = useState<Key>("team"),
    input = useRef<HTMLInputElement>(null),
    [error, fail] = useState("");
  async function load(file: File) {
    try {
      fail("");
      if (file.size > 2e6) throw Error("File exceeds 2 MB");
      const patch = configCSV(key, await file.text());
      if (patch.team) {
        patch.locks = {};
        patch.changes = s.changes.filter(
          (v) => !v.absent || patch.team!.some((x) => x.name === v.absent),
        );
      }
      if (
        confirm(
          "Replace " +
            key +
            "? " +
            (patch.team
              ? "This clears shift locks and removes scenarios for missing employees."
              : ""),
        )
      )
        await save(patch);
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return (
    <Panel title="Import planning inputs">
      <p>
        Export existing rows for examples. For skills and seven days of
        availability, separate values with |. Availability begins on the first
        forecast day. Item cover is an optional order limit in days, with 0 for
        no cap.
      </p>
      <div className="tools">
        <Select
          label="Dataset"
          value={key}
          options={Object.keys(schemas)}
          onChange={(v) => {
            choose(v as Key);
            fail("");
          }}
        />
        <input
          ref={input}
          hidden
          type="file"
          accept=".csv"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) load(f);
            e.target.value = "";
          }}
        />
        <button onClick={() => input.current?.click()}>Import {key}</button>
        <button
          onClick={() =>
            download(key + "-template.csv", schemas[key] + "\n", "text/csv")
          }
        >
          Template
        </button>
        <button
          onClick={() =>
            csv(
              key,
              s[key].map((x) =>
                Object.fromEntries(
                  Object.entries(x).map(([k, v]) => [
                    k,
                    Array.isArray(v) ? v.join("|") : v,
                  ]),
                ),
              ),
            )
          }
        >
          Export {key}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </Panel>
  );
}
