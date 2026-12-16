import { expect, test } from "@jest/globals";
import { Statistics } from "@src/client/responses/liveInformationResponse.js";
import { Logger } from "@src/log.js";
import { logViewLiveStatistics } from "@src/run/metrics.js";

const logSummaryTitle = (nextSummaryDelayMillis: number): string => {
  const titles: string[] = [];
  const noop = () => {};
  const logger: Logger = {
    debug: noop,
    log: noop,
    group: (title) => titles.push(title),
    annotateNotice: noop,
    annotateWarning: noop,
    annotateError: noop
  };
  const statistics: Statistics = {
    _type: "statistics",
    durationInSeconds: 64,
    maxConcurrentUsers: 1,
    totalNumberOfRequests: 64,
    meanRequestsPerSecond: 1,
    koPercentage: 0,
    children: []
  };
  logViewLiveStatistics(logger, statistics, nextSummaryDelayMillis);
  expect(titles).toHaveLength(1);
  return titles[0];
};

test("logViewLiveStatistics shows the next refresh delay in seconds", () => {
  expect(logSummaryTitle(5000)).toMatch(/, 1m 4s elapsed, next refresh in 5s$/);
});

test("logViewLiveStatistics shows the next refresh delay in minutes", () => {
  expect(logSummaryTitle(60000)).toMatch(/, 1m 4s elapsed, next refresh in 1m 0s$/);
});
