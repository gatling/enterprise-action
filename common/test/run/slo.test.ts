import { readFileSync } from "fs";
import path from "path";
import { expect, test } from "@jest/globals";
import { RunDetailsResponse } from "@src/client/responses/runInformationResponse.js";
import { formatNumber, isSloFailed, toSloResult } from "@src/run/slo.js";

// Same fixture and expected wording as the other CI plugins (gatling-enterprise-plugin-commons).
const runDetails: RunDetailsResponse = JSON.parse(
  readFileSync(path.join(process.cwd(), "test/resources/getRunWithSlos.json"), "utf8")
);
const slos = (runDetails.data._result?.slos ?? []).map(toSloResult);

test("maps every SLO", () => {
  expect(slos).toHaveLength(6);
});

test("whole-run SLO met shows its value", () => {
  expect(slos[0]).toStrictEqual({
    description: "All requests: max response time < 100 ms over the whole run",
    status: "met",
    warningOnly: false,
    outcome: "met with value 42 ms"
  });
});

test("SLO on minutes not met shows the met percent and the warning", () => {
  expect(slos[1]).toStrictEqual({
    description: "Request Checkout / Pay: error ratio <= 1.5% in 99% of the minutes",
    status: "notMet",
    warningOnly: true,
    outcome: "not met (met in 92.35% of the minutes) (warning only)"
  });
});

test("unknown types print raw and unresolved shows its error", () => {
  expect(slos[2].description).toBe("aNewScope: OK count between 1 and 2 aNewPeriod");
  expect(slos[2].status).toBe("unresolved");
  expect(slos[2].outcome).toBe("unresolved: No request matches the scope");
});

test("SLO on minutes without samples", () => {
  expect(slos[3].description).toBe("Group Search: p95 OK response time < 500 ms in every minute");
  expect(slos[3].outcome).toBe("met (no minute with samples)");
});

test("SLO not evaluated", () => {
  expect(slos[4].description).toBe(
    "Browser steps (name Login, group Auth / SSO): p95 duration >= 2 ms in 90% of the minutes"
  );
  expect(slos[4].status).toBe("notEvaluated");
  expect(slos[4].outcome).toBe("not evaluated");
  expect(isSloFailed(slos[4])).toBe(false);
});

test("SLO without result is unresolved", () => {
  expect(slos[5].description).toBe("Each group: mean CLS in 0.1, 0.25 over the whole run");
  expect(slos[5].status).toBe("unresolved");
  expect(slos[5].outcome).toBe("unresolved (warning only)");
  expect(isSloFailed(slos[5])).toBe(true);
});

test("numbers have 2 decimals at most, rounded half up", () => {
  expect(formatNumber(42)).toBe("42");
  expect(formatNumber(92.346)).toBe("92.35");
  expect(formatNumber(0.125)).toBe("0.13");
  expect(formatNumber(-1.005)).toBe("-1");
  expect(formatNumber(99.999)).toBe("100");
  expect(formatNumber(-0.001)).toBe("0");
});
