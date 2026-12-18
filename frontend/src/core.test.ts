import { test, expect } from "vitest";
import { parseCSV, profile, type Store, type Future } from "./core";
const data = [
  "date,demand,sales,labor,other,hourly",
  ...Array.from(
    { length: 28 },
    (_, i) =>
      "2026-01-" + String(i + 1).padStart(2, "0") + ",10,40,13,5,1|2|4|3",
  ),
].join("\n");
test("valid import and peak blocks", () => {
  const days = parseCSV(data);
  expect(days).toHaveLength(28);
  expect(
    profile({ days, hours: 4 } as Store, [{ demand: 100 }] as Future[]),
  ).toEqual([20, 40]);
  expect(
    profile({ days, hours: 8 } as Store, [{ demand: 100 }] as Future[]),
  ).toEqual([12.5, 12.5]);
});
test("weekday alignment", () => {
  const days = parseCSV(data);
  for (let i = 0; i < 28; i += 7) days[i].hourly = [10, 0, 0, 0];
  expect(
    profile(
      { days, hours: 4 } as Store,
      [{ demand: 100 }, { demand: 50 }] as Future[],
    ),
  ).toEqual([100, 0, 10, 20]);
});
test.each([
  ["missing header", "sales", ""],
  ["duplicate", "01-02", "01-01"],
  ["gap", "01-02", "01-03"],
  ["missing value", ",40,", ",,"],
  ["negative", ",13,", ",-13,"],
  ["bad count", "1|2", "0|1"],
  ["impossible date", "01-01", "02-31"],
])("%s", (_, a, b) => {
  expect(() => parseCSV(data.replace(a, b))).toThrow();
});
import { configCSV } from "./files";
test("employee CSV splits availability and skills", () => {
  const rows = configCSV(
    "team",
    "name,role,skills,wage,minimum,maximum,availability\nA,Lead,Register|Service,18,6,30,Both|Both|Early|Late|Off|Off|Late",
  );
  expect(rows.team![0].availability).toHaveLength(7);
  expect(rows.team![0].skills).toEqual(["Register", "Service"]);
});
test("reject invalid config", () => {
  expect(() =>
    configCSV("stages", "name,group,minutes,resources\nCash,1,?,2"),
  ).toThrow();
});
