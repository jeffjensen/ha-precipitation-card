/**
 * Tests how the card finds the snow report of each day.
 */
import { describe, expect, it } from "vitest";

import { loadSnowReports } from "../../src/sources/snow-stations";
import {
  BUFFALO,
  answerRequests,
  json,
  requestedUrls,
  useAnswers,
} from "./answers";

const NOW = new Date("2026-12-26T16:05:00Z");
const DAYS = 32;

type Report = readonly [amount: string, hour: number];

const NONE: Report = ["M", -1];

/** A station with reports for the last days, up to December 26. */
function station(kmNorth: number, ...reports: readonly Report[]) {
  const missing = Array.from({ length: DAYS - reports.length }, () => NONE);
  const { latitude, longitude } = BUFFALO;
  return {
    meta: { ll: [longitude, latitude + kmNorth / 111.2] },
    data: [...missing, ...reports].map((report) => [report]),
  };
}

/** The same at a distance to the east, where a degree has only 81.4 km. */
function stationInEast(kmEast: number, ...reports: readonly Report[]) {
  const { latitude, longitude } = BUFFALO;
  const { data } = station(0, ...reports);
  return { meta: { ll: [longitude + kmEast / 81.4, latitude] }, data };
}

async function reportsOf(...stations: readonly unknown[]) {
  answerRequests(() => json({ data: stations }));
  const snowCm = await loadSnowReports(BUFFALO, NOW);
  return [...snowCm].sort(([a], [b]) => a.localeCompare(b));
}

useAnswers();

describe("loadSnowReports", () => {
  it("asks for the stations around the place", async () => {
    const fetchMock = answerRequests(() => json({ data: [] }));

    await expect(loadSnowReports(BUFFALO, NOW)).resolves.toEqual(new Map());

    const [url] = requestedUrls(fetchMock);
    expect(url?.origin).toBe("https://data.rcc-acis.org");
    expect(url?.pathname).toBe("/MultiStnData");
    expect(JSON.parse(url?.searchParams.get("params") ?? "")).toEqual({
      bbox: "-78.791,42.895,-78.669,42.985",
      sdate: "2026-11-25",
      edate: "2026-12-26",
      elems: [{ name: "snow", add: "t" }],
      meta: "ll",
    });
  });

  it("uses the date of a report that covers the day until midnight", async () => {
    const airport = station(0, ["7.3", 24], NONE);

    await expect(reportsOf(airport)).resolves.toEqual([
      ["2026-12-25", expect.closeTo(18.542)],
    ]);
  });

  it("counts a morning report for the day before", async () => {
    const volunteer = station(1, ["0.0", 7], ["1.0", 7]);

    await expect(reportsOf(volunteer)).resolves.toEqual([
      ["2026-12-24", 0],
      ["2026-12-25", 2.54],
    ]);
  });

  it("counts a report at noon for the day before, but not a later one", async () => {
    await expect(reportsOf(station(1, ["1.0", 12]))).resolves.toEqual([
      ["2026-12-25", 2.54],
    ]);
    await expect(reportsOf(station(1, ["1.0", 13]))).resolves.toEqual([
      ["2026-12-26", 2.54],
    ]);
  });

  it("uses the usual hour of the station when the service lost it", async () => {
    // The service forgets the hours of older reports, and writes 0.
    const morning = station(1, ["1.0", 0], NONE, ["0.0", 8], ["0.0", 8]);
    const evening = station(1, ["1.0", 0], NONE, ["0.0", 24], NONE);
    const unknown = station(1, ["1.0", 0], NONE, NONE, NONE);

    expect((await reportsOf(morning))[0]).toEqual(["2026-12-22", 2.54]);
    expect((await reportsOf(evening))[0]).toEqual(["2026-12-23", 2.54]);
    expect((await reportsOf(unknown))[0]).toEqual(["2026-12-22", 2.54]);
  });

  it.each([-1, 25])("does not use the hour %d of a report", async (hour) => {
    const morning = station(1, ["1.0", hour], NONE, ["0.0", 8], ["0.0", 8]);

    expect((await reportsOf(morning))[0]).toEqual(["2026-12-22", 2.54]);
  });

  it("uses for each day the nearest station that has a report", async () => {
    const far = station(4, ["3.0", 24], ["4.0", 24], NONE);
    const near = station(2, NONE, ["1.0", 24], NONE);

    await expect(reportsOf(far, near)).resolves.toEqual([
      ["2026-12-24", expect.closeTo(7.62)],
      ["2026-12-25", 2.54],
    ]);
  });

  it("leaves out stations that are too far away", async () => {
    await expect(reportsOf(station(6, ["3.0", 24]))).resolves.toEqual([]);
  });

  it("measures the distance to the east in kilometers", async () => {
    const near = stationInEast(4.5, ["1.0", 24]);
    const far = stationInEast(5.5, ["1.0", 24]);

    await expect(reportsOf(near)).resolves.toEqual([["2026-12-26", 2.54]]);
    await expect(reportsOf(far)).resolves.toEqual([]);
  });

  it("counts a trace as no snow", async () => {
    await expect(reportsOf(station(1, ["T", 24]))).resolves.toEqual([
      ["2026-12-26", 0],
    ]);
  });

  it.each(["M", "", "S", "1.5A", "A", "-1"])(
    "does not use the report %j",
    async (amount) => {
      await expect(reportsOf(station(1, [amount, 24]))).resolves.toEqual([]);
    },
  );

  it("fails when the service answers with an error text", async () => {
    // The service sends this with the HTTP status of a success.
    answerRequests(() => json({ error: "no data available" }));

    await expect(loadSnowReports(BUFFALO, NOW)).rejects.toThrow(
      "The answer has no list data.",
    );
  });
});
