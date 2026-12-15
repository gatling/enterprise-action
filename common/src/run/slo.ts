import {
  RunSlo,
  SloCondition,
  SloDefinition,
  SloMeasure,
  SloOutcome,
  SloScope,
  SloStat
} from "../client/responses/runInformationResponse.js";

/**
 * The SLOs of public API v2 in the wording of the dashboard, the same as the other CI plugins
 * (SloMapper in gatling-enterprise-plugin-commons). The symbols are ASCII: CI consoles can show the others incorrectly.
 * The scopes, measures, periods and statuses that a newer server adds print with their raw type name.
 */

export type SloStatus = "met" | "notMet" | "unresolved" | "notEvaluated";

export interface SloResult {
  /** The SLO, for example "All requests: mean response time < 100 ms over the whole run". */
  description: string;
  status: SloStatus;
  /** True when the SLO only warns: it does not fail the run. */
  warningOnly: boolean;
  /** The result in words, for example "not met (met in 92% of the minutes)". */
  outcome: string;
}

export const isSloFailed = (slo: SloResult): boolean => slo.status === "notMet" || slo.status === "unresolved";

export const toSloResult = (response: RunSlo): SloResult => {
  const slo = response.slo;
  const result = response.result;
  const warningOnly = slo.severity === "warn";
  const status = result !== undefined ? toStatus(result.status) : "unresolved";
  const outcome = formatOutcome(slo, result, status);
  return {
    description: formatSentence(slo),
    status,
    warningOnly,
    outcome: warningOnly ? `${outcome} (warning only)` : outcome
  };
};

const toStatus = (status: string): SloStatus => {
  switch (status) {
    case "met":
    case "notMet":
    case "notEvaluated":
      return status;
    default:
      return "unresolved";
  }
};

const formatOutcome = (slo: SloDefinition, result: SloOutcome | undefined, status: SloStatus): string => {
  switch (status) {
    case "met":
      return "met" + formatValue(slo, result!);
    case "notMet":
      return "not met" + formatValue(slo, result!);
    case "notEvaluated":
      return "not evaluated";
    default:
      return result?.error ? `unresolved: ${result.error}` : "unresolved";
  }
};

const formatValue = (slo: SloDefinition, result: SloOutcome): string => {
  if (slo.period === "wholeRun") {
    const actualValue = result.paths.length === 1 ? result.paths[0].actualValue : undefined;
    return actualValue !== undefined && actualValue !== null
      ? ` with value ${formatNumber(actualValue)}${formatUnit(slo.measure)}`
      : "";
  } else if (slo.period !== "everyMinute") {
    return "";
  } else if (result.metPercent !== undefined && result.metPercent !== null) {
    return ` (met in ${formatNumber(result.metPercent)}% of the minutes)`;
  } else {
    return " (no minute with samples)";
  }
};

/** 2 decimals at most, rounded half up (away from zero) like the dashboard. */
export const formatNumber = (value: number): string => {
  const rounded = (Math.sign(value) * Math.round(Math.abs(value) * 100)) / 100;
  return String(rounded === 0 ? 0 : rounded);
};

const formatSentence = (slo: SloDefinition): string => {
  const unit = formatUnit(slo.measure);
  return `${formatScope(slo.scope)}: ${formatMeasure(slo.measure)} ${formatCondition(slo.condition, unit)} ${formatPeriod(slo.period, slo.requiredPercent)}`;
};

const formatPath = (parts: string[] | undefined): string => (parts ?? []).join(" / ");

const formatBrowserFilter = (scope: SloScope): string => {
  const criteria: string[] = [];
  if (scope.name) {
    criteria.push(`name ${scope.name}`);
  }
  if (scope.page) {
    criteria.push(`page ${scope.page}`);
  }
  if (scope.endpoint) {
    criteria.push(`endpoint ${scope.endpoint}`);
  }
  if (scope.group) {
    criteria.push(`group ${formatPath(scope.group)}`);
  }
  return criteria.length === 0 ? "" : ` (${criteria.join(", ")})`;
};

const formatScope = (scope: SloScope): string => {
  switch (scope.type) {
    case "requests":
      return "All requests";
    case "forEachRequest":
      return "Each request";
    case "request":
      return `Request ${formatPath([...(scope.groups ?? []), scope.name ?? ""])}`;
    case "group":
      return `Group ${formatPath(scope.groups)}`;
    case "forEachGroup":
      return "Each group";
    case "requestOrGroup":
      return formatPath(scope.parts);
    case "browserSteps":
      return "Browser steps" + formatBrowserFilter(scope);
    case "browserWebVitals":
      return "Web vitals" + formatBrowserFilter(scope);
    case "browserApiCalls":
      return "API calls" + formatBrowserFilter(scope);
    default:
      return scope.type;
  }
};

const formatStat = (stat: SloStat | undefined): string => {
  if (stat === undefined) {
    return "";
  }
  switch (stat.type) {
    case "standardDeviation":
      return "standard deviation of";
    case "percentile":
      return `p${formatNumber(stat.value ?? 0)}`;
    default:
      return stat.type;
  }
};

const formatStatusPrefix = (status: string | undefined): string => {
  switch (status) {
    case "ok":
      return "OK ";
    case "ko":
      return "KO ";
    default:
      return "";
  }
};

const formatMeasure = (measure: SloMeasure): string => {
  switch (measure.type) {
    case "responseTime":
      return `${formatStat(measure.stat)} ${formatStatusPrefix(measure.status)}response time`;
    case "count":
      return `${formatStatusPrefix(measure.status)}count`;
    case "percent":
      return measure.status === "ko" ? "error ratio" : `${formatStatusPrefix(measure.status)}percentage`;
    case "meanPerSecond":
      return "mean count per second";
    case "duration":
      return `${formatStat(measure.stat)} duration`;
    case "activeTime":
      return `${formatStat(measure.stat)} active time`;
    case "vital":
      return `${formatStat(measure.stat)} ${(measure.vital ?? "").toUpperCase()}`;
    default:
      return measure.type;
  }
};

const formatUnit = (measure: SloMeasure): string => {
  switch (measure.type) {
    case "responseTime":
    case "duration":
    case "activeTime":
      return " ms";
    case "vital":
      return measure.vital === "cls" ? "" : " ms";
    case "percent":
      return "%";
    case "meanPerSecond":
      return "/s";
    default:
      return "";
  }
};

const formatCondition = (condition: SloCondition, unit: string): string => {
  const value = (n: number | undefined): string => formatNumber(n ?? 0) + unit;
  switch (condition.type) {
    case "lt":
      return `< ${value(condition.value)}`;
    case "lte":
      return `<= ${value(condition.value)}`;
    case "gt":
      return `> ${value(condition.value)}`;
    case "gte":
      return `>= ${value(condition.value)}`;
    case "is":
      return `= ${value(condition.value)}`;
    case "between":
      return `${condition.inclusive === true ? "between" : "strictly between"} ${value(condition.lowerBound)} and ${value(condition.upperBound)}`;
    case "in":
      return `in ${(condition.elements ?? []).map(value).join(", ")}`;
    default:
      return condition.type;
  }
};

const formatPeriod = (period: string, requiredPercent: number): string => {
  if (period === "wholeRun") {
    return "over the whole run";
  } else if (period !== "everyMinute") {
    return period;
  } else if (requiredPercent === 100) {
    return "in every minute";
  } else {
    return `in ${formatNumber(requiredPercent)}% of the minutes`;
  }
};
