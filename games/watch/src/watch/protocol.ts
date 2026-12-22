import type { CastChapter } from '../shared/cast-chapter.ts';
import type { CastReply, CastRequest } from '../shared/cast-runtime.ts';
import type { TelemetryReply, TelemetryRequest } from '../shared/worker-telemetry.ts';
/** Messages between the Night Watch page and its worker. Every reply echoes the run's `gen`. */
import type { Input } from './sim/night.ts';
import type { Speed } from './sim/pace.ts';
import type { Passing } from './sim/passing.ts';
import type { PlaytestExport } from './sim/run.ts';
import type { Frame } from './sim/view.ts';
import type { PageInfo } from './store.ts';

export { WATCH_SCENARIO_VERSION } from './sim/run.ts';
export type { PageInfo } from './store.ts';

export type MainToWorker =
  | { type: 'fileSession' }
  | { type: 'cancelFileLoad' }
  | { type: 'loadFile'; text: string; gen: number }
  | CastRequest
  | TelemetryRequest
  | {
      type: 'init';
      castPreview?: boolean;
      castChapter?: CastChapter;
      seed: number;
      gen: number;
      scenarioVersion: number;
      startAtDusk?: boolean;
    }
  /** `sentAt` is `Date.now()`, so that ticks sent while a long season day was being lived can be passed over. */
  | { type: 'tick'; dtMs: number; sentAt?: number }
  /** Transport sequence only. It never enters the native Input or saved log. */
  | { type: 'input'; input: Input; requestId?: number }
  | { type: 'speed'; speed: Speed }
  | { type: 'hold'; on: boolean }
  /** Write the running page now (the tab is being hidden or closed). */
  | { type: 'save' }
  | { type: 'export'; requestId: number }
  /** List the saved pages (answered with `shelf`). */
  | { type: 'shelf' }
  /** Go straight to the thaw once it is reached, without the winter being shown day by day. */
  | { type: 'skipPassing' }
  /** Asks for a `pong`, to find out whether the worker still lives. */
  | { type: 'ping' }
  /** Open a chronicle at its running page, or take up a closed volume as a new chronicle, as a new run generation. */
  | {
      type: 'load';
      id: string;
      gen: number;
      /** The worker that had this page in play died or stopped answering, so many times in a row at this place. */
      lost?: { times: number; night: boolean };
    };

// Frames and passing stages share one ordered stream per worker generation.
export type FrameUpdate = Omit<Frame, 'album'> & { album?: Frame['album'] };

export type WorkerReply =
  | { type: 'fileLoaded'; ok: boolean; error?: string; seed?: number }
  | CastReply
  | TelemetryReply
  /** Last input processed by this worker, including refusals; not simulation acceptance. */
  | { type: 'frame'; frame: FrameUpdate; speed: Speed; inputAck?: number }
  | { type: 'exported'; requestId: number; data: PlaytestExport }
  /** The saved pages, newest first ([] without storage), whether this run's saves are being kept, and
   *  whether an earlier version left a chronicle here that this one cannot open. */
  | { type: 'shelf'; pages: PageInfo[]; saving: boolean; current: string; old?: true }
  /** A load finished: `ok` false if the page was gone or unreadable (the old run goes on). */
  | {
      type: 'loaded';
      ok: boolean;
      id: string;
      seed?: number;
      error?: string;
    }
  /** A fault was got past by going back. The text says so to the player. */
  | { type: 'returned'; text: string }
  | { type: 'pong' }
  /** The day between two watches, or the rest of the winter, as it is being lived. The page stays the dawn's. */
  | { type: 'passing'; passing: Omit<Passing, 'frame'> & { frame: FrameUpdate } }
  | { type: 'error'; message: string };

export type WorkerToMain = WorkerReply & { gen: number };
