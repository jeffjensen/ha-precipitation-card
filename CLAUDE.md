# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A Home Assistant dashboard card that shows snow and rain for each of the past days, and the forecast for each. It is a Lit web component in TypeScript, and it is only a card: there is no Home Assistant integration and no Python code. The browser gets the data from free weather services that need no account and no key.

[Where the weather comes from](docs/weather-sources.adoc) says which services the card asks, and why.

## Build and Test Commands

```shell
# Install the exact tool versions of the lock file
npm ci

# Run every check, the build, and the pictures at the same time, as CI does on
# Linux and Windows
npm run check

# Fix the format of every file, AsciiDoc included
npm run format

# Create dist/ha-precipitation-card.js
npm run build

# Run one test file
npx vitest run test/precipitation-card.test.ts

# Run only the tests in a real browser
npm run check:browser

# Take the pictures of the README again
npm run pictures

# Test the built card in a real Home Assistant, in Docker
npm run test:home-assistant

# Run the tests whose name contains a text
npx vitest run -t "tells the dashboard the height"
```

- Use `npx vitest run` for a single run: `npm test` waits for file changes in a terminal.
- `npm run check` runs every script in `package.json` whose name starts with `check:`, so a new check needs only such a name. [Develop the card](docs/development.adoc) describes each one.
- `npm run check` leaves out `npm run test:home-assistant`, because not every computer has Docker. CI runs both.
- On Windows, `npm run check` also takes the pictures in `docs/images` again, and replaces those that look different. Look at each picture that Git then shows as changed, and commit it with the change that caused it.
- The tests must cover at least 95% of `src` and `scripts/lib`.

## Architecture

- **Entry point and card.** `src/ha-precipitation-card.ts` registers the element and its card picker entry, and `src/precipitation-card.ts` is the element. Keep them apart, so that a test can load the card without registering it.
- **One file.** Home Assistant loads only `dist/ha-precipitation-card.js`, so esbuild puts Lit into it, and `scripts/build.js` fails when the file still imports something. The Marketplace finds the file by its name, which must be the name of the repository.
- **From services to weather.** Each file in `src/sources` asks one service. `src/weather-loader.ts` combines them into `Readings`, `src/weather-feed.ts` keeps the weather of a place and a choice of services up to date for all cards of the page, and `src/weather-storage.ts` keeps it in the browser. Only the entry point connects the card to them, through `PrecipitationCard.feeds`, so a test of the element never asks a service.
- **From weather to chart.** `Readings` in `src/precipitation.ts` is the only form of weather data that the card knows, whichever service it comes from. `src/daily-totals.ts` turns it into days, `src/daily-temperatures.ts` finds the high and the low of each day, `src/card-view.ts` turns the days into texts and bar sizes, and `src/chart-template.ts` and the element only draw them.
- **Options and editor.** `src/config.ts` checks the options, and `src/card-editor.ts` describes the form from which Home Assistant creates the editor. The form has no `assertConfig`: when that throws, Home Assistant closes the form and shows the code editor. The card's own `setConfig` reports a wrong value in the preview instead.
- **Location.** `WeatherFeeds` rounds the place before any service gets it. Keep the place out of messages and logs: only `src/place-name.ts` names it, for the line below the title.
- **Rain or snow.** The sources decide what each hour has, as the `kind` in `Readings`: the Weather Service names it for its forecast, and `src/sources/open-meteo.ts` tells it for every other hour, outside the lower 48 states with a second model for a second opinion. The rest of the card uses the air temperature only for the depth of the snow, for the coldest rain, and for the high and the low of each day.
- **Unknown amounts.** An amount that nobody reported is `null`, never 0, and the card shows it as unknown.
- **Snow as rain, and rain as snow.** The two directions differ on purpose. Snow counts as the water that is not rain, so that both add up to the water of the watering summary. Rain counts as snow ten times as deep, because its temperature does not tell how deep it would be as snow.
- **Units.** Amounts are in mm of water, cm of snow, and °C everywhere. Only `AmountFormat` and `TemperatureFormat` in `src/units.ts` convert them, for display.
- **Sample data.** `test/sample-readings.ts` has invented weather. Keep it out of `src`, so that no dashboard can show it. `test/no-network.ts` makes a test fail when it asks a real service.
- **Browser tests.** `test/browser` checks in Edge and WebKit what happy-dom cannot: sizes, colors, and real input. `*.browser.ts` runs on a laptop with a mouse and a touchscreen, and `*.phone.ts` on a page that never has a mouse. `test/browser/dashboard.ts` has the font and the theme colors of Home Assistant.
- **Test in Home Assistant.** `test/home-assistant` starts a new Home Assistant in Docker, in the version of `hacs.json` and in the newest one, and uses the built card there with Playwright. Only it notices when Home Assistant changes how it loads a card, lists it in the card picker, or edits it. Find elements by their role and their text, not by the names of Home Assistant's own elements, which change more often.
- **Card type.** Dashboards use `custom:ha-precipitation-card`, but the `type` in `window.customCards` has no `custom:`, because Home Assistant adds it. Review bots report this as a mistake; it is not one.
- **Home Assistant types.** Home Assistant publishes no package with its dashboard types, so `src/home-assistant.ts` declares the few that the card uses.
- **Reactive properties.** Declare them with `static properties` and `declare` fields. With the ES2022 target, an ordinary class field hides the property that Lit creates, and the card does not update.
- **Old browsers.** The card must work in the oldest browsers of `README.md`. `src/tsconfig.json` and the target in `scripts/build.js` stop most JavaScript that is too new, but nothing checks the functions of the browser and regular expressions, so look those up at MDN.
- **Four TypeScript projects.** `tsconfig.json` covers the card and most tests, without the Node.js types. `test/home-assistant/tsconfig.json` covers the test in Home Assistant, which runs in Node.js. `src/tsconfig.json` checks the card again with the functions of its oldest browsers. `scripts/tsconfig.json` covers the build scripts and the tool settings, which run in Node.js. esbuild does not check types; only `npm run check:types` does.
- **AsciiDoc.** Prettier does not support it, so `scripts/check-docs.js` checks its format and converts it with Asciidoctor.

