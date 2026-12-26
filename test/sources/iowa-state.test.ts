/**
 * Tests how the card asks Iowa State for the water of the past days.
 */
import { describe, expect, it } from "vitest";

import { loadRadarWater } from "../../src/sources/iowa-state";
import {
  BUFFALO,
  answerRequests,
  json,
  requestedUrls,
  useAnswers,
} from "./answers";

/** The end of each address, which is the same place for all of them. */
const PLACE = "/42.94/-78.73/json";

function pathsOf(fetchMock: ReturnType<typeof answerRequests>): string[] {
  return requestedUrls(fetchMock).map(({ pathname }) =>
    pathname.replace("/iemre/", "").replace(PLACE, ""),
  );
}

useAnswers();

describe("loadRadarWater", () => {
  it("reads the past days and today, in millimeters", async () => {
    answerRequests(({ pathname }) =>
      pathname.includes("multiday")
        ? json({
            iemre_domain: "conus",
            data: [
              { date: "2026-12-23", mrms_precip_in: 0.1, daily_precip_in: 9 },
              { date: "2026-12-24", mrms_precip_in: 0, daily_precip_in: 9 },
              { date: "2026-12-25", mrms_precip_in: null, daily_precip_in: 9 },
            ],
          })
        : json({ data: [{ mrms_precip_in: 0.5, daily_precip_in: 9 }] }),
    );

    const water = await loadRadarWater(
      BUFFALO,
      new Date("2026-12-26T16:05:00Z"),
    );

    expect([...water]).toEqual([
      ["2026-12-23", 2.54],
      ["2026-12-24", 0],
      ["2026-12-26", 12.7],
    ]);
  });

  it("asks for today alone, because the longer answer leaves it out", async () => {
    const fetchMock = answerRequests(() => json({ data: [] }));

    await loadRadarWater(BUFFALO, new Date("2026-12-26T16:05:00Z"));

    expect(pathsOf(fetchMock)).toEqual([
      "daily/2026-12-26",
      "multiday/2026-11-25/2026-12-25",
    ]);
  });

  it("asks for each year alone, because the service cannot join them", async () => {
    const fetchMock = answerRequests(() => json({ data: [] }));

    await loadRadarWater(BUFFALO, new Date("2027-01-05T16:05:00Z"));

    expect(pathsOf(fetchMock)).toEqual([
      "daily/2027-01-05",
      "multiday/2026-12-05/2026-12-31",
      "multiday/2027-01-01/2027-01-04",
    ]);
  });

  it("asks for the past year alone on January 1", async () => {
    const fetchMock = answerRequests(() => json({ data: [] }));

    await loadRadarWater(BUFFALO, new Date("2027-01-01T16:05:00Z"));

    expect(pathsOf(fetchMock)).toEqual([
      "daily/2027-01-01",
      "multiday/2026-12-01/2026-12-31",
    ]);
  });

  it("does not ask for a day before it begins in Central time", async () => {
    const fetchMock = answerRequests(() => json({ data: [] }));

    // 0:30 on December 26 in Buffalo, but still December 25 in Iowa.
    await loadRadarWater(BUFFALO, new Date("2026-12-26T05:30:00Z"));

    expect(pathsOf(fetchMock)[0]).toBe("daily/2026-12-25");
  });

  it("fails when one of the requests fails", async () => {
    answerRequests(({ pathname }) =>
      pathname.includes("multiday") ? json({}, 429) : json({ data: [] }),
    );

    await expect(
      loadRadarWater(BUFFALO, new Date("2026-12-26T16:05:00Z")),
    ).rejects.toThrow("mesonet.agron.iastate.edu answered with the error 429.");
  });
});
