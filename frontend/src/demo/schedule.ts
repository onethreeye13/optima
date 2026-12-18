import type { LegacyHighs } from "highs";
import type { Store } from "../core";
import {
  check,
  needed,
  sum,
  unique,
  validateService,
  type ServiceConfig,
} from "./models";
export type Request = ServiceConfig &
  Pick<
    Store,
    | "team"
    | "start"
    | "rest"
    | "minimum"
    | "skill"
    | "fairness"
    | "overrides"
    | "locks"
  > & { rates: number[] };

// Generate an LP with numeric identifiers only. Employee aliases never enter the solver.
export function solve(p: Request, highs: LegacyHighs) {
  validateService(p);
  unique(
    p.team.map((e) => e.name),
    "Employee",
    50,
  );
  check(p.start, "Opening hour", 0, 24 - p.hours, true);
  check(p.minimum, "Minimum staff", 1, 30, true);
  check(p.rest, "Minimum rest", 0, 24);
  check(p.fairness, "Fairness penalty", 0, 100);
  const h = p.hours / 2;
  const required = p.rates.map((v, j) => {
    check(p.overrides[j], "Block override", 0, 50, true);
    return Math.max(
      p.minimum,
      p.overrides[j] || needed(v, p.minutes, p.target),
    );
  });
  const target = (h * sum(required)) / p.team.length;
  const blocks = Array.from({ length: 14 }, (_, i) => i);
  const costs: string[] = [],
    constraints: string[] = [],
    binary: string[] = [],
    issues: string[] = [];
  const label = (j: number) =>
    "Day " + (1 + Math.floor(j / 2)) + (j % 2 ? " late" : " early");
  const staff = p.team.map((e, i) => {
    check(e.minimum, "Minimum weekly hours", 0, 168, true);
    check(e.maximum, "Maximum weekly hours", 0, 168, true);
    check(e.wage, "Hourly wage", 0.000001, 1e6);
    if (!e.role.trim()) throw Error("Enter an employee role.");
    const qualified =
      !p.skill.trim() ||
      [e.role, ...e.skills].some(
        (v) => v.trim().toLowerCase() === p.skill.trim().toLowerCase(),
      );
    const vars = blocks.map((j) => "x" + i + "_" + j);
    binary.push(...vars);
    const locks = blocks.map((j) => p.locks[i + "-" + j]);
    const available = blocks.map((j) => {
      const ok =
        ["Both", j % 2 ? "Late" : "Early"].includes(e.availability[j >> 1]) &&
        locks[j] !== false;
      if (locks[j] && !ok)
        issues.push(
          label(j) + " · " + e.name + " is locked outside availability.",
        );
      if (!ok || locks[j]) constraints.push(vars[j] + " = " + Number(ok));
      return ok;
    });
    let maxBlocks = 0;
    for (let j = 0; j < 14; j += 2) {
      if (available[j] || available[j + 1]) maxBlocks++;
      constraints.push(vars[j] + " + " + vars[j + 1] + " <= 1");
      if (locks[j] && locks[j + 1])
        issues.push(
          e.name + " has two locked shifts on day " + (1 + j / 2) + ".",
        );
      for (let a = j; a < j + 2; a++)
        for (let b = j + 2; b < Math.min(j + 4, 14); b++) {
          if (24 + ((b % 2) - (a % 2) - 1) * h < p.rest) {
            constraints.push(vars[a] + " + " + vars[b] + " <= 1");
            if (locks[a] && locks[b])
              issues.push(e.name + " needs more rest after " + label(a) + ".");
          }
        }
    }
    if (
      Math.ceil(e.minimum / h) >
        Math.min(maxBlocks, Math.floor(e.maximum / h)) ||
      locks.filter(Boolean).length * h > e.maximum
    )
      issues.push(
        e.name +
          " cannot meet hour limits with " +
          h +
          " h shifts and current availability.",
      );
    const hours = vars.map((v) => h + " " + v).join(" + ");
    costs.push(...vars.map((v) => h * e.wage + " " + v));
    constraints.push(hours + " >= " + e.minimum, hours + " <= " + e.maximum);
    if (p.fairness) {
      costs.push(p.fairness + " d" + i);
      constraints.push(
        hours + " - d" + i + " <= " + target,
        hours + " + d" + i + " >= " + target,
      );
    }
    return { vars, available, locks, qualified };
  });
  for (const j of blocks) {
    const possible = staff.filter(
      (e, i) => e.available[j] && !e.locks[j ^ 1] && p.team[i].maximum >= h,
    );
    if (possible.length < required[j])
      issues.push(
        label(j) +
          " needs " +
          (required[j] > 50 ? "over 50" : required[j]) +
          " people, " +
          possible.length +
          " available.",
      );
    if (!possible.some((e) => e.qualified))
      issues.push(
        label(j) + " needs a " + (p.skill || "qualified worker") + ".",
      );
    if (
      j % 2 &&
      required[j] + required[j - 1] >
        staff.filter((e) => e.available[j] || e.available[j - 1]).length
    )
      issues.push(
        "Day " +
          (1 + (j >> 1)) +
          " needs more distinct workers than available.",
      );
    constraints.push(
      staff.map((e) => e.vars[j]).join(" + ") + " >= " + required[j],
      staff
        .filter((e) => e.qualified)
        .map((e) => e.vars[j])
        .join(" + ") + " >= 1",
    );
  }
  const fail = (...messages: string[]) => ({
    ok: false,
    issues: messages,
    required,
  });
  if (issues.length) return fail(...issues);
  const lp = [
    "Minimize",
    " cost: " + costs.join(" + "),
    "Subject To",
    ...constraints.map((v, i) => " c" + i + ": " + v),
    "Binary",
    ...binary,
    "End",
  ].join("\n");
  const res = highs.solve(lp, {
    output_flag: false,
    time_limit: 4,
    mip_rel_gap: 0.001,
  });
  if (res.Status === "Infeasible")
    return fail(
      "Coverage and skills conflict with availability, hour limits, locks or rest. Add availability or reduce coverage.",
    );
  if (res.Status !== "Optimal")
    return fail(
      "The solver did not verify an optimal schedule within its limit. Try fewer locks or workers.",
    );
  const grid = staff.map((e) =>
    e.vars.map((v) => Math.round(res.Columns[v].Primal)),
  );
  const hours = grid.map((row) => h * sum(row));
  const assigned = blocks.map((j) => sum(grid.map((row) => row[j])));
  // Independently check the rounded assignments before showing or exporting them.
  for (const [i, row] of grid.entries()) {
    const e = staff[i];
    let end = -Infinity;
    if (hours[i] < p.team[i].minimum || hours[i] > p.team[i].maximum)
      issues.push("Hour limit violated.");
    for (const j of blocks) {
      if (
        ![0, 1].includes(row[j]) ||
        (e.locks[j] !== undefined && !!row[j] !== e.locks[j])
      )
        issues.push("Assignment lock violated.");
      if (!row[j]) continue;
      const start = (j >> 1) * 24 + (j % 2) * h;
      if (!e.available[j] || row[j ^ 1] || start - end < p.rest)
        issues.push("Availability or rest violated.");
      end = start + h;
    }
  }
  if (
    blocks.some(
      (j) =>
        assigned[j] < required[j] ||
        !staff.some((e, i) => e.qualified && grid[i][j]),
    )
  )
    issues.push("Uncovered shift.");
  if (issues.length) return fail(...issues);
  return {
    ok: true,
    required,
    assigned,
    hours,
    grid,
    cost: sum(hours.map((v, i) => v * p.team[i].wage)),
    optimal: true,
  };
}
