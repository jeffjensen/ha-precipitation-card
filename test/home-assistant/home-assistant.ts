/**
 * Runs a new Home Assistant in Docker, with the built card in its `www` folder.
 * Nothing of it stays on the computer except the image.
 */
import { execFile, spawn } from "node:child_process";
import { setTimeout as pause } from "node:timers/promises";
import { promisify } from "node:util";

const IMAGE = "ghcr.io/home-assistant/home-assistant";
const PORT = "8123/tcp";

/** The first start creates a database, which is slow on a busy computer. */
const START_TIMEOUT_MS = 240_000;

/** Without a limit, a command that gets no answer would wait forever. */
const ANSWER_TIMEOUT_MS = 120_000;

/** What the browser keeps in its local storage after a user signed in. */
interface SignIn {
  readonly access_token: string;
  readonly refresh_token: string;
  readonly expires_in: number;
}

type Command = Readonly<Record<string, unknown>> & { readonly type: string };

interface Message {
  readonly type: string;
  readonly success?: boolean;
  readonly result?: unknown;
  readonly error?: { readonly message: string };
}

const run = promisify(execFile);

/** Leaves out the warnings of the `docker` command, which are not the answer. */
async function docker(...words: readonly string[]): Promise<string> {
  const { stdout } = await run("docker", words);
  return stdout.trim();
}

/** Home Assistant writes its log to both outputs. */
async function readContainerLog(container: string): Promise<string> {
  const { stdout, stderr } = await run("docker", ["logs", container]);
  return (stdout + stderr).trim();
}

async function post<Answer>(
  url: string,
  body: Readonly<Record<string, unknown>> | URLSearchParams,
  accessToken?: string,
): Promise<Answer> {
  const isForm = body instanceof URLSearchParams;
  const headers = new Headers();
  if (!isForm) {
    headers.set("Content-Type", "application/json");
  }
  if (accessToken !== undefined) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }
  const answer = await fetch(url, {
    method: "POST",
    headers,
    body: isForm ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(ANSWER_TIMEOUT_MS),
  });
  if (!answer.ok) {
    throw new Error(`${url} answered with ${String(answer.status)}.`);
  }
  return (await answer.json()) as Answer;
}

/** Does what a new user does on the first pages of a new Home Assistant. */
async function createUser(address: string): Promise<SignIn> {
  const clientId = `${address}/`;
  const { auth_code: code } = await post<{ auth_code: string }>(
    `${address}/api/onboarding/users`,
    {
      client_id: clientId,
      name: "Test",
      username: "test",
      password: "only-for-this-container",
      language: "en",
    },
  );
  const signIn = await post<SignIn>(
    `${address}/auth/token`,
    new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: clientId,
    }),
  );
  const steps = {
    core_config: {},
    analytics: {},
    integration: { client_id: clientId, redirect_uri: clientId },
  };
  for (const [step, answers] of Object.entries(steps)) {
    const url = `${address}/api/onboarding/${step}`;
    await post(url, answers, signIn.access_token);
  }
  return signIn;
}

async function waitForAnswer(address: string): Promise<void> {
  const end = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < end) {
    try {
      const signal = AbortSignal.timeout(ANSWER_TIMEOUT_MS);
      const { ok } = await fetch(`${address}/api/onboarding`, { signal });
      if (ok) {
        return;
      }
    } catch {
      // The web server of Home Assistant has not started yet.
    }
    await pause(1000);
  }
  throw new Error("Home Assistant did not start in time.");
}

export class HomeAssistant {
  readonly address: string;
  /** The exact version, also for a tag such as `stable`. */
  readonly version: string;
  readonly #container: string;
  readonly #signIn: SignIn;

  private constructor(
    address: string,
    version: string,
    container: string,
    signIn: SignIn,
  ) {
    this.address = address;
    this.version = version;
    this.#container = container;
    this.#signIn = signIn;
  }

  /**
   * @param tag a tag of the image, such as `2026.11.0` or `stable`
   * @param cardFolder the folder with the built card. Home Assistant serves its
   *   files below `/local/`.
   */
  static async start(tag: string, cardFolder: string): Promise<HomeAssistant> {
    const publish = `127.0.0.1::${PORT}`;
    const image = `${IMAGE}:${tag}`;
    // `stable` is another version each month.
    await docker("pull", "--quiet", image);
    const label = '{{index .Config.Labels "io.hass.version"}}';
    const inspect = ["image", "inspect", "--format", label, image];
    const version = await docker(...inspect);
    const container = await docker("create", "--publish", publish, image);
    // After Ctrl+C, Vitest ends without the hooks that stop Home Assistant, and
    // does not wait for this command.
    process.once("SIGINT", () => {
      const words = ["rm", "--force", "--volumes", container];
      spawn("docker", words, { detached: true, stdio: "ignore" }).unref();
    });
    try {
      // Home Assistant serves the folder only when it is there at the start.
      await docker("cp", cardFolder, `${container}:/config/www`);
      await docker("start", container);
      const address = `http://${await docker("port", container, PORT)}`;
      await waitForAnswer(address);
      const signIn = await createUser(address);
      return new HomeAssistant(address, version, container, signIn);
    } catch (error) {
      // Without its log too, the container must go, and the error must show.
      const log = await readContainerLog(container).catch(String);
      await docker("rm", "--force", "--volumes", container);
      throw new Error(`Could not start Home Assistant ${version}:\n${log}`, {
        cause: error,
      });
    }
  }

  async stop(): Promise<void> {
    await docker("rm", "--force", "--volumes", this.#container);
  }

  readLog(): Promise<string> {
    return readContainerLog(this.#container);
  }

  /** The storage of a browser in which the user is signed in. */
  createStorageState() {
    const tokens = {
      ...this.#signIn,
      token_type: "Bearer",
      hassUrl: this.address,
      clientId: `${this.address}/`,
      expires: Date.now() + this.#signIn.expires_in * 1000,
    };
    const localStorage = [
      { name: "hassTokens", value: JSON.stringify(tokens) },
    ];
    return { cookies: [], origins: [{ origin: this.address, localStorage }] };
  }

  /** Sends a command as the frontend does, and returns the result. */
  async send(command: Command): Promise<unknown> {
    const socket = new WebSocket(
      `${this.address.replace("http", "ws")}/api/websocket`,
    );
    const { access_token: accessToken } = this.#signIn;
    const limit = AbortSignal.timeout(ANSWER_TIMEOUT_MS);
    try {
      return await new Promise((resolve, reject) => {
        limit.onabort = () => {
          reject(new Error(`${command.type} got no answer in time.`));
        };
        // The socket also closes after an error.
        socket.onclose = () => {
          reject(new Error("Home Assistant closed the connection."));
        };
        socket.onmessage = ({ data }: MessageEvent<string>) => {
          const message = JSON.parse(data) as Message;
          const { type, success, result, error } = message;
          if (type === "auth_required") {
            const auth = { type: "auth", access_token: accessToken };
            socket.send(JSON.stringify(auth));
          } else if (type === "auth_ok") {
            socket.send(JSON.stringify({ id: 1, ...command }));
          } else if (success === true) {
            resolve(result);
          } else {
            const cause = error?.message ?? type;
            reject(new Error(`${command.type} failed: ${cause}`));
          }
        };
      });
    } finally {
      socket.close();
    }
  }
}