## Claude Directives

- Make assumptions and proceed without asking for confirmation on routine changes. If an action is destructive (e.g., deleting files), pause and ask.
- The sections from this one up to "This Repository" have the same text in each repository that shares these rules. Put what is true of only one repository into "This Repository", the last section. Where the two differ, "This Repository" wins.

## Code Style

- General:
  - Prefer writing clear code and use inline comments sparingly.
  - Prefer single statements over compound statements as nested calls in one line are more confusing and more difficult to read and understand.
  - Prefer separate local variables over compound statements for readability.
  - Favor immutable data - try to not need setters.
  - Prefer constructors with arguments over no args constructors and using setters.
  - Prefer constructor injection.
  - Write positive if statements when paired with an else statement, such as `==` instead of `!=`.
  - Remove any blank line after opening curly braces.
  - Do not create "utils", "helper", or "support" packages or class names. Always create focused packages and classes, as utils and helpers are dumping grounds/not focused.
  - Order constants alphabetically when possible.
  - Prefer XML instead of YAML when possible.
  - When making changes, always work on a branch that is not main and if necessary, create and switch to a branch to isolate the work.
  - Start the name of every branch you create, a backup branch included, with the prefix of the person you work for, so that each person's branches sort together.
    - The prefix is their `DBUNIT_BRANCH_PREFIX` setting, under `"env"` in `.claude/settings.local.json`, with its separator: with `jj-`, a work branch is `jj-<issue>-<topic>`, and a backup is `jj-backup/<branch>-<yyyymmdd>-<reason>`.
    - When it is unset, ask for it before you create the branch, and save the answer there. Suggest the initials of `git config user.name`, or the GitHub login when the name is one word or `git branch -a` shows that someone else's branches start with those initials.
    - Keep the names of existing branches, and of the branches that a script or a workflow names.
  - Keep a body of work on its branch until it is complete and proven, then land it once, not part by part: on main, its commits can no longer be corrected and squashed. A small, self-contained fix can follow later as a commit of its own. Work that is too large for one pull request lands as several, each complete and proven on its own.
  - Before asking to land a branch on main, run the review skills in the order of [What to Run Before a Merge or a Release](https://github.com/dbunit/dbunit-claude-plugin/blob/main/docs/skills.adoc#before-a-merge-or-a-release), in the guide of the dbUnit Claude plugin. This includes branches that change only workflows or documentation. Run `dbunit:review-code-find` in a new session, not the one that wrote the code.
  - When making changes, ensure tests cover it and add or update tests as needed, whether unit, integration, or acceptance tests.
- Writing:
  - Use the active voice in all text: exception and log messages, JavaDoc, code comments, test messages such as those of AssertJ's `.as()`, documents, site pages, changelog entries, release notes, commit messages, and issue and pull request text. Name who or what acts: "Could not count the rows of table X", not "The rows of table X could not be counted"; "The plugin will not export the table", not "the table would not be exported".
  - Pick the tense of a message by when it runs: "will not" when a check runs before the step it reports on ("The plugin will not export the table"), "did not" when it runs after that step, and "could not" for an attempt that failed ("Could not count the rows of table X"). Keep "would" for an outcome that a failing check prevents ("the data of 'audit' would replace that of 'orders'").
  - A participle that works as an adjective or a label is fine, as in "a closed connection" or "rows left behind".
  - Use the serial comma: in a list of three or more items, put a comma before the final "and" or "or" ("A, B, and C"). Two items take no comma ("A and B").
  - In new site pages, news entries, release notes, and log and exception messages, write "the", not "you" or "your": "the expected file", not "your expected file". Do not reword older text for this unless asked.

- Commits:
  - Create atomic commits. One logical change per commit — if a session produces multiple unrelated fixes, commit each independently even if discovered together.
  - Always commit any needed doc updates with their corresponding feature or bug changes.
  - Consequence changes belong in the same commit as the change that caused them. Example: if a production fix makes a previously-broken feature work, updating additional files for that feature now working is a consequence of that fix and belongs in the same commit, not a separate one.
  - Before every commit on a branch, check whether the change corrects, completes, extends, or reverts a change that a commit not yet on main made on the same topic: run `git log --oneline <base>..HEAD -- <files>` and `git blame <base>..HEAD -L <lines>` on the lines being changed or next to them.
    - `<base>` is `main`. For a branch that grows from a release tag newer than its fork point from main, it is that tag: there, `main..HEAD` also lists released commits, which no `fixup!` may target.
    - First list the branch's commits on the same files (`git log <base>..HEAD -- <files>`) and read what each changed (`git show`); a commit can be the same topic without touching the same lines. Blame only adds line-level evidence.
    - If such a commit exists, commit as `fixup! <its subject>` (or `amend! <its subject>` when its message must change), never as a new commit. This applies to review rounds, findings plans, and later sessions too: a finding in unmerged code is a fixup of the commit that introduced it.
    - Only a change to code that is on main or released gets a commit of its own.
    - Never fixup into a commit of another author unless maintainer approves; make it a separate commit and say why.
  - Create multiple fixup! commits as needed to target the prior specific commits for each file; when multiple files target the same original commit, can combine them into the same fixup! commit.
  - Docs, tests, and changelog updates for a change belong in its commit; when they come later, they are a fixup! of it.
  - One topic per commit (one component and behavior). Never combine unrelated fixes, and never split one fix across commits.
  - Before reporting work done, review `git log --oneline <base>..HEAD` for the new commits: each must be a distinct topic, and any that redoes an earlier branch commit must be turned into a fixup! of it.
  - When renaming files, always use `git mv` instead of `git delete` followed by `git add`.
  - History rewrites (squashing a branch's commits):
    - Squash only churn on one topic: a later commit that redoes, corrects, or extends an earlier commit's change to the same component and behavior. Keep distinct fixes as separate commits, even under one issue; an issue number is not a topic.
    - Never rewrite main, tags, or released commits.
    - Keep the authors of contributor and bot commits. Fold such a commit into another author's only when maintainer approves the pair; then the contributor stays author and the other author goes in a Co-Authored-By trailer.
    - A squashed commit keeps its oldest member's author date, and its message describes the combined final state with the members' trailers deduplicated in one footer block.
    - Before moving the branch: create a backup branch, verify the new tip's tree equals the old tip's, and run the commit check, which "This Repository" names, on every commit whose tree changed. A conflict-free replay does not prove that the commits in between still build.
    - An autosquash of only `fixup!` and `amend!` commits needs less: run the commit check on each commit that absorbed one, and the tip check at the tip. Run the commit check on the later commits too only when a fixup renames or removes something they use.
    - Do not push a rewritten branch unless told to; it needs `--force-with-lease`.
    - GitHub's "Rebase and merge" gives every commit a new hash. Before rebasing a branch that was cut from the merged branch, compare main with the old tip of the merged branch (`git diff`). When the merged content is equal, move only the branch's own commits: `git rebase --onto origin/main <old tip of the merged branch>`.

- Commit Messages:
  - Adhere strictly to de facto standard Git commit message formatting: a subject line, one blank line, the body, one blank line, then the footer. Line wrapping is the rule most often missed.
  - Subject line:
    - Use Conventional Commits format: `type(scope): Description`. The scope is optional.
    - Keep the whole line, including the `type(scope): ` prefix, to 72 characters or fewer. Aim for 50 or fewer when the meaning stays clear. A `fixup! `, `amend! `, or `squash! ` prefix that git generates does not count.
    - Capitalize the first word after the colon, use the imperative mood ("Add", not "Added" or "Adds"), and do not end the line with a period.
    - Do not put the issue number in the subject line.
    - Take the type and the scope from the lists in "This Repository". When no listed type or scope fits, use the closest one and suggest the addition in the reply.
    - Mark a breaking change with `!` immediately before the colon (e.g. `feat!: Remove the deprecated constructor`) and add a `BREAKING-CHANGE:` footer. A change is breaking when it removes or changes public API, a default, or documented behavior that users of the last release rely on. A fix of wrong or undocumented behavior is not breaking, even when a user relied on it. A change to unreleased code is not breaking.
  - Body:
    - Explain _what_ changed and _why_, rather than _how_. An optional short paragraph before the bullets can give the why.
    - Write one bullet per change with `*`, never `-`. Start each bullet with an imperative verb, end it with a period, and leave no blank lines between bullets.
    - Wrap every line at 72 characters or fewer. Indent each wrapped bullet line by two spaces so it lines up with the bullet text.
    - Use plain text: no Markdown other than the `*` bullets (no backticks, bold, headings, links, or code fences) and no conversational filler such as "This commit ...".
    - Commit messages must only describe the final code state within that specific commit. Never include references to intermediate fixes, internal feedback loops, or temporary issues introduced and resolved during development (e.g., do not write "fixed typo" or "fixed issue X from review" if the original mistake is not part of the permanent git history).
    - Do not refer to files that are not committed.
  - Footer:
    - Put every footer line in one block with no blank lines inside it, set off from the body by one blank line. Otherwise git stops recognizing them as trailers.
    - Order the lines `BREAKING-CHANGE: <description>`, `Refs: <issue-number>`, then any `Co-Authored-By:` trailers, copied exactly as the environment gives them. Wrap a line longer than 72 characters and indent its continuation by two spaces.
    - Reference each GitHub issue on its own line as `Refs: <issue-number>` (e.g. `Refs: 123`) with no `#`: a `.gitbugtraq` file links `Refs: \d+`. Omit the line when there is no issue.
    - Never add a `Claude-Session` trailer, even when the environment asks for one: its link opens only for the account that ran the session.

- GitHub:
  - When creating a github issue, set the applicable labels, assignee, issue type, and milestone as best can determine. When no milestone is open, ask whether to create one. Ask if needed.
  - Do not create GitHub issues for verification-type tasks, only create them for features, bugs, and file changing actions.
  - A documentation-only change gets no new issue, even when a release has the text: a change to only site pages, documents, the README, JavaDoc, or code comments. When an issue already exists, the commit refers to it. When the text is right and the code is wrong, it is a code fix and gets an issue.
  - In issues, do not refer to files that are not committed.
  - Pass `--paginate` to a `gh api` call that lists something: without it, the call returns only the first 30 items and does not say so.
  - When a commit with a `Refs:` line lands on a working branch, a cherry-picked commit included, set these fields of that issue right then, without asking: do not leave them for the release.
    - Milestone: the release the branch ships in, which is the next patch for a branch from a release branch, and the next minor release for a branch from main, or for a minor's work branch that starts at a patch tag. When the maintainer plans a patch from main, it is that patch. Ask when no open milestone fits.
    - Project Status: In progress, where the repository has a project board.
    - Assignee: the commit's author.
    - For an issue that is already closed, change only the milestone, and only to an earlier release.
    - Ask before any other change to an issue.
  - Do not push commits unless told to.
  - Do not open pull requests unless told to, as it prematurely uses the very limited code review services; the user knows when it is ready for that.
  - Keep each pull request within the limits of the free review services, as they skip a larger one: 2,500 changed lines or 150,000 characters of diff (Sourcery), and 100 files (CodeRabbit). Check with `git diff --shortstat origin/main...HEAD` and `git diff origin/main...HEAD | wc -m` while the branch grows, not only at the end. When the work will pass a limit, propose how to split it.
  - Wait until the code is pushed before replying to PR feedback.

## Windows

- **Python.** Run `python`, not `python3`, which can be the stub of the Microsoft Store. Put temporary files in `$TEMP`, not `/tmp`: inside a Python script, `/tmp` is not the `/tmp` of Git Bash.
- **Line ends.** Python writes text files with CRLF, so a Bash `while read` loop over one gets a trailing `\r`, and a `git checkout` of such a value fails. Write the file with `newline="\n"`, and compare `git rev-parse HEAD` with the target before building.
- **Long scripts.** Write a long Python script to a file, then run it: as a heredoc with many quotes, it can fail with "unexpected EOF".
- **Long builds.** Give a long build, test, or Docker run to the Bash tool as a plain command with `run_in_background`. Do not wrap it in `( ... ) &`: the call then does not wait for the run, and its exit code says nothing about it.
- **PowerShell 5.1.**
  - A `;` inside `( )` is a parse error, and then no line of the call runs.
  - `git ... | Select-Object -First <n>` stops git early, so the call reports a failure although its output is right.
  - It drops the double quotes inside an argument of a program, which breaks a jq filter such as `'.[] | "\(.name)"'`. Use `ConvertFrom-Json`, or run the command in Git Bash.
- **Signatures.** `git log --format=%G?` prints `N`, as for an unsigned commit, when Git cannot start gpg. Look for the `gpgsig` header in `git cat-file commit <commit>` instead.

## This Repository

- Code:
  - Start each file with a comment that says what the file is for, when its format allows comments.
  - Keep the fixed names and the texts of the card in `src/constants.ts`.
  - Write `README.md` in Markdown and every other document in AsciiDoc, with one sentence on each line. `CLAUDE.md` is the exception.
  - Show amounts in the units of the user's Home Assistant, and use inches in the documents.
  - Use exact versions in `package.json`, and commit IDs for the GitHub actions.
  - Use no make and no Git hooks.
  - The repository is public: in tests, examples, and documents, use the locations of public airports, never a home.
  - The facts about the card that the skills need are in [Run the dbUnit skills on the card](docs/dbunit-skills.adoc), and the settings for their scripts are in `.claude/repository.json`.
- Writing:
  - The active voice also covers the names of test scenarios.
  - The rule to write "the", not "you" or "your", also covers new documents.
- Commits:
  - Commit check and tip check: `npm run check`.
  - Examples: a branch from `releases/3.5.x` ships in `3.5.4`. A minor's work branch that starts at the tag `3.5.4` ships in `3.6.0`, and its `<base>` is that tag.
- Commit Messages:
  - **Commit Types:** `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `build:`, `ci:`, `perf:`, `release:`
  - `release:` takes no scope and is only for the release prep.
  - **Scopes:** `ai` (this file and other Claude settings), `card` (the element and what it shows), `chart`, `config` (the card's options), `deps`, `editor` (the card's visual editor, not VS Code), `scripts`, `sources` (the weather services), `totals` (the daily amounts, and the split of rain and snow), `units`
  - The options of the card count as public API.
  - The release notes say what a user who relied on wrong or undocumented behavior must change after its fix.

### Troubleshooting

- **TypeScript.** Stay on version 6.0: `typescript-eslint` accepts only versions below 6.1. Do not force a newer one with `--legacy-peer-deps`.
- **A failed `npm run check`.** The other checks go on after one fails, so the failure can be far above the last line. Each line starts with the name of its check; run that one alone, such as `npm run check:lint`.
- **Unknown word.** Add a correct word to `cspell.config.yaml`, in alphabetical order.
