/**
 * Tests the built card in a real Home Assistant, as a user meets it: on a
 * dashboard, in the card picker, and in the editor.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { env } from "node:process";

import { type Browser, type Page, chromium, errors } from "playwright";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import hacs from "../../hacs.json" with { type: "json" };
import {
  DAYS_AHEAD,
  DAYS_BACK,
  REFRESH_HOURS,
  RETRY_MINUTES,
} from "../../src/config";
import {
  CARD_NAME,
  CARD_TAG,
  DEFAULT_TITLE,
  EDITOR_TEXT,
} from "../../src/constants";
import { HomeAssistant } from "./home-assistant";
import { KEFLAVIK, createModelAnswer } from "./model-answer";

const OLDEST = "oldest";
const { HOME_ASSISTANT_VERSION: chosenVersion } = env;
const VERSIONS = chosenVersion ? [chosenVersion] : [OLDEST, "stable"];

const CARD_FOLDER = "dist";
const FAILURE_FOLDER = ".vitest/home-assistant";
const DASHBOARD = "test-dashboard";
const OPEN_METEO = "api.open-meteo.com";

/** In the order of the editor. */
const DEFAULTS_OF_SLIDERS = [
  DAYS_BACK,
  DAYS_AHEAD,
  REFRESH_HOURS,
  RETRY_MINUTES,
].map((limits) => limits.default);

/** The first view has the card, and the second one is empty. */
const VIEWS = [
  {
    title: "Card",
    cards: [{ type: `custom:${CARD_TAG}`, location: KEFLAVIK }],
  },
  { title: "Empty", type: "sections", sections: [{ type: "grid", cards: [] }] },
];

const READ_DASHBOARD = { type: "lovelace/config", url_path: DASHBOARD };

async function createDashboard(home: HomeAssistant): Promise<void> {
  await home.send({
    type: "lovelace/resources/create",
    res_type: "module",
    url: `/local/${CARD_TAG}.js`,
  });
  await home.send({
    type: "lovelace/dashboards/create",
    url_path: DASHBOARD,
    title: "Test",
    mode: "storage",
  });
  await home.send({
    type: "lovelace/config/save",
    url_path: DASHBOARD,
    config: { views: VIEWS },
  });
}

/** Opens a page with invented weather, which cannot reach the internet. */
async function openPage(browser: Browser, home: HomeAssistant): Promise<Page> {
  const context = await browser.newContext({
    storageState: home.createStorageState(),
    // The service worker of Home Assistant would send requests past the route.
    serviceWorkers: "block",
    locale: "en-US",
    viewport: { width: 1280, height: 1000 },
  });
  await context.route(
    ({ origin }) => origin !== home.address,
    async (route) => {
      const { host } = new URL(route.request().url());
      if (host === OPEN_METEO) {
        await route.fulfill({
          json: createModelAnswer(new Date()),
          headers: { "Access-Control-Allow-Origin": "*" },
        });
      } else {
        await route.abort();
      }
    },
  );
  // The first page of a new Home Assistant is slow, above all on GitHub.
  context.setDefaultTimeout(60_000);
  return context.newPage();
}

