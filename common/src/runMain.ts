import { apiClient } from "./client/apiClient.js";
import { Assertion } from "./client/responses/runInformationResponse.js";
import { Config } from "./config.js";
import { Logger } from "./log.js";
import { Output } from "./output.js";
import { FinishedRun, waitForRunEnd } from "./run/ongoing.js";
import { isSloFailed, SloResult } from "./run/slo.js";
import { StartedRun, startRun } from "./run/start.js";
import { StateStore } from "./state.js";
import { formatErrorMessage, console } from "./utils/index.js";

const { red, green, yellow, bright } = console;

export const runMain = async (output: Output, logger: Logger, config: Config, state: StateStore): Promise<void> => {
  try {
    // Do not re-run the main action when launched again later
    state.setFinished();

    const client = apiClient(config.api);

    const startedRun = await startRun(client, config);
    state.setRunning(startedRun.runId); // Run started, cleanup will be needed if interrupted now
    logStart(logger, config, startedRun);

    await output.set("run_id", startedRun.runId);
    await output.set("reports_url", startedRun.reportsUrl);

    if (config.waitForRunEnd) {
      const finishedRun = await waitForRunEnd(client, config, logger, startedRun);
      state.setFinished(); // Run finished, no cleanup needed
      // Public API v2 lists the assertions of a simulation both as assertions and as SLOs: log only the SLOs when the
      // run has some, so that the same checks do not show twice.
      if (finishedRun.slos.length > 0) {
        logSloResults(logger, finishedRun.slos);
      } else {
        logAssertionResults(logger, finishedRun.assertions);
      }
      logResult(logger, config, startedRun, finishedRun);

      await output.set("run_status_name", finishedRun.status);
      await output.set("run_assertions", finishedRun.assertions);
      await output.set("run_slos", finishedRun.slos);
    } else {
      state.setFinished(); // Not waiting for run end, no cleanup needed
    }
  } catch (error) {
    logger.annotateError(formatErrorMessage(error));
    process.exitCode = 1;
  }
};

const logStart = (logger: Logger, config: Config, startedRun: StartedRun): void => {
  logger.log(bright(`Started run ${startedRun.runId} for simulation ${config.run.simulationId}`));
  logger.annotateNotice(`Run reports will be available at ${startedRun.reportsUrl}`, "Gatling Enterprise reports");
  logger.log("");
};

const logAssertionResults = (logger: Logger, assertions: Assertion[]): void => {
  const assertionsCount = assertions.length;
  if (assertionsCount > 0) {
    logger.log("");
    logger.log(bright("Assertion results:"));
    for (const assertion of assertions) {
      if (assertion.succeed) {
        logger.log(green(`> ${assertion.message} succeeded with value ${assertion.actualValue}`));
      } else {
        logger.log(red(`> ${assertion.message} failed with value ${assertion.actualValue}`));
      }
    }

    const assertionErrorsCount = assertions.reduce((acc, assertion) => (assertion.succeed ? acc : acc + 1), 0);
    if (assertionErrorsCount > 0) {
      logger.annotateError(
        `${assertionErrorsCount} out of ${assertionsCount} assertions failed`,
        "Gatling assertion failures"
      );
    } else {
      logger.annotateNotice(`All ${assertionsCount} assertions passed successfully`, "Gatling assertions passed");
    }
  }
};

const logSloResults = (logger: Logger, slos: SloResult[]): void => {
  logger.log("");
  logger.log(bright("SLO results:"));
  for (const slo of slos) {
    const line = `> ${slo.description} ${slo.outcome}`;
    if (!isSloFailed(slo)) {
      logger.log(slo.status === "met" ? green(line) : line);
    } else if (slo.warningOnly) {
      logger.log(yellow(line));
    } else {
      logger.log(red(line));
    }
  }

  const failedCount = slos.filter((slo) => isSloFailed(slo) && !slo.warningOnly).length;
  const warnedCount = slos.filter((slo) => isSloFailed(slo) && slo.warningOnly).length;
  if (failedCount > 0) {
    logger.annotateError(`${failedCount} out of ${slos.length} SLOs failed`, "Gatling SLO failures");
  }
  if (warnedCount > 0) {
    logger.annotateWarning(`${warnedCount} out of ${slos.length} SLOs failed, warning only`, "Gatling SLO warnings");
  }
  if (failedCount === 0 && warnedCount === 0) {
    logger.annotateNotice(`No SLO failed out of ${slos.length}`, "Gatling SLOs passed");
  }
};

const logResult = (logger: Logger, config: Config, startedRun: StartedRun, finishedRun: FinishedRun) => {
  logger.log("");
  logger.log(bright("Simulation result:"));
  if (finishedRun.outcome.successful) {
    logger.log(green(`Run ${finishedRun.runId} finished with status ${finishedRun.status}`));
  } else {
    const errorMessage = `Run ${finishedRun.runId} failed with status ${finishedRun.status}`;
    logger.annotateError(errorMessage);
    if (config.failActionOnRunFailure) {
      process.exitCode = 1;
    }
  }

  logger.log("");
  logger.log(bright(`See the run reports at ${startedRun.reportsUrl}`));
};
