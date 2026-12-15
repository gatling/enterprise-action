export interface RunDetailsResponse {
  data: {
    _status: string;
    _outcome?: { successful: boolean };
    _result?: {
      assertions: Assertion[];
      // Optional: the servers before the SLO API do not send it.
      slos?: RunSlo[];
    };
  };
}

export interface Assertion {
  message: string;
  succeed: boolean;
  actualValue?: number;
}

// The SLO types are strings, not unions: a newer server can add scopes, measures, periods and statuses.

export interface RunSlo {
  slo: SloDefinition;
  /** Absent until the end of the run. */
  result?: SloOutcome;
}

export interface SloDefinition {
  scope: SloScope;
  measure: SloMeasure;
  condition: SloCondition;
  period: string;
  severity: string;
  /** The percentage of the minutes with samples that must meet the condition. */
  requiredPercent: number;
}

export interface SloScope {
  type: string;
  groups?: string[];
  name?: string;
  parts?: string[];
  page?: string;
  endpoint?: string;
  group?: string[];
}

export interface SloMeasure {
  type: string;
  stat?: SloStat;
  status?: string;
  vital?: string;
}

export interface SloStat {
  type: string;
  value?: number;
}

export interface SloCondition {
  type: string;
  value?: number;
  lowerBound?: number;
  upperBound?: number;
  inclusive?: boolean;
  elements?: number[];
}

export interface SloOutcome {
  status: string;
  paths: SloPathOutcome[];
  /** The reason why the SLO is unresolved. */
  error?: string;
  /** The lowest met percent of the paths. Absent when no path has samples. */
  metPercent?: number;
}

export interface SloPathOutcome {
  /** The value of the measure on the whole run, for a whole-run SLO. */
  actualValue?: number;
}