describe.each(VERSIONS)("Home Assistant %s", (name) => {
  const version = name === OLDEST ? hacs.homeassistant : name;
  let home: HomeAssistant;
  let browser: Browser;
  let page: Page;

  /** Returns the path without the ending, for the picture next to the log. */
  async function saveLog(title: string): Promise<string> {
    const file = `${FAILURE_FOLDER}/${home.version}, ${title}`;
    await mkdir(FAILURE_FOLDER, { recursive: true });
    await writeFile(`${file}.log`, await home.readLog());
    return file;
  }

  beforeAll(async () => {
    home = await HomeAssistant.start(version, CARD_FOLDER);
    try {
      await createDashboard(home);
      browser = await chromium.launch({ channel: "msedge" });
    } catch (error) {
      // Without the log too, the error of the setup must show.
      await saveLog("start").catch(console.warn);
      throw error;
    }
  });

  afterAll(async () => {
    // The start can fail before there is a browser, or a Home Assistant.
    await (browser as Browser | undefined)?.close();
    await (home as HomeAssistant | undefined)?.stop();
  });

  beforeEach(async () => {
    page = await openPage(browser, home);
  });

  afterEach(async ({ task }) => {
    if (task.result?.state === "fail") {
      // The log first, because there is no picture without a page.
      const file = await saveLog(task.name);
      await page.screenshot({ path: `${file}.png` });
    }
    await page.context().close();
  });

  function day(amounts: string) {
    return page.getByRole("button", { name: amounts });
  }

  function readSliders() {
    return page
      .getByRole("slider")
      .evaluateAll((all) => all.map((slider) => Number(slider.ariaValueNow)));
  }

  /** Uses only controls of Home Assistant, which have no text of the card. */
  async function searchCardPicker(): Promise<void> {
    await page.goto(`${home.address}/${DASHBOARD}/1?edit=1`);
    await page.getByRole("button", { name: "Add card", exact: true }).click();
    await page.getByRole("tab", { name: "By card" }).click();
    await page.getByPlaceholder("Search cards").fill(CARD_NAME);
  }

  /** Tells whether the card is what breaks the card picker. */
  async function opensWithoutCard(): Promise<boolean> {
    await page.route(`**/${CARD_TAG}.js`, (route) => route.abort());
    try {
      await searchCardPicker();
      return true;
    } catch {
      return false;
    }
  }

  it("shows the weather on a dashboard", async () => {
    await page.goto(`${home.address}/${DASHBOARD}/0`);

    await day(
      "Rain: 12.0 mm. As snow: 12.0 cm. Snow: 0 cm. Temperature: high 8°C, low 8°C.",
    ).waitFor();
    await day(
      "Rain: 0 mm. Snow: 6.0 cm (estimated). As rain: 12.0 mm.",
    ).waitFor();
    await day("Rain: 12.0 mm forecast. As snow: 12.0 cm.").waitFor();
  });

  it("adds the card from the card picker, and changes it in the editor", async ({
    skip,
  }) => {
    const title = (text: string) =>
      page.getByRole("heading", { name: text, exact: true });

    try {
      await searchCardPicker();
    } catch (error) {
      const isTimeout = error instanceof errors.TimeoutError;
      // The controls of the oldest version never change.
      const isOldest = home.version === hacs.homeassistant;
      if (isOldest || !isTimeout || (await opensWithoutCard())) {
        throw error;
      }
      const note = `Could not reach the card picker of Home Assistant ${home.version}, so the test did not try the editor.`;
      // GitHub shows this at the run, and sends no mail.
      console.warn(`::warning::${note}`);
      skip(note);
    }
    // An element above the name takes the click.
    await page.getByText(CARD_NAME, { exact: true }).click({ force: true });
    await title(DEFAULT_TITLE).waitFor();
    await page
      .getByRole("button", { name: EDITOR_TEXT.labels.updates_section })
      .click();
    // Before 2026.11, the sliders do not show the defaults of a new card.
    await expect
      .poll(readSliders, { timeout: 30_000 })
      .toEqual(DEFAULTS_OF_SLIDERS);
    const { labels, units } = EDITOR_TEXT;
    // Without the labels of the card, the form shows "Weekly target unit".
    await page.getByText(labels.weekly_target_unit).waitFor();
    // The form asks for the target only after its unit.
    const target = page.getByRole("spinbutton", { name: labels.weekly_target });
    expect(await target.count()).toBe(0);
    const hoursBetweenUpdates = page.getByRole("slider").nth(2);
    await hoursBetweenUpdates.press("ArrowRight");
    await page
      .getByRole("button", { name: `${labels.units} ${units.auto}` })
      .waitFor();
    await page.getByRole("textbox", { name: "Title" }).fill("Garden");
    await title("Garden").waitFor();
    const save = page.getByRole("button", { name: "Save", exact: true });
    await save.click();
    await save.waitFor({ state: "hidden" });

    await page.goto(`${home.address}/${DASHBOARD}/1`);
    await title("Garden").waitFor();
    await day("Rain: 12.0 mm. As snow: 12.0 cm. Snow: 0 cm.").waitFor();
    expect(await title(DEFAULT_TITLE).count()).toBe(0);
    // Home Assistant keeps the options of a section next to the others.
    const card = { refresh_hours: REFRESH_HOURS.default + 1 };
    expect(await home.send(READ_DASHBOARD)).toMatchObject({
      views: [{}, { sections: [{ cards: [card] }] }],
    });
  });

  it("shows inches when Home Assistant does", async () => {
    const units = { unit_system: "us_customary" };
    await home.send({ type: "config/core/update", ...units });

    await page.goto(`${home.address}/${DASHBOARD}/0`);

    await day(
      "Rain: 0.47 in. As snow: 4.7 in. Snow: 0 in. Temperature: high 46°F, low 46°F.",
    ).waitFor();
  });
});
