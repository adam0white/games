/**
 * Watch UI: where and when in the top bar, drawn state above the scene, one scrolling sheet,
 * and frequent actions at its foot. The title owns save navigation. The menu holds reading,
 * hopes and feedback. Presentation pacing does not change simulation rules or replay inputs.
 */

import { phoneStage } from '@adam0white/lab-kit';
import {
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { homePlay } from '../../../../../experiments/kit/home.js';
import { CastLifeNote, CastStartGate } from '../../shared/CastMenu.tsx';
import { checkpointCast, fileSession, readGameFile, selectCast } from '../../shared/cast-runtime.ts';
import { Decoration } from '../../shared/Decoration.tsx';
import { useWakeLock } from '../../shared/fullscreen.tsx';
import { LabNotice } from '../../shared/LabNotice.tsx';
import { gameLabs } from '../../shared/lab.tsx';
import { fileError as gameFileError, playerError } from '../../shared/player-error.ts';
import { downloadJson } from '../../shared/playtest.ts';
import { settingWords } from '../../shared/setting-words.ts';
import type { PageInfo } from '../protocol.ts';
import { type PostId, postSection, SECTIONS, type SectionId, type WatcherId } from '../sim/config.ts';
import { grainCount, sackWords } from '../sim/grain.ts';
import { WATCH_OLD_SAVE } from '../sim/hf4.ts';
import type { Moment } from '../sim/moments.ts';
import type { Speed } from '../sim/pace.ts';
import type { Passing } from '../sim/passing.ts';
import type { Press } from '../sim/state.ts';
import { TALKS_PER_DAY, type Topic } from '../sim/talk.ts';
import type { Frame, FrameVillager, FrameWatcher } from '../sim/view.ts';
import { AlbumContext, AlbumLink, AlbumPage, albumLanguage, Face } from './Album.tsx';
import { Chronicle, HopesSheet, Shelf } from './chronicle.tsx';
import { FeedbackScreen, RecordingPreference } from './exporting.tsx';
import { Icon } from './icons.tsx';
import { MapCanvas } from './MapCanvas.tsx';
import type { Hit } from './map.ts';
import { groupedUnavailable, nightActKey, retainedNightActs } from './night-requests.ts';
import { PictureSettings, usePictureSettings } from './PictureSettings.tsx';
import {
  ChronicleStrip,
  ClosedPage,
  FairPage,
  FallenPage,
  FarewellPage,
  SeasonPanel,
  ThawPage,
  yearWords,
} from './pages.tsx';
import { Granary, Impressions, Pips, Rope, ropeCondition, WinterProgress } from './parts.tsx';
import { PageActions, PageCommitContext } from './SheetActions.tsx';
import type { AdapterOptions } from './scene/adapter.ts';
import type { SceneHandle } from './scene/scene.ts';
import type { SceneHit } from './scene/types.ts';
import { WatchScene } from './scene/WatchScene.tsx';
import { daysGone, OPEN_DAYS } from './season-wait.ts';
import { RUNNING, useWatch, type Watch, type WatchActions } from './useWatch.ts';
import {
  awayWords,
  clockWords,
  controlledWatchesLeft,
  dawnOutcome,
  daylightWords,
  hourWords,
  PRESS_WORDS,
  pageWhen,
  ropeWords,
  rosterMark,
  tickerLines,
  watchWords,
} from './words.ts';

const SPEEDS = ['Slow', 'Steady', 'Fast'] as const;
const SPEED_IDS: Speed[] = ['tactical', 'watch', 'days'];

const SEASON_PHASES = new Set<Frame['phase']>(['spring', 'summer', 'autumn']);
const SCENE_PHASES = new Set<Frame['phase']>([
  'goal',
  'dusk',
  'night',
  'dawn',
  'thaw',
  'spring',
  'summer',
  'autumn',
]);

/** The top bar's line: the date, and the hour on winter nights. */
export function headerLine(f: Frame): string {
  if (f.phase === 'goal') return 'Before the first night';
  if (f.phase === 'dusk' || f.phase === 'dawn')
    return `${f.phase === 'dusk' ? 'Dusk' : 'Dawn'} · night ${f.winter?.night ?? ''}`;
  if (f.phase === 'night') return `Night ${f.winter?.night ?? ''} · ${hourWords(f.clock, f.phase)}`;
  return f.date;
}

/** The top bar's line while a day, or the rest of the winter, passes. */
export function passingHeader(p: Passing): string {
  return p.kind === 'winter'
    ? 'The rest of the winter'
    : `The day after night ${p.frame.winter?.night ?? ''}`;
}

const PRESSES: Press[] = ['ask', 'urge', 'insist'];

const nameIn = (f: Frame, id: WatcherId) => f.watchers.find((w) => w.id === id)?.name ?? '';
const sectionName = (id: SectionId) => SECTIONS.find((s) => s.id === id)?.name ?? '';
/** "a", "a and b", "a, b and c". */
const listWords = (xs: string[]) =>
  xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;
/** "the Gate", "the East wall". */
const theSectionName = (id: SectionId) =>
  id === 'gate' ? 'the Gate' : `the ${sectionName(id).toLowerCase()}`;

/** The post `who` is posted to in a section, else the first post there nobody is posted to. */
function freePost(f: Frame, section: SectionId, who: WatcherId): PostId | null {
  const sec = f.sections.find((s) => s.id === section);
  if (!sec) return null;
  const mine = sec.posts.find((p) => p.posted === who);
  if (mine) return mine.id;
  return sec.posts.find((p) => p.posted === null)?.id ?? null;
}

type Detail = 'grain' | { person: WatcherId };

export function App() {
  const [fileError, setFileError] = useState<string | null>(null);
  const fileRead = useRef(0);
  const {
    frame,
    runIdentity,
    inputPending,
    speed,
    error,
    seed,
    shelf,
    saving,
    current,
    oldVillage,
    passing,
    returned,
    clearReturned,
    actions,
  } = useWatch();
  const light = useMemo(() => (passing ? passingLight(passing) : undefined), [passing]);
  const [selected, setSelectedState] = useState<WatcherId | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const picture = usePictureSettings();
  const scene = useRef<SceneHandle | null>(null);
  // UI intent, not simulation acceptance. A frame may include a refusal or precede a queued reversal.
  // An unchanged local pick is safe to deduplicate; frame equality alone is unsafe with input pending.
  type PressPick = {
    frame: Frame;
    who: WatcherId;
    post: PostId | null;
    press: Press;
    current: string;
    seed: number;
    runIdentity: number;
  };
  const [pressPick, setPressPick] = useState<PressPick | null>(null);
  const latestPress = useRef<PressPick | null>(null);
  const [pageCommit, setPageCommit] = useState<HTMLElement | null>(null);
  const [albumStart, openAlbum] = useState<number | string | null>(() =>
    new URLSearchParams(globalThis.location?.search).get('album') === '1' ? 0 : null,
  );
  const [lang] = useState(albumLanguage);
  // The once-only recording notice waits while a direct album link is open, then stays mounted for the visit.
  const [noticeHeld, holdNotice] = useState(albumStart !== null);
  const [menu, setMenu] = useState(false);
  const cancelFileSelection = useCallback(() => {
    if (!fileSession) return;
    fileRead.current++;
    actions.cancelFileLoad();
  }, [actions]);
  const closeFileMenu = useCallback(() => {
    cancelFileSelection();
    setMenu(false);
  }, [cancelFileSelection]);

  const [info, setInfo] = useState(false);
  const [title, setTitle] = useState(false);
  const [feedback, setFeedback] = useState(false);
  const [helper, setHelper] = useState(false);
  const [guide, setGuide] = useState(true);
  const [guideReplay, setGuideReplay] = useState(false);
  const [mapAsked, setMapAsked] = useState<{ who: WatcherId; section: SectionId; frame: Frame } | null>(null);
  const stage = useRef<HTMLElement>(null);
  const postingOrigin = useRef<WatcherId | null>(null);
  const stageController = useRef<ReturnType<typeof phoneStage> | null>(null);
  const menuOrigin = useRef<HTMLElement | null>(null);

  const setSelected = useCallback((w: WatcherId | null) => {
    if (w) postingOrigin.current = w;
    setSelectedState(w);
    setPressPick(null);
    latestPress.current = null;
    if (!w)
      requestAnimationFrame(() => {
        const origin =
          document.querySelector<HTMLElement>(
            `.phase-dusk .w-person-${postingOrigin.current}, .w-night-roster .w-person-${postingOrigin.current}`,
          ) ?? document.querySelector<HTMLElement>('.w-night-roster button');
        origin?.focus();
      });
  }, []);

  const hasFrame = frame !== null;
  const pressContext = useRef({ current, seed, error, hasFrame, runIdentity });
  useEffect(() => {
    const before = pressContext.current;
    if (
      before.current === current &&
      before.seed === seed &&
      before.error === error &&
      before.hasFrame === hasFrame &&
      before.runIdentity === runIdentity
    )
      return;
    pressContext.current = { current, seed, error, hasFrame, runIdentity };
    setSelectedState(null);
    setDetail(null);
    setPressPick(null);
    latestPress.current = null;
  }, [current, seed, error, hasFrame, runIdentity]);

  useEffect(() => {
    if (selected) stage.current?.querySelector<HTMLButtonElement>('.w-order-back, .w-account-close')?.focus();
  }, [selected]);

  // A death is told once, on a page of its own. Opening a dawn tells again what happened since its night began.
  const told = useRef({ run: -1, count: 0 });
  const [, setToldAgain] = useState(0);
  const now = (frame?.phase === 'dawn' ? passing?.frame : null) ?? frame;
  if (now && !title && now.phase !== 'goal') {
    const before =
      now.phase === 'dawn' ? now.farewells.filter((f) => f.minute < now.nightStart) : now.farewells;
    if (told.current.run !== runIdentity) told.current = { run: runIdentity, count: before.length };
    told.current.count = Math.min(told.current.count, now.farewells.length);
  }
  const farewell = (!title && now?.farewells[told.current.count]) || null;

  const phase = frame?.phase;
  // A pause belongs to this night or this stretch of open seasons in the current run.
  const pauseKey =
    phase === 'night'
      ? `${runIdentity}:night:${frame?.nightStart}`
      : phase && SEASON_PHASES.has(phase)
        ? `${runIdentity}:seasons`
        : '';
  const [restingIn, setRestingIn] = useState('');
  const resting = pauseKey !== '' && restingIn === pauseKey;
  const held =
    albumStart !== null ||
    menu ||
    info ||
    title ||
    feedback ||
    detail !== null ||
    farewell !== null ||
    resting;

  useEffect(() => {
    actions.hold(held);
  }, [held, actions]);

  const previousPhase = useRef(phase);
  const ready = frame !== null;
  useEffect(() => {
    if (!ready || !stage.current) return;
    const root = stage.current;
    const controller = phoneStage(root, {
      observeOnly: true,
      onSceneRect: () => {
        root.dataset.reflow = String(
          Math.max(
            parseFloat(getComputedStyle(root).fontSize),
            parseFloat(getComputedStyle(document.documentElement).fontSize),
          ) > 24,
        );
      },
    });
    stageController.current = controller;
    return () => {
      stageController.current = null;
      controller.destroy();
    };
  }, [ready]);
  useEffect(() => {
    const back = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector(':popover-open, dialog[open]')) return;
      if (menu) closeFileMenu();
      else if (selected) setSelected(null);
    };
    window.addEventListener('keydown', back);
    return () => window.removeEventListener('keydown', back);
  }, [menu, selected, setSelected, closeFileMenu]);
  useEffect(() => {
    if (menu) stage.current?.querySelector<HTMLButtonElement>('.w-menu .w-x')?.focus();
    else menuOrigin.current?.focus();
  }, [menu]);
  const labScreen = !phase ? null : phase === 'goal' ? 'title' : phase === 'fallen' ? 'ending' : 'play';
  useEffect(() => {
    if (!labScreen) return;
    gameLabs.watch.screen(labScreen);
    if (labScreen === 'play') {
      gameLabs.watch.milestone('run started');
      if (!fileSession) homePlay('watch', Date.now());
    }
    if (labScreen === 'ending') gameLabs.watch.milestone('ending reached');
  }, [labScreen]);
  useEffect(() => {
    if (phase === 'night' && previousPhase.current !== 'night') setSelectedState(null);
    previousPhase.current = phase;
    if (phase !== 'dusk' && phase !== 'night' && phase !== 'goal') {
      setSelectedState(null);
      setPressPick(null);
    }
  }, [phase]);

  // Keep the screen awake only while the clock runs (dusk, night, the open seasons), chronicle closed.
  useWakeLock(frame !== null && RUNNING.has(frame.phase) && !menu && albumStart === null);

  const fileControls = fileSession ? (
    <section aria-label="Game file">
      <button type="button" onClick={() => setFeedback(true)}>
        Feedback
      </button>
      <RecordingPreference />
      {menu && <PictureSettings {...picture} />}
      {menu && <AlbumLink />}
      {!frame && feedback && <FeedbackScreen actions={actions} onBack={() => setFeedback(false)} />}
      <p>
        Download your game file before closing this tab. If Recording is on, the game sends a copy of the run
        to the lab.
      </p>
      <label>
        Open a game file{' '}
        <input
          type="file"
          accept="application/json,.json"
          ref={(input) => {
            if (!input) return;
            const cancel = () => {
              cancelFileSelection();
              setFileError(null);
            };
            input.addEventListener('cancel', cancel);
            return () => input.removeEventListener('cancel', cancel);
          }}
          onChange={(event) => {
            cancelFileSelection();
            const request = fileRead.current;
            setFileError(null);
            const file = event.target.files?.[0];
            if (!file) return;
            void readGameFile(file)
              .then((text) => {
                if (request !== fileRead.current) return;
                setFileError(null);
                actions.loadFile(text);
              })
              .catch((error) => {
                if (request === fileRead.current) setFileError(gameFileError(error));
              });
            event.target.value = '';
          }}
        />
      </label>
      {frame && (
        <button
          type="button"
          onClick={() => {
            void actions
              .exportRun()
              .then((data) => downloadJson('watch.playtest.json', data))
              .catch((error) => setFileError(gameFileError(error)));
          }}
        >
          Download complete game file
        </button>
      )}
      {frame?.phase === 'goal' && (
        <button type="button" onClick={() => actions.input({ k: 'start' })}>
          Go up to the wall
        </button>
      )}
      {(fileError || error) && (
        <p role="alert">
          {String(fileError || error).includes(WATCH_OLD_SAVE)
            ? WATCH_OLD_SAVE
            : gameFileError(fileError || error)}
        </p>
      )}
    </section>
  ) : null;
  if (fileSession && !frame) return <main>{fileControls}</main>;
  if (error && !fileSession)
    return (
      <StoppedPage error={error} current={current} shelf={shelf} actions={actions}>
        <button type="button" className="w-secondary" onClick={() => setFeedback(true)}>
          Feedback
        </button>
        <a href="https://pocketpicnic.party/?who=story">All games</a>
        {feedback && <FeedbackScreen actions={actions} onBack={() => setFeedback(false)} />}
      </StoppedPage>
    );
  if (!frame) {
    return (
      <div className="watch watch-loading">
        {!fileSession && <CastStartGate game="watch" />}
        <p>Lighting the lantern…</p>
      </div>
    );
  }

  const selectedWatcher = frame.watchers.find((w) => w.id === selected);
  const isCurrentPick = (pick: PressPick | null): pick is PressPick =>
    pick !== null &&
    (pick.frame === frame || pick.post === null) &&
    pick.who === selected &&
    pick.post === selectedWatcher?.posted &&
    pick.current === current &&
    pick.seed === seed &&
    pick.runIdentity === runIdentity;
  const pressFor = (): Press =>
    isCurrentPick(pressPick) ? pressPick.press : (selectedWatcher?.press ?? 'ask');
  const requestInput: WatchActions['input'] = (input) => {
    if (scene.current) {
      if (input.k === 'post') {
        const wall = input.post ? postSection(input.post) : frame.lit;
        scene.current.event('call', wall, input.watcher);
      } else if (input.k === 'local-warning' || input.k === 'relieve' || input.k === 'help') {
        const wall = frame.watchers.find((w) => w.id === input.who)?.section ?? null;
        scene.current.event('call', wall, input.k === 'local-warning' ? input.who : input.by);
      }
    }
    actions.input(input);
  };
  const setPressure = (press: Press) => {
    if (!selectedWatcher) return;
    const previousPick = latestPress.current;
    const hasPick = isCurrentPick(previousPick);
    const previous = hasPick ? previousPick.press : selectedWatcher.press;
    const pick = {
      frame,
      who: selectedWatcher.id,
      post: selectedWatcher.posted,
      press,
      current,
      seed,
      runIdentity,
    };
    latestPress.current = pick;
    setPressPick(pick);
    if (
      selectedWatcher.posted &&
      (previous !== press || (!hasPick && inputPending) || selectedWatcher.duskRest?.active)
    )
      requestInput({ k: 'post', watcher: selectedWatcher.id, post: selectedWatcher.posted, press });
  };
  const post = (who: WatcherId, at: PostId | null) => {
    const watcher = frame.watchers.find((w) => w.id === who);
    const previous = isCurrentPick(latestPress.current) ? latestPress.current.press : watcher?.press;
    if (
      !watcher ||
      watcher.posted !== at ||
      previous !== pressFor() ||
      inputPending ||
      watcher.duskRest?.active
    ) {
      requestInput({ k: 'post', watcher: who, post: at, press: pressFor() });
    }
    setSelected(null);
  };

  const onHit = (hit: Hit) => {
    if (!hit) return;
    if (frame.phase === 'night') {
      if (hit.kind === 'watcher') {
        setSelected(hit.watcher);
        return;
      }
      if (hit.kind === 'post') {
        const at = frame.sections.flatMap((s) => s.posts).find((p) => p.id === hit.post);
        const who = at?.watchers[0] ?? at?.posted;
        if (who) {
          setSelected(who);
          return;
        }
      }
      setSelectedState(null);
      const section = hit.kind === 'section' ? hit.section : postSection(hit.post as PostId);
      actions.input({ k: 'lantern', section });
      return;
    }
    if (frame.phase !== 'dusk' || hit.kind === 'watcher') return;
    if (hit.kind === 'post') {
      const p = frame.sections.flatMap((s) => s.posts).find((x) => x.id === hit.post);
      const occupant = p?.posted ?? p?.watcher ?? null;
      if (selected) {
        const section = postSection(hit.post as PostId);
        if (occupant && occupant !== selected) {
          const at = freePost(frame, section, selected);
          if (!at) return;
          setMapAsked({ who: selected, section, frame });
          post(selected, at);
          return;
        }
        setMapAsked({ who: selected, section, frame });
        post(selected, hit.post as PostId);
      } else if (occupant) setSelected(occupant);
      else actions.input({ k: 'lantern', section: postSection(hit.post as PostId) });
      return;
    }
    if (selected) {
      const at = freePost(frame, hit.section, selected);
      if (at) {
        setMapAsked({ who: selected, section: hit.section, frame });
        post(selected, at);
      }
    } else actions.input({ k: 'lantern', section: hit.section });
  };

  const showingTitle = !fileSession && (title || frame.phase === 'goal');
  // In the open seasons a day takes as long as it takes to work out, so a speed would change nothing there.
  const showSpeed = !showingTitle && frame.phase === 'night';
  const passes = !showingTitle && frame.phase === 'dawn' ? (passing ?? null) : null;
  const displayFrame = showingTitle ? { ...frame, phase: 'goal' as const } : frame;
  const showPicture = picture.look !== 'off' && SCENE_PHASES.has(displayFrame.phase);
  const detailPerson =
    detail && detail !== 'grain' ? frame.villagers.find((person) => person.id === detail.person) : undefined;
  const onSceneHit = (hit: SceneHit) => {
    if (!hit) return;
    if (hit.kind === 'person') {
      const watcher = frame.watchers.find((w) => w.id === hit.id);
      if (watcher && (frame.phase === 'dusk' || frame.phase === 'night')) setSelected(watcher.id);
      else {
        const person = frame.villagers.find((v) => v.id === hit.id);
        if (person) setDetail({ person: person.id });
      }
    } else if (hit.kind === 'store') {
      setDetail('grain');
    } else if (hit.kind === 'slot') {
      const post = frame.sections.find((s) => s.id === hit.wall)?.posts[hit.slot];
      if (post) onHit({ kind: 'post', post: post.id });
    } else if (hit.kind === 'wall' || hit.kind === 'house') {
      onHit({ kind: 'section', section: hit.wall });
    }
  };
  const watch = (
    <div
      className={`watch phase-${displayFrame.phase}${frame.slowed ? ' is-slowed' : ''}${showPicture ? ' has-scene' : ''}`}
    >
      {albumStart !== null && (
        <AlbumPage
          start={albumStart}
          onClose={() => {
            openAlbum(null);
            holdNotice(false);
          }}
        />
      )}
      {fileControls}
      {fileSession && menu && (
        <button type="button" onClick={closeFileMenu}>
          Resume
        </button>
      )}
      {!fileSession && <CastStartGate game="watch" />}
      <div className="lab-game-header">
        <header className="w-top">
          {showingTitle ? (
            <>
              <a className="w-home" href="https://pocketpicnic.party/?who=story">
                All games
              </a>
              <h1 className="w-game-title">The Night Watch</h1>
            </>
          ) : (
            <p className="w-where">
              {resting && phase === 'night' && <strong>Paused · </strong>}
              <span className="w-desktop-name">The Night Watch · </span>
              {passes ? passingHeader(passes) : headerLine(frame)} ·{' '}
              {((passes?.frame ?? frame).souls.split(' in ')[0] ?? '').toLowerCase()}
              {frame.phase === 'dusk' && !passes ? `, ${frame.watchers.length} on watch` : ''}
            </p>
          )}
          <PhaseInfo frame={displayFrame} onToggle={setInfo} />
          <button
            type="button"
            className="w-chronicle"
            aria-label="Game menu"
            aria-expanded={menu}
            onClick={(event) => {
              menuOrigin.current = event.currentTarget;
              if (menu) closeFileMenu();
              else setMenu(true);
            }}
          >
            <Decoration kind="menu" />
            <span>Menu</span>
          </button>
        </header>
        {!fileSession && <CastLifeNote game="watch" />}
        {!fileSession && !saving && (
          <p role="status" className="w-soft-fail">
            This chronicle is not being saved. Keep this tab open and download the run before leaving.
          </p>
        )}
        {returned && !showingTitle ? (
          <p role="status" className="w-soft-fail w-returned">
            {returned}{' '}
            <button type="button" className="w-secondary" onClick={clearReturned}>
              Close this note
            </button>
          </p>
        ) : null}
      </div>

      <main
        className="w-stage lk-stage"
        ref={stage}
        data-sheet="fit"
        data-ordering={Boolean(selected)}
        data-menu={menu}
      >
        {!showingTitle ? (
          <div className={`w-state-wrap${showSpeed ? ' has-speeds' : ''}`}>
            <WatchStrip
              frame={passes?.frame ?? frame}
              helper={helper}
              onGrain={showPicture ? () => setDetail('grain') : undefined}
            />
            {showSpeed ? (
              <fieldset className="w-speeds">
                <legend className="sr-only">Speed</legend>
                {SPEEDS.map((label, i) => (
                  <button
                    key={label}
                    type="button"
                    className="w-speed"
                    aria-pressed={speed === SPEED_IDS[i]}
                    onClick={() => actions.setSpeed(SPEED_IDS[i] ?? 'watch')}
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  className="w-speed w-pause"
                  onClick={() => setRestingIn(resting ? '' : pauseKey)}
                >
                  {resting ? 'Resume' : 'Pause'}
                </button>
              </fieldset>
            ) : null}
          </div>
        ) : null}
        <div className="w-mapwrap lk-scene" inert={menu || feedback || (resting && phase === 'night')}>
          {showPicture ? (
            <WatchScene
              key={runIdentity}
              frame={passes ? passes.frame : displayFrame}
              title={showingTitle}
              passing={passes ? light : undefined}
              look={picture.look}
              sound={picture.sound}
              selected={selected}
              handle={scene}
              onHit={showingTitle || passes ? undefined : onSceneHit}
            />
          ) : (
            <MapCanvas frame={displayFrame} selected={selected} onHit={onHit} />
          )}
          {showingTitle ? null : frame.phase === 'dusk' ? (
            <p className="w-scout-overlay">{frame.warning}</p>
          ) : SEASON_PHASES.has(frame.phase) || frame.phase === 'fair' ? (
            <ChronicleStrip frame={frame} />
          ) : (
            <Ticker frame={frame} />
          )}
        </div>
        <section
          className="w-panel lk-sheet"
          aria-label={!showingTitle && frame.phase === 'dusk' ? 'Post the watchers' : 'The watch'}
          aria-live={SEASON_PHASES.has(frame.phase) ? 'off' : 'polite'}
          // One key for the open seasons, so the people list keeps its fold across spring, summer and autumn.
          key={SEASON_PHASES.has(frame.phase) ? 'season' : frame.phase}
        >
          {menu && !fileSession ? (
            <Chronicle
              frame={frame}
              actions={actions}
              seed={seed}
              shelf={shelf}
              saving={saving}
              current={current}
              onClose={closeFileMenu}
              pictureSettings={<PictureSettings {...picture} />}
              onGuide={
                frame.phase === 'dusk'
                  ? () => {
                      setMapAsked(null);
                      setGuide(true);
                      setGuideReplay(true);
                      setSelected(null);
                      closeFileMenu();
                    }
                  : undefined
              }
              onFeedback={() => {
                closeFileMenu();
                setFeedback(true);
              }}
              onTitle={() => {
                closeFileMenu();
                setTitle(true);
                actions.refreshShelf();
              }}
            />
          ) : null}

          <PageCommitContext value={pageCommit}>
            {feedback ? <FeedbackScreen actions={actions} onBack={() => setFeedback(false)} /> : null}
            <div
              hidden={menu || feedback}
              className={
                !showingTitle && (frame.phase === 'dusk' || frame.phase === 'night')
                  ? 'w-panel-parts'
                  : 'lk-sheet-body'
              }
            >
              {showingTitle ? (
                <GoalPage
                  frame={frame}
                  actions={actions}
                  shelf={shelf}
                  current={current}
                  oldVillage={oldVillage}
                  onContinue={title ? () => setTitle(false) : undefined}
                  onNew={() => {
                    setTitle(false);
                    if (frame.phase === 'goal') actions.input({ k: 'start' });
                    else actions.restart(Math.floor(Math.random() * 1e9), true);
                  }}
                />
              ) : null}
              {!showingTitle && frame.phase === 'dusk' ? (
                <DuskPanel
                  frame={frame}
                  actions={actions}
                  mapAsked={mapAsked}
                  clearMapAsked={() => setMapAsked(null)}
                  guide={guide && (guideReplay || frame.winter?.night === 1)}
                  scene={showPicture}
                  onSkipGuide={() => setGuide(false)}
                  selected={selected}
                  setSelected={setSelected}
                  press={selected ? pressFor() : 'ask'}
                  setPress={setPressure}
                  post={post}
                />
              ) : null}
              {!showingTitle && frame.phase === 'night' ? (
                <NightPanel
                  frame={frame}
                  actions={actions}
                  paused={held}
                  selected={selected}
                  onClose={() => setSelected(null)}
                  onSelect={setSelected}
                  onHelper={setHelper}
                  onRequest={requestInput}
                />
              ) : null}
              {passes ? (
                <PassingPanel passing={passes} actions={actions} />
              ) : !showingTitle && frame.phase === 'dawn' ? (
                <DawnPanel frame={frame} actions={actions} inputPending={inputPending} />
              ) : null}
              {!showingTitle && frame.phase === 'fallen' ? (
                <FallenPage
                  frame={frame}
                  actions={actions}
                  seed={seed}
                  tally={true}
                  onFeedback={() => setFeedback(true)}
                />
              ) : null}
              {!showingTitle && SEASON_PHASES.has(frame.phase) ? (
                <SeasonPanel
                  key={runIdentity}
                  frame={frame}
                  actions={actions}
                  resting={resting}
                  reading={menu || feedback || farewell !== null}
                  onRest={(on) => setRestingIn(on ? pauseKey : '')}
                />
              ) : null}
              {!showingTitle && frame.phase === 'fair' ? <FairPage frame={frame} actions={actions} /> : null}
              {!showingTitle && frame.phase === 'thaw' ? <ThawPage frame={frame} actions={actions} /> : null}
              {!showingTitle && frame.phase === 'closed' ? (
                <ClosedPage frame={frame} actions={actions} onFeedback={() => setFeedback(true)} />
              ) : null}
            </div>
          </PageCommitContext>
          <footer className="lk-commit w-page-commit" hidden={menu || feedback} ref={setPageCommit} />
        </section>
      </main>
      {!noticeHeld && <LabNotice />}
      {farewell && now && !menu && !feedback ? (
        <FarewellPage
          of={farewell}
          onClose={() => {
            told.current.count += 1;
            setToldAgain((n) => n + 1);
          }}
        />
      ) : null}
      {(detail === 'grain' || detailPerson) && (
        <WatchDetail frame={frame} person={detailPerson} onClose={() => setDetail(null)} />
      )}
    </div>
  );
  return (
    <AlbumContext value={{ frame: now ?? frame, lang, ember: picture.look === 'ember', open: openAlbum }}>
      {watch}
    </AlbumContext>
  );
}

export function WatchStrip({
  frame,
  helper = false,
  onGrain,
}: {
  frame: Frame;
  helper?: boolean;
  onGrain?: () => void;
}) {
  const remaining = controlledWatchesLeft(frame);
  const hint = helper
    ? 'Choosing a helper'
    : frame.slowed
      ? frame.moment
        ? frame.moment.kind === 'downed'
          ? `${nameIn(frame, frame.moment.who)} is down`
          : `${nameIn(frame, frame.moment.who)} is deciding`
        : 'News from the village'
      : null;
  return (
    <section className="w-state lk-strip" aria-label="Watch state">
      <div className="w-thaw-state">
        <WinterProgress frame={frame} />
        <span>
          <span className="w-watch-count">
            {frame.phase === 'thaw' || !frame.winter
              ? SEASON_PHASES.has(frame.phase)
                ? `Winter in ${OPEN_DAYS - daysGone(frame.yearProgress)} days`
                : frame.phase === 'thaw'
                  ? 'Winter is over'
                  : 'The open seasons'
              : remaining > 0
                ? `${remaining} ${remaining === 1 ? 'night' : 'nights'} to guard`
                : 'Your last night is over'}
          </span>
          {hint && <small>{hint}</small>}
        </span>
      </div>
      {onGrain ? (
        <button
          type="button"
          className="w-grain-trigger"
          aria-label={`Granary, ${sackWords(frame.grain)}`}
          aria-haspopup="dialog"
          onClick={onGrain}
        >
          <Granary have={frame.grain} need={frame.need} />
        </button>
      ) : (
        <Granary have={frame.grain} need={frame.need} />
      )}
      {frame.phase === 'dusk' ? (
        <progress
          className="w-nightfall"
          max={1}
          value={Math.max(0, 1 + frame.nightProgress * 12)}
          aria-label="Nightfall approaches"
        />
      ) : null}
    </section>
  );
}

function WatchDetail({
  frame,
  person,
  onClose,
}: {
  frame: Frame;
  person?: FrameVillager;
  onClose: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const title = useId();
  useEffect(() => box.current?.showModal(), []);
  return (
    <dialog className="w-scene-detail" ref={box} aria-labelledby={title} onClose={onClose}>
      <h2 id={title}>
        {person && <Face who={person.id} />}
        {person ? settingWords(person.name) : 'Granary'}
      </h2>
      {person ? (
        <>
          <p>{watchWords(person.note)}</p>
          <AlbumLink who={person.id} />
          <Impressions impressions={person.impressions} />
        </>
      ) : (
        <Granary have={frame.grain} need={frame.need} lost={Math.max(0, frame.grainAtDusk - frame.grain)} />
      )}
      <form method="dialog">
        <button type="submit" className="w-primary">
          Done
        </button>
      </form>
    </dialog>
  );
}

function PhaseInfo({ frame, onToggle }: { frame: Frame; onToggle: (open: boolean) => void }) {
  const id = useId();
  const phase = frame.phase;
  let title = 'About keeping watch';
  let content: ReactNode = (
    <>
      <p>
        You are the Keeper. Assign watchers to posts at dusk. Carry the lantern at night. Keep everyone alive
        and protect the grain until the spring thaw, when the snow melts.
      </p>
      <p>The watchers may refuse a request if they are tired, frightened or worried about home.</p>
    </>
  );
  if (phase === 'dusk') {
    title = 'Posting the watch';
    content = (
      <>
        <p>
          Tap a watcher, then a post. You can also tap a post on the wall. Ask lets the watcher decide. Urge
          puts more pressure on them. Insist gives a firm order and earns no goodwill.
        </p>
        <p>
          “Let them choose where to stand” keeps the person on watch without a set post. Send them down at
          night to give them a night off. The lantern button sets where you start.
        </p>
        <p>{frame.winter?.why}</p>
        <p>
          The granary must feed everyone from the thaw to the harvest. Spare grain can be spent at the fair.
        </p>
      </>
    );
  } else if (phase === 'night') {
    title = 'The lantern, your voice and the bell';
    content = (
      <>
        <p>
          You can see approaching threats only in the section lit by your lantern. People in the next section
          can hear your voice.
        </p>
        <p>
          The bell wakes people and calls back anyone who hears it. It is loudest at the Gate. You can pull
          the bell rope from anywhere. Each pull wears the rope. If it snaps, the bell stays silent until
          someone repairs the rope.
        </p>
        <p>Tap a watcher to send them down, or to send relief or help.</p>
      </>
    );
  } else if (phase === 'dawn') {
    title = 'Mornings';
    content = (
      <p>
        Each talk costs them a little sleep. The night's account is a report of what each stretch saw and
        lost.
      </p>
    );
  } else if (SEASON_PHASES.has(phase)) {
    title = 'The open seasons';
    content = (
      <p>
        The days pass by themselves and slow when there is news or a choice for you. “Needed” beside the grain
        is what everyone will eat after the next winter, and what it takes to sow the fields as well.
      </p>
    );
  } else if (phase === 'fair') {
    title = 'The fair';
    content = <p>What you take is paid from the granary and cannot be undone.</p>;
  } else if (phase !== 'goal') {
    title = 'The chronicle';
    content = (
      <p>
        Each part of the chronicle holds several years of the village and asks its own question. Finished
        parts stay on the shelf.
      </p>
    );
  }
  return (
    <div className="w-info">
      <button type="button" className="game-help-button" popoverTarget={id} aria-label={settingWords(title)}>
        i
      </button>
      <div
        id={id}
        popover="auto"
        className="w-info-content"
        onToggle={(event) => onToggle(event.newState === 'open')}
      >
        <header>
          <strong>{title}</strong>
          <button type="button" popoverTarget={id} popoverTargetAction="hide" aria-label="Close information">
            ×
          </button>
        </header>
        {content}
      </div>
    </div>
  );
}

function Ticker({ frame }: { frame: Frame }) {
  if (frame.phase === 'dusk') return null;
  if (frame.phase !== 'night') return null;
  const now = frame.nightProgress;
  const recent = tickerLines(frame.alerts);
  return (
    <ol className="w-ticker" aria-label="What the Keeper hears">
      {recent.map((a) => (
        <li key={`${a.minute}-${a.text}`} className={`w-alert is-${a.tone ?? 'plain'}`}>
          {a.who && <Face who={a.who} text={a.text} />}
          {a.text}
        </li>
      ))}
      {recent.length === 0 && now < 0.1 ? (
        <li className="w-alert">The wall settles in for the night.</li>
      ) : null}
    </ol>
  );
}

/** Where a watcher is posted and where they stand, in words. */
function whereWords(w: FrameWatcher, phase: Frame['phase']): string {
  const posted = w.posted
    ? `${sectionName(postSection(w.posted))}, ${PRESS_WORDS[w.press].done}`
    : phase === 'dusk'
      ? 'No post yet. They will choose where to stand.'
      : 'No post assigned';
  if (!w.posted && phase === 'dusk' && !w.post) return posted;
  if (phase === 'dusk' && w.posted && w.post !== w.posted)
    return `${posted} · Goes there when the watch begins, unless they refuse or rest.`;
  const stands = w.post ? `on the ${sectionName(postSection(w.post))}` : awayWords(w.place, phase);
  if (w.post && w.post === w.posted) return `${posted} · There now.`;
  return `${posted} · ${stands}`;
}

/**
 * The game stopped. The worker keeps the last saved page and writes nothing after the fault, so the way back is that
 * page; a new village always works, and the stopped chronicle stays on the shelf.
 */
export function StoppedPage({
  error,
  current,
  shelf,
  actions,
  children,
}: {
  error: string;
  current: string;
  shelf: PageInfo[];
  actions: Pick<WatchActions, 'load' | 'restart' | 'refreshShelf'>;
  children?: ReactNode;
}) {
  const [opening, setOpening] = useState(false);
  const [note, setNote] = useState('');
  const old = error.includes(WATCH_OLD_SAVE);
  // Nothing can answer when the worker itself did not start: only the page can try again.
  const dead = error.startsWith('The simulation failed to load');
  // The shelf is listed when a chronicle opens, so it may not yet name this one's running page.
  useEffect(() => {
    if (!dead) actions.refreshShelf();
  }, [actions, dead]);
  const saved = old || dead ? undefined : shelf.find((p) => p.kind === 'auto' && p.chronicle === current);
  const back = async (page: PageInfo) => {
    setOpening(true);
    setNote('');
    const opened = await actions.load(page.id).catch(() => false);
    setOpening(false);
    if (!opened) setNote('The last saved page could not be opened. You can begin a new village.');
  };
  return (
    <div className="watch watch-error">
      <div className="w-stopped" role="alert">
        <p>{old ? WATCH_OLD_SAVE : playerError(error, 'play')}</p>
        {saved ? (
          <>
            <button type="button" className="w-primary" disabled={opening} onClick={() => back(saved)}>
              {opening ? 'Opening the last saved page…' : 'Go back to the last saved page'}
            </button>
            <small>
              {yearWords(saved.year)}, {pageWhen(saved.when)}
            </small>
          </>
        ) : null}
        {note ? <p className="w-soft-fail">{note}</p> : null}
        {dead ? (
          <button type="button" className="w-primary" onClick={() => window.location.reload()}>
            Load the game again
          </button>
        ) : (
          <button
            type="button"
            className={saved ? 'w-secondary' : 'w-primary'}
            disabled={opening}
            onClick={() => actions.restart(Math.floor(Math.random() * 1e9))}
          >
            Begin a new village
          </button>
        )}
        {saved ? <small>If it stops again at the same place, begin a new village.</small> : null}
        {children}
      </div>
    </div>
  );
}

export function GoalPage({
  frame,
  actions,
  shelf,
  current,
  oldVillage = false,
  onContinue,
  onNew,
}: {
  /** This browser holds a village of an earlier version, which cannot be opened. */
  oldVillage?: boolean;
  frame: Frame;
  actions: WatchActions;
  shelf: PageInfo[];
  current: string;
  onContinue?: () => void;
  onNew?: () => void;
}) {
  const saved = shelf.find((p) => p.kind === 'auto' && (onContinue || p.chronicle !== current));
  const shown = onContinue ? frame : (saved ?? frame);
  const kept = new Set(shelf.map((p) => p.chronicle)).size;
  const [sheet, setSheet] = useState<'hopes' | 'shelf' | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [note, setNote] = useState('');
  const [opening, setOpening] = useState(false);
  const resume = async () => {
    if (onContinue) return onContinue();
    if (!saved) return;
    setNote('');
    setOpening(true);
    const opened = await actions.load(saved.id).catch(() => false);
    setOpening(false);
    if (!opened) setNote('That page could not be read. You can begin a new village.');
  };
  const begin = () => (onNew ? onNew() : actions.input({ k: 'start' }));
  return (
    <div className="w-page w-goal">
      {/* First, because the rest of this page can be below the fold on a phone. */}
      {note ? <p className="w-soft-fail">{note}</p> : null}
      {oldVillage && !saved && !onContinue ? <p role="status">{WATCH_OLD_SAVE}</p> : null}
      <h2>Keep everyone alive and protect the grain until the snow melts in spring.</h2>
      <p>
        You are the Keeper. At dusk, ask watchers to guard posts. At night, carry the lantern, ring the bell
        and help the watchers.
      </p>
      {/* The village that "Continue" opens, not the new one that waits behind this page. */}
      <Granary have={shown.grain} need={shown.need} />
      <button type="button" className="w-menu-row" onClick={() => setSheet('hopes')}>
        The village’s hopes: “
        {frame.winterSetting?.next === 'milder'
          ? 'Let the winter go easier.'
          : 'Take the winter as it comes.'}
        ” <Decoration kind="chevron" />
      </button>
      {shelf.length ? (
        <button type="button" className="w-menu-row" onClick={() => setSheet('shelf')}>
          The shelf · {kept === 1 ? '1 chronicle' : `${kept} chronicles`} <Decoration kind="chevron" />
        </button>
      ) : null}
      <PageActions>
        {saved || onContinue ? (
          <>
            <button type="button" className="w-primary" disabled={opening} onClick={resume}>
              {opening ? 'Opening the chronicle…' : 'Continue the chronicle'}
            </button>
            <small>{saved ? `${yearWords(saved.year)}, ${pageWhen(saved.when)}` : frame.date}</small>
            {confirm ? (
              <>
                <p>This chronicle stays on the shelf.</p>
                <button type="button" className="w-secondary" onClick={begin}>
                  Yes, begin
                </button>
                <button type="button" className="w-secondary" onClick={() => setConfirm(false)}>
                  No
                </button>
              </>
            ) : (
              <button
                type="button"
                className="w-secondary"
                disabled={opening}
                onClick={() => setConfirm(true)}
              >
                Begin a new village
              </button>
            )}
          </>
        ) : (
          <button type="button" className="w-primary" onClick={begin}>
            {oldVillage ? 'Begin a new village' : 'Go up to the wall'}
          </button>
        )}
      </PageActions>
      {sheet === 'hopes' ? (
        <HopesSheet frame={frame} actions={actions} onClose={() => setSheet(null)} />
      ) : sheet === 'shelf' ? (
        <Shelf
          shelf={shelf}
          current={current}
          actions={actions}
          onClose={() => setSheet(null)}
          onLoaded={onContinue}
        />
      ) : null}
    </div>
  );
}

export function DuskPanel({
  frame,
  actions,
  selected,
  setSelected,
  press,
  setPress,
  post,
  guide = false,
  scene = false,
  onSkipGuide,
  mapAsked,
  clearMapAsked,
}: {
  frame: Frame;
  actions: WatchActions;
  selected: WatcherId | null;
  setSelected: (w: WatcherId | null) => void;
  press: Press;
  setPress: (p: Press) => void;
  post: (who: WatcherId, at: PostId | null) => void;
  guide?: boolean;
  scene?: boolean;
  onSkipGuide?: () => void;
  mapAsked?: { who: WatcherId; section: SectionId; frame: Frame } | null;
  clearMapAsked?: () => void;
}) {
  const sel = frame.watchers.find((w) => w.id === selected);
  const reads = selected ? frame.postingReads?.[selected] : undefined;
  const [picker, setPicker] = useState(false);
  // 2026-10-27 retest: a post must say it took. The line reads the frame, so it shows what the run holds.
  // It waits for the first frame after the tap (the worker answers with a new frame), so it never reads the old one.
  const [panelAsked, setAsked] = useState<{ who: WatcherId; section: SectionId | null; frame: Frame } | null>(
    null,
  );
  const asked = mapAsked ?? panelAsked;
  const place = (who: WatcherId, at: PostId | null) => {
    clearMapAsked?.();
    setAsked({ who, section: at ? postSection(at) : null, frame });
    post(who, at);
  };
  const askedWatcher = asked ? frame.watchers.find((w) => w.id === asked.who) : undefined;
  const postedLine =
    !sel && asked && asked.frame !== frame && askedWatcher
      ? asked.section === null
        ? askedWatcher.posted
          ? null
          : `${settingWords(askedWatcher.name)} has no post now and chooses where to stand.`
        : askedWatcher.posted && postSection(askedWatcher.posted) === asked.section
          ? `${settingWords(askedWatcher.name)} is posted on ${theSectionName(asked.section)} (${PRESS_WORDS[askedWatcher.press].done}).`
          : `${settingWords(askedWatcher.name)} was not posted on ${theSectionName(asked.section)}.`
      : null;
  const unheld = (id: SectionId) => {
    const at = frame.sections.find((x) => x.id === id);
    return (
      !!at &&
      !at.fallen &&
      at.posts.length > 0 &&
      !frame.watchers.some((w) => w.posted && postSection(w.posted) === id)
    );
  };
  // The walls the scout named that nobody holds.
  const tracksUnwatched = sel
    ? []
    : [frame.warned, ...(frame.warnedAlso ? [frame.warnedAlso] : [])].filter(unheld);
  // F-1594: every wall nobody holds, not only the scout's; a raid can come where the scout did not look.
  const emptyWalls = sel ? [] : frame.sections.filter((x) => unheld(x.id) && !tracksUnwatched.includes(x.id));
  const lamed = frame.villagers.filter((v) => v.limp && v.age !== 'child').map((v) => v.name);
  const stakes = frame.stakes ? (
    <div className="w-stakes" role="note" aria-label="What is at stake">
      {frame.stakes.last ? <p>{frame.stakes.last}</p> : null}
      <p>
        <strong>{frame.stakes.tonight}</strong>
      </p>
      {frame.offWatch ? <p className="w-note">{frame.offWatch}</p> : null}
    </div>
  ) : null;
  const roster = (
    <ul className="w-roster">
      {frame.watchers.map((w) => (
        <li key={w.id}>
          <button type="button" className={`w-person w-person-${w.id}`} onClick={() => setSelected(w.id)}>
            <Face who={w.id} />
            <span className="w-person-head">
              <strong>{settingWords(w.name)}</strong>
              <span>{w.note}</span>
            </span>
            <span className="w-person-post">{whereWords(w, frame.phase)}</span>
            {w.postingStatus ? <span className="w-person-post">{w.postingStatus}</span> : null}
            <Impressions impressions={w.impressions} />
          </button>
        </li>
      ))}
      {lamed.length > 0 ? (
        <li className="w-note">
          {settingWords(listWords(lamed))} {lamed.length === 1 ? 'was' : 'were'} lamed and can no longer guard
          the wall.
        </li>
      ) : null}
    </ul>
  );
  const postingAdvice = (
    <>
      {tracksUnwatched.length > 0 || emptyWalls.length > 0 ? (
        <p className="w-grain-warning" role="status">
          {tracksUnwatched.length > 0
            ? `Nobody is posted on ${listWords(tracksUnwatched.map(theSectionName))}, where the scout warned of trouble${emptyWalls.length > 0 ? `, or on ${listWords(emptyWalls.map((x) => theSectionName(x.id)))}` : ''}.`
            : `Nobody is posted on ${listWords(emptyWalls.map((x) => theSectionName(x.id)))}.`}
          {emptyWalls.length > 0
            ? ' Raids can come where the scout did not look, and an empty wall can lose grain.'
            : ''}
        </p>
      ) : null}
      <p className="w-note">
        Tap a watcher to post them. Each ordinary wall has room for two watchers. A raised wall has room for
        three.
      </p>
    </>
  );
  const commit = (
    <footer className="lk-commit">
      {sel ? (
        <>
          <p className="w-post-caption">Post {settingWords(sel.name)} at</p>
          <div className="w-places">
            {SECTIONS.map((section) => {
              const at = freePost(frame, section.id, sel.id);
              const sec = frame.sections.find((x) => x.id === section.id);
              const reason = at
                ? null
                : sec?.fallen
                  ? 'fallen'
                  : sec?.posts.length
                    ? 'full'
                    : 'closed tonight';
              return (
                <button
                  key={section.id}
                  type="button"
                  className="w-place"
                  disabled={!at}
                  aria-pressed={sel.posted !== null && postSection(sel.posted) === section.id}
                  onClick={() => {
                    if (at) place(sel.id, at);
                  }}
                >
                  {section.name}
                  {section.id === frame.warned || section.id === frame.warnedAlso ? ' · tracks' : null}
                  {reason ? <small>{reason}</small> : null}
                </button>
              );
            })}
          </div>
          <div className="w-post-bottom">
            <button type="button" className="w-secondary" onClick={() => place(sel.id, null)}>
              Let them choose where to stand
            </button>
            <button type="button" className="w-primary" onClick={() => setSelected(null)}>
              Done
            </button>
          </div>
        </>
      ) : (
        <>
          <button
            type="button"
            className="w-primary"
            disabled={frame.refugeVisit?.status === 'agreed'}
            onClick={() => actions.input({ k: 'begin' })}
          >
            Begin the watch
          </button>
          {!scene && postingAdvice}
        </>
      )}
    </footer>
  );
  const visit =
    frame.refugeVisit?.status === 'agreed' ? (
      <section aria-label="Kian and Ada’s pending visit">
        <p>
          Kian and Ada’s visit to the refuge, a safe place down the valley, is still open. Begin the watch
          waits until you choose Stay here together. Kian then keeps his place on the wall.
        </p>
        <button
          type="button"
          className="w-secondary"
          onClick={() => actions.input({ k: 'refugeVisit', choice: 'stay' })}
        >
          Stay here together
        </button>
      </section>
    ) : null;
  const head = (
    <header className="lk-sheet-head w-dusk-head">
      {sel ? (
        <>
          <button type="button" className="w-chip w-order-back" onClick={() => setSelected(null)}>
            ← <Face who={sel.id} />
            {settingWords(sel.name)}
          </button>
          <p className="w-note">
            {sel.note} · {whereWords(sel, frame.phase)}
          </p>
          <fieldset className="w-presses">
            <legend className="sr-only">How hard do you press {settingWords(sel.name)}?</legend>
            {PRESSES.map((p) => (
              <button
                key={p}
                type="button"
                className="w-press"
                aria-pressed={press === p}
                onClick={() => setPress(p)}
              >
                {PRESS_WORDS[p].verb}
              </button>
            ))}
          </fieldset>
          {reads ? <p className="w-posting-read">{reads[press]}</p> : null}
          {sel.postingStatus ? (
            <p role="status" className="w-note">
              {sel.postingStatus}
            </p>
          ) : null}
          {press === 'insist' ? (
            <p className="w-note">
              Insist gives a firm order. It earns no goodwill. {settingWords(sel.name)} may still refuse.
            </p>
          ) : null}
        </>
      ) : (
        <>
          <button
            type="button"
            className="w-chip"
            aria-haspopup="dialog"
            aria-expanded={picker}
            onClick={() => setPicker(!picker)}
          >
            🏮 Starts at {SECTIONS[frame.lantern.target]?.name} ▾
          </button>
          {picker ? (
            <div className="w-lantern-picker" role="dialog" aria-label="Starting lantern">
              {SECTIONS.map((section, i) => (
                <button
                  key={section.id}
                  type="button"
                  className="w-chip"
                  disabled={frame.sections[i]?.fallen}
                  onClick={() => {
                    actions.input({ k: 'lantern', section: section.id });
                    setPicker(false);
                  }}
                >
                  {section.name}
                </button>
              ))}
            </div>
          ) : null}
        </>
      )}
    </header>
  );
  return (
    <div className={`w-dusk ${guide ? 'is-guided' : ''}`}>
      {!scene && visit}
      {!scene && head}
      <div className="lk-sheet-body">
        {!sel && stakes}
        {scene && visit}
        {scene && head}
        {guide ? (
          <section aria-label="First watch guide" className="w-first-guide">
            <p>You are the Keeper. Protect the people and grain; raids can kill and take food.</p>
            <p role="status">
              {sel
                ? `Now choose a wall below or tap a post on the map to ask ${settingWords(sel.name)} to guard it.`
                : asked
                  ? (postedLine ?? 'Waiting for the watcher’s reply.')
                  : 'Tap a watcher below.'}
            </p>
            <button type="button" className="w-chip" onClick={onSkipGuide}>
              Skip guide
            </button>
          </section>
        ) : null}
        {guide && !sel && roster}
        {guide && !scene && commit}
        {scene && !sel && postingAdvice}
        {scene && !guide && !sel ? (
          <>
            {postedLine ? (
              <p className="w-posted-line" role="status">
                {askedWatcher && <Face who={askedWatcher.id} />}
                {postedLine}
              </p>
            ) : null}
            {roster}
          </>
        ) : null}
        {frame.grainWarning ? <p className="w-grain-warning">{frame.grainWarning}</p> : null}
        {!sel ? (
          <p className="w-note">
            A posting asks someone to guard a wall. It does not make them stay. Tired watchers may sleep or go
            home. Frightened watchers may leave. Use the lantern, bell and relief requests during the night.
          </p>
        ) : null}
        {!sel &&
        frame.watchers.some((w) => w.impressions.some((i) => /tired|afraid|frightened/.test(i.text))) ? (
          <p className="w-grain-warning">
            May need relief tonight:{' '}
            {listWords(
              frame.watchers
                .filter((w) => w.impressions.some((i) => /tired|afraid|frightened/.test(i.text)))
                .map((w) => settingWords(w.name)),
            )}
            . These are the Keeper’s impressions. Others may tire as the night goes on.
          </p>
        ) : null}
        {!sel && frame.winter && frame.winter.night <= 2 ? (
          <p className="w-winter-q">{watchWords(frame.winter.question?.text ?? '')}</p>
        ) : null}
        {!sel && frame.day?.lines.length ? (
          <details className="w-day" open={frame.day.lines.some((l) => l.came)}>
            <summary>
              Today <Decoration kind="chevron" />
            </summary>
            <ul>
              {frame.day.lines.map((l) => (
                <li key={l.text}>
                  <Face who={l.who} text={l.text} />
                  {watchWords(l.text)}
                </li>
              ))}
            </ul>
          </details>
        ) : null}
        {sel ? (
          <>
            <p className="w-note w-rule-note">
              Choosing a post does not give a night off.{' '}
              {frame.duskRest
                ? 'Use the separate night-off request below.'
                : 'At night, select the watcher. Choose Rest when it is offered.'}{' '}
              The account explains when a request is unavailable.
            </p>
            {sel.duskRest ? (
              <div>
                <p>Ask them to take tonight off, until dawn. They may decline. They may return sooner.</p>
                {sel.duskRest.account ? <p role="status">{sel.duskRest.account}</p> : null}
                <button
                  type="button"
                  className="w-secondary"
                  disabled={!!sel.duskRest.unavailable}
                  onClick={() => actions.input({ k: 'dusk-rest', who: sel.id, until: 'dawn' })}
                >
                  Ask {settingWords(sel.name)} to take tonight off
                </button>
                {sel.duskRest.unavailable ? <p>{sel.duskRest.unavailable}</p> : null}
              </div>
            ) : null}
            <Impressions impressions={sel.impressions} />
            <AlbumLink who={sel.id} />
          </>
        ) : (
          <>
            {postedLine && !(scene && !guide) ? (
              <p className="w-posted-line" role="status">
                {askedWatcher && <Face who={askedWatcher.id} />}
                {postedLine}
              </p>
            ) : null}
            {!guide && !scene && roster}
          </>
        )}
      </div>
      {(!guide || scene) && commit}
    </div>
  );
}

function MomentCard({
  m,
  seconds,
  ropeSnapped,
  actions,
}: {
  m: Moment;
  seconds: number | null;
  ropeSnapped: boolean;
  actions: WatchActions;
}) {
  // F-1596: a moment opened before the rope snapped still lists the bell; it cannot ring now, so it goes.
  const options = ropeSnapped ? m.options.filter((o) => o.id !== 'bell') : m.options;
  const bellGone = options.length < m.options.length;
  return (
    <section className="w-moment" aria-label="A moment on the wall">
      <p className="w-moment-text">
        <Face who={m.who} text={m.text} />
        {watchWords(m.text)}
      </p>
      {seconds !== null ? (
        <div className="w-decision-time">
          <span>
            {seconds} {seconds === 1 ? 'second' : 'seconds'} left
          </span>
          <progress className="w-decision-bar" max={120} value={seconds} aria-label="Time to decide" />
        </div>
      ) : null}
      <div className="w-moment-options">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            className="w-option"
            onClick={() => actions.input({ k: 'answer', id: m.id, choice: o.id })}
          >
            <span>{o.label}</span>
            {o.read ? <small>{o.read}</small> : null}
          </button>
        ))}
      </div>
      {bellGone ? <p className="w-note">The rope is broken tonight, so the bell cannot call them.</p> : null}
      <button
        type="button"
        className="w-moment-let"
        onClick={() => actions.input({ k: 'answer', id: m.id, choice: 'silence' })}
      >
        …or say nothing. The watcher decides without your advice.
      </button>
    </section>
  );
}

export function NightPanel({
  frame,
  actions,
  paused = false,
  selected = null,
  onClose,
  onSelect,
  onHelper,
  onRequest,
}: {
  frame: Frame;
  actions: WatchActions;
  paused?: boolean;
  selected?: WatcherId | null;
  onClose?: () => void;
  onSelect?: (id: WatcherId) => void;
  onHelper?: (open: boolean) => void;
  onRequest?: WatchActions['input'];
}) {
  // The one who is deciding is met with the decision, not with their panel.
  const deciding = frame.moment?.who === selected ? selected : null;
  const who = frame.watchers.find((w) => w.id === selected && w.id !== deciding);
  const [release, setRelease] = useState<{ id: number; who: WatcherId } | null>(null);
  const released =
    release && frame.moment?.id !== release.id
      ? frame.watchers.find((w) => w.id === release.who && w.posted === null)
      : null;
  const momentActions = {
    ...actions,
    input: (input: Parameters<WatchActions['input']>[0]) => {
      if (input.k === 'answer' && input.choice === 'let' && frame.moment?.id === input.id)
        setRelease({ id: input.id, who: frame.moment.who });
      actions.input(input);
    },
  };
  const body = useRef<HTMLDivElement>(null);
  const momentId = frame.moment?.id;
  useEffect(() => {
    if ((momentId !== undefined || selected) && body.current) body.current.scrollTop = 0;
  }, [momentId, selected]);
  const walking = frame.lit === null;
  // The walls where something moves in the dark, in wall order.
  const dark = SECTIONS.map((x) => x.id).filter((id) => frame.motion.some((x) => x.section === id));
  // Raiders in the light already: the lantern is doing its work where it is.
  const lightNeeded = frame.seen.some((t) => t.state === 'coming' || t.state === 'foot');
  const asleep = frame.watchers.find((w) => w.lit && w.posture === 'doze');
  const off = frame.watchers.filter((w) => w.post === null);
  // The bell answers a pull: the button rings for a moment when the rope wears.
  const wear = frame.rope.wear;
  const lastWear = useRef(wear);
  const [ringing, setRinging] = useState(0);
  useEffect(() => {
    if (wear > lastWear.current) setRinging((n) => n + 1);
    lastWear.current = wear;
  }, [wear]);
  return (
    <fieldset className="w-night" disabled={paused}>
      <div className="lk-sheet-body" ref={body} hidden={Boolean(who?.account)}>
        {frame.moment ? (
          <MomentCard
            key={frame.moment.id}
            m={frame.moment}
            seconds={frame.decisionSeconds}
            ropeSnapped={frame.rope.snapped}
            actions={momentActions}
          />
        ) : (
          <>
            {/* The watchers come first: on a phone the rest of this sheet is below the fold. */}
            <fieldset className="w-night-roster" aria-label="Hear a watcher">
              {frame.watchers.map((w) => (
                <button
                  type="button"
                  className={`w-chip w-person-${w.id}`}
                  key={w.id}
                  aria-pressed={selected === w.id}
                  onClick={() => onSelect?.(w.id)}
                >
                  <Face who={w.id} />
                  {settingWords(w.name)} <RosterMark w={w} />
                </button>
              ))}
            </fieldset>
            <p className="w-note w-rule-note">
              {dark.length > 0
                ? lightNeeded || walking || dark.length > 1
                  ? `Something is out there by ${listWords(dark.map(theSectionName))}. The lantern lights one wall at a time: watchers aim better in its light, and it can turn raiders back.`
                  : `Something is out there by ${listWords(dark.map(theSectionName))}, in the dark. Move the lantern there: watchers aim better in its light, and it can turn raiders back.`
                : 'Tap a wall to carry the lantern there. Tap a watcher to hear how they are.'}{' '}
              {asleep ? `${settingWords(asleep.name)} is asleep. The bell may wake them. ` : ''}
              {frame.watchers.some((w) => w.post !== null && !w.lit)
                ? 'The mark ○ is a watcher in the dark: you cannot see how they are.'
                : ''}
            </p>
            {released ? (
              <p role="status">
                <Face who={released.id} />
                You let {settingWords(released.name)} go. They decide now whether to leave the wall.
              </p>
            ) : null}
            <NightMessages frame={frame} />
            {frame.bellRead ? <p className="w-note">{frame.bellRead}</p> : null}
            {off.length ? (
              <p className="w-offwall">
                Off the wall:{' '}
                {off.map((w, i) => (
                  <span key={w.id}>
                    {i > 0 && ', '}
                    <Face who={w.id} />
                    {settingWords(w.name)} ({awayWords(w.place, frame.phase)})
                  </span>
                ))}
              </p>
            ) : null}
          </>
        )}
        {frame.winter?.night === 1 && !who ? (
          <p className="w-note">
            You choose who guards which wall at dusk, not at night. Now you have the lantern, your voice and
            the bell.
          </p>
        ) : null}
      </div>
      {who?.account ? (
        <div className="w-account-scroll">
          <NightAccount
            key={who.id}
            who={who}
            frame={frame}
            actions={actions}
            onClose={onClose}
            onHelper={onHelper}
            onRequest={onRequest ?? actions.input}
          />
        </div>
      ) : null}
      <footer className="lk-commit w-night-commit">
        <fieldset className={`w-lantern-track${walking ? ' is-walking' : ''}`} aria-label="Move the lantern">
          {SECTIONS.map((section, i) => (
            <button
              key={section.id}
              type="button"
              aria-pressed={frame.lantern.target === i}
              disabled={frame.sections[i]?.fallen}
              onClick={() => actions.input({ k: 'lantern', section: section.id })}
            >
              {frame.lantern.target === i ? (
                <span role="img" className="w-lantern-icon" aria-label={walking ? 'walking' : 'lantern'}>
                  🏮
                </span>
              ) : null}
              {section.name.replace(' wall', '')}
            </button>
          ))}
        </fieldset>
        <button
          type="button"
          className={`w-bellbtn${ringing === 0 ? '' : ringing % 2 ? ' is-ring-a' : ' is-ring-b'}`}
          aria-label={settingWords(
            `${frame.rope.snapped ? 'The bell is silent' : frame.bellSwinging ? 'Wait before ringing again' : 'Ring the bell'}. ${frame.bellRead ?? ''}. ${ropeWords(frame.rope.wear, frame.rope.snapped)}`,
          )}
          disabled={frame.rope.snapped || frame.bellSwinging}
          onClick={() => actions.input({ k: 'bell' })}
        >
          <span>
            <Icon name="bell" size={20} />
            {frame.bellSwinging ? 'Wait before ringing again' : 'Ring the bell'}
          </span>
          <small>{ropeCondition(frame.rope, frame.bigBell)}</small>
          <Rope wear={frame.rope.wear} snapped={frame.rope.snapped} />
        </button>
      </footer>
    </fieldset>
  );
}

/** What the Keeper can tell of a watcher now: a word when they are not simply standing, else a dot. */
function RosterMark({ w }: { w: FrameWatcher }) {
  const mark = rosterMark(w);
  return mark.word ? (
    <small className="w-roster-word">{mark.word}</small>
  ) : (
    <span role="img" aria-label={mark.label}>
      {mark.dot}
    </span>
  );
}

/** The night so far, newest first: every loss, raider, bell and person, with its hour and its wall. */
export function NightMessages({
  frame,
  title = 'The night so far',
}: {
  frame: Pick<Frame, 'nightLog' | 'grain' | 'grainAtDusk' | 'phase'>;
  title?: string;
}) {
  const losses = frame.nightLog.filter((a) => a.kind === 'in' && !a.who).length;
  const taken = frame.phase === 'night' ? grainCount(frame.grainAtDusk - frame.grain) : 0;
  return (
    <details className="w-night-messages">
      <summary>
        {title}
        {losses > 0 ? (
          <strong className="w-night-losses">
            {losses === 1 ? '1 got over' : `${losses} got over`}
            {taken > 0 ? `, ${sackWords(taken)} gone` : ''}
          </strong>
        ) : null}
      </summary>
      {frame.nightLog.length ? (
        <ol>
          {frame.nightLog
            .map((a, at) => ({ ...a, at }))
            .reverse()
            .map((a) => (
              <li key={a.at} className={`is-${a.tone ?? 'plain'}`}>
                <time>{clockWords(a.minute)}</time>{' '}
                <span className="w-night-wall">{sectionName(a.section)}</span>{' '}
                {a.who && <Face who={a.who} text={a.text} />}
                {a.text}
              </li>
            ))}
        </ol>
      ) : (
        <p>You have heard nothing yet.</p>
      )}
    </details>
  );
}

/** Helper choice replaces the account. An option never vanishes silently during this visit. */
function NightAccount({
  who,
  frame,
  actions,
  onClose,
  onHelper,
  onRequest,
}: {
  who: FrameWatcher;
  frame: Frame;
  actions: WatchActions;
  onClose?: () => void;
  onHelper?: (open: boolean) => void;
  onRequest: WatchActions['input'];
}) {
  const [choice, setChoice] = useState<'relieve' | 'help' | null>(null);
  useEffect(() => {
    onHelper?.(choice !== null);
    actions.readingSlow?.(choice !== null);
    return () => {
      onHelper?.(false);
      actions.readingSlow?.(false);
    };
  }, [choice, onHelper, actions]);
  const [seenActs, setSeenActs] = useState(who.acts);
  const body = useRef<HTMLDivElement>(null);
  const focus = useRef<HTMLButtonElement>(null);
  const key = nightActKey;
  const seen = new Set(seenActs.map(key));
  const added = who.acts.filter((act) => !seen.has(key(act)));
  if (added.length) setSeenActs([...seenActs, ...added]);
  const acts = retainedNightActs(frame, who, seenActs);
  const down = acts.find((act) => act.input.k === 'down');
  const downLabel = down?.label.includes('hall') ? 'Send down' : 'Rest';
  const candidates = acts.filter((act) => act.input.k === choice);
  const available = candidates.filter((act) => act.available && !/isn.t on offer/i.test(act.read));
  const unavailable = candidates.filter((act) => !available.includes(act));
  const unavailableReasons = groupedUnavailable(unavailable, frame);
  const recentDoze = frame.alerts.findLast(
    (alert) => alert.who === who.id && alert.text.includes('falls asleep'),
  );
  // Off-wall people have no helper sheet after a handover.
  const showingChoice = who.post !== null ? choice : null;
  const helperName = (act: FrameWatcher['acts'][number]) =>
    act.input.k === 'down' ? who.name : nameIn(frame, act.input.by);
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
    // Both sheets have a Back control; focus follows the sheet being shown.
    if (choice !== undefined) focus.current?.focus();
  }, [choice]);
  useEffect(() => {
    if (!choice) return;
    const back = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector(':popover-open')) return;
      event.stopImmediatePropagation();
      setChoice(null);
    };
    window.addEventListener('keydown', back, true);
    return () => window.removeEventListener('keydown', back, true);
  }, [choice]);
  const dispatch = (act: FrameWatcher['acts'][number]) => {
    onRequest(act.input);
    setChoice(null);
  };
  return (
    <>
      {showingChoice ? (
        <header className="lk-sheet-head w-helper-head">
          <button type="button" className="w-chip" ref={focus} onClick={() => setChoice(null)}>
            ← <Face who={who.id} />
            {settingWords(who.name)}
          </button>
          <p className="w-voice-who">
            {choice === 'relieve' ? 'Send relief' : 'Send help'} for {settingWords(who.name)}
          </p>
        </header>
      ) : null}
      {!showingChoice ? (
        <header className="lk-sheet-head">
          <button type="button" className="w-chip w-account-close" ref={focus} onClick={onClose}>
            ← <Face who={who.id} />
            {settingWords(who.name)} · {whereWords(who, frame.phase)}
          </button>
        </header>
      ) : null}
      <div className="lk-sheet-body" ref={body}>
        {showingChoice ? (
          <section
            className="w-helper-choice"
            aria-label={settingWords(
              `Send ${choice === 'relieve' ? 'relief' : 'help'} for ${settingWords(who.name)}`,
            )}
          >
            {!available.length ? (
              <p role="status">
                {showingChoice === 'relieve'
                  ? 'Nobody can take over now.'
                  : 'Nobody can be sent to help now.'}
              </p>
            ) : null}
            {unavailableReasons.map((reason) => (
              <p className="w-note" key={reason}>
                {reason}
              </p>
            ))}
            <ul className="w-night-acts">
              {available.map((act) => (
                <li key={key(act)}>
                  <p className="w-night-act-read">
                    {act.read.startsWith(helperName(act)) ? '' : `${helperName(act)}: `}
                    {act.read}
                  </p>
                  <button type="button" className="w-night-act" onClick={() => dispatch(act)}>
                    <Face who={act.input.k === 'down' ? act.input.who : act.input.by} />
                    {act.label}
                  </button>
                </li>
              ))}
            </ul>
            {!candidates.length ? (
              <p>
                {who.pickerUnavailable?.[showingChoice] ??
                  who.actsUnavailable ??
                  'Nobody else is on this watch.'}
              </p>
            ) : null}
          </section>
        ) : (
          <section className="w-account" aria-label={settingWords(`${settingWords(who.name)} on watch`)}>
            {frame.moment ? (
              <button type="button" className="w-decision-banner" onClick={onClose}>
                <Face who={frame.moment.who} />
                {nameIn(frame, frame.moment.who)} {frame.moment.kind === 'downed' ? 'is down' : 'is deciding'}{' '}
                <Decoration kind="chevron" />
              </button>
            ) : null}
            {who.handover ? <p role="status">{who.handover}</p> : null}
            {who.nightHistory?.length ? (
              <div role="status">
                {who.nightHistory.map((line) => (
                  <p className="w-note" key={line}>
                    {watchWords(line)}
                  </p>
                ))}
              </div>
            ) : null}
            {who.localWarning?.account ? <p role="status">{who.localWarning.account}</p> : null}
            {who.duskRest?.account ? <p role="status">{who.duskRest.account}</p> : null}
            <NightMessages frame={frame} />
            {frame.bellRead ? <p className="w-note">{frame.bellRead}</p> : null}
            {who.account?.spoken && !who.account.told ? (
              <blockquote>{who.account.text}</blockquote>
            ) : (
              <p>{who.account?.text}</p>
            )}
            {recentDoze ? (
              <p className="w-note w-account-doze">
                Last heard: “{recentDoze.text}”{who.account?.spoken ? ' A reply is possible now.' : ''}
              </p>
            ) : null}
            {who.restRead ? <p className="w-note">Keeper’s read: {who.restRead}.</p> : null}
            {who.localWarning?.unavailable ? <p>{who.localWarning.unavailable}</p> : null}
            {down ? <p className="w-note">{watchWords(down.read)}</p> : null}
            {who.actsUnavailable ? (
              <p className="w-note w-account-unavailable">
                {who.actsUnavailable.replace(
                  'No spoken request can wake them',
                  `No spoken request can wake ${who.name}`,
                )}
              </p>
            ) : null}
            <p className="w-note">{settingWords(who.name)} chooses whether to agree to each request.</p>
          </section>
        )}
      </div>
      {!showingChoice ? (
        <footer className="lk-commit w-account-commit">
          <div className="w-helper-controls">
            <button
              type="button"
              className="w-night-act"
              aria-label={`Warn ${settingWords(who.name)}: keep an eye on this stretch`}
              disabled={!who.localWarning || !!who.localWarning.unavailable}
              onClick={() => onRequest({ k: 'local-warning', who: who.id })}
            >
              Warn
            </button>
            <button
              type="button"
              className="w-night-act"
              disabled={!down?.available}
              onClick={() => down && dispatch(down)}
            >
              {downLabel}
            </button>
            {(['relieve', 'help'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                className="w-chip"
                disabled={who.post === null}
                onClick={() => setChoice(kind)}
              >
                {kind === 'relieve' ? 'Send relief' : 'Send help'}
              </button>
            ))}
          </div>
        </footer>
      ) : null}
    </>
  );
}

/** The body ask, in the words a Keeper would use for this person. */
function bodyAsk(w: FrameWatcher | undefined): string {
  if (w?.limp) return 'How is the leg?';
  if (w?.age === 'old') return 'How are the knees?';
  return 'How are you holding up?';
}

/** A talk topic as the Keeper would put it to this person. */
function askWords(topic: Topic, w: FrameWatcher | undefined): string {
  if (topic === 'body') return bodyAsk(w);
  if (topic === 'home') return 'How are things at home?';
  if (topic === 'gate') return 'Would you keep the Gate one day?';
  return 'Tell me about last night';
}

/** Talks at dawn: a little daylight, spent one talk at a time, against the watchers' sleep. */
function Talks({ frame, actions }: { frame: Frame; actions: WatchActions }) {
  const t = frame.talks;
  const [picked, setPicked] = useState<WatcherId | null>(null);
  if (!t) return null;
  const chosen = t.can.includes(picked as WatcherId) ? picked : t.can[0];
  return (
    <section className="w-talks" aria-label="Talks before they sleep">
      <div className="w-talks-head">
        <h3>Before they sleep</h3>
        <Pips left={t.left} of={Math.max(TALKS_PER_DAY, t.left)} label={daylightWords(t.left)} />
      </div>
      <p className="w-note">{daylightWords(t.left)} Each talk costs them a little sleep.</p>
      {t.said.length > 0 ? (
        <ul className="w-voices">
          {t.said.slice(-1).map((x) => (
            <li key={`${x.who}-${x.topic}`}>
              <blockquote>{x.text.split('\n')[0]}</blockquote>
              {x.text
                .split('\n')
                .slice(1)
                .map((line) => (
                  <p key={line}>{line}</p>
                ))}
              <span className="w-voice-who">
                <Face who={x.who} />
                {settingWords(x.name)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {t.said.length > 1 ? (
        <details className="w-earlier">
          <summary>
            Earlier this morning <Decoration kind="chevron" />
          </summary>
          <ul className="w-voices">
            {t.said.slice(0, -1).map((x) => (
              <li key={`${x.who}-${x.topic}-${x.text}`}>
                <blockquote>{x.text.split('\n')[0]}</blockquote>
                {x.text
                  .split('\n')
                  .slice(1)
                  .map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                <span>
                  <Face who={x.who} />
                  {settingWords(x.name)}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {t.left > 0 && t.can.length > 0 ? (
        <ul className="w-asks">
          <li className="w-talk-person">
            <fieldset className="w-talk-chips" aria-label="Speak with">
              {t.can.map((id) => (
                <button
                  key={id}
                  type="button"
                  className="w-chip"
                  aria-pressed={chosen === id}
                  onClick={() => setPicked(id)}
                >
                  <Face who={id} />
                  {nameIn(frame, id)}
                </button>
              ))}
            </fieldset>
          </li>
          {t.can
            .filter((id) => id === chosen)
            .map((id) => {
              const w = frame.watchers.find((x) => x.id === id);
              return (
                <li key={id}>
                  {w?.wakeContext && (
                    <aside aria-label="Keeper's observation">
                      <p>{w.wakeContext}</p>
                      {w.wakeReading && <p>{w.wakeReading}</p>}
                    </aside>
                  )}
                  <span className="w-ask-btns">
                    {(t.topics[id] ?? ['night', 'body']).slice(0, 2).map((topic) => (
                      <button
                        key={topic}
                        type="button"
                        className="w-chip"
                        onClick={() => actions.input({ k: 'talk', who: id, topic })}
                      >
                        Ask {settingWords(w?.name ?? id)}: {askWords(topic, w)}
                      </button>
                    ))}
                  </span>
                </li>
              );
            })}
        </ul>
      ) : null}
    </section>
  );
}

function RefugeChecklist({ frame }: { frame: Frame }) {
  const checklist = frame.refugeChecklist;
  if (!checklist) return null;
  const conditions = [
    ['Consent from Kian and Ada', checklist.consent],
    ['Food, water and rest for Ada', checklist.care],
    ['Kian free from other duties', checklist.released],
  ] as const;
  return (
    <ul className="w-refuge-checklist" aria-label="Refuge visit conditions">
      {conditions.map(([label, done]) => (
        <li key={label}>
          {done ? '✓' : '○'} {label} <small>{done ? 'Ready' : 'Still needed'}</small>
        </li>
      ))}
    </ul>
  );
}

/** The light of the hour while a day passes; whole days of the winter are shown by daylight, in their own weather. */
function passingLight(passing: Passing): AdapterOptions['passing'] {
  if (passing.kind === 'winter') return { light: 'day', day: passing.at };
  return { light: passing.at < 8 ? 'dawn' : 'day' };
}

/** The day between two watches, or the weeks to the thaw, told as they are lived. */
export function PassingPanel({
  passing,
  actions,
}: {
  passing: Passing;
  actions: Pick<WatchActions, 'skipPassing'>;
}) {
  const [skipped, setSkipped] = useState(false);
  const winter = passing.kind === 'winter';
  return (
    <div className="w-page w-passing">
      <h2>{winter ? 'The rest of the winter passes' : 'The village lives through the day'}</h2>
      <p className="w-passing-when">{passing.when}</p>
      <progress max={1} value={passing.progress} aria-label={winter ? 'Until the thaw' : 'Until dusk'} />
      <p className="w-note">
        {winter
          ? `You kept the lantern for ${passing.frame.winter?.nights ?? 'the first'} nights. The village keeps the other nights of the winter without you. You can close this page and come back: the winter goes on from the last day it kept.`
          : 'You can close this page: your chronicle is kept at this dawn.'}
      </p>
      {winter ? (
        <>
          <p className="w-passing-count">
            {passing.living} people are alive. The granary holds {sackWords(passing.grain)}.
          </p>
          {passing.died.length ? (
            <p className="w-passing-died">{settingWords(listWords(passing.died))} died in these weeks.</p>
          ) : null}
        </>
      ) : null}
      {winter ? (
        <button
          type="button"
          className="w-secondary"
          disabled={skipped}
          onClick={() => {
            setSkipped(true);
            actions.skipPassing();
          }}
        >
          {skipped ? 'The thaw opens as soon as it is reached' : 'Go straight to the thaw'}
        </button>
      ) : null}
      <ol className="w-passing-lines">
        {passing.lines
          .slice(-6)
          .reverse()
          .map((line) => (
            <li key={`${line.when}-${line.text}`}>
              <time>{line.when}</time> {settingWords(line.text)}
            </li>
          ))}
      </ol>
    </div>
  );
}

function AccountLines({ dawn, frame }: { dawn: NonNullable<Frame['dawn']>; frame: Frame }) {
  return (
    <>
      <ul className="w-dawnlines">
        {dawn.lines.map((l) => (
          <li key={l.section}>{watchWords(l.text)}</li>
        ))}
      </ul>
      {dawn.voices.length > 0 ? (
        <ul className="w-voices">
          {dawn.voices.map((v) => (
            <li key={`${v.who}-${v.text}`}>
              <blockquote>{v.text}</blockquote>
              <span className="w-voice-who">
                <Face who={v.who} />
                {nameIn(frame, v.who)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

export function DawnPanel({
  frame,
  actions,
  inputPending = false,
}: {
  frame: Frame;
  actions: WatchActions;
  inputPending?: boolean;
}) {
  const [account, setAccount] = useState(false);
  const [visitSave, setVisitSave] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const [visitRetry, setVisitRetry] = useState(0);
  const visitCapture = useRef<Promise<boolean> | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: retry requests another capture.
  useEffect(() => {
    if (fileSession || !frame.refugeReady) {
      visitCapture.current = null;
      setVisitSave('idle');
      return;
    }
    let current = true;
    setVisitSave('saving');
    if (!visitCapture.current) {
      selectCast('watch', 'hf.cast.kian.watch');
      visitCapture.current = checkpointCast('watch');
    }
    void visitCapture.current
      .then((ok) => {
        if (current) setVisitSave(ok ? 'saved' : 'failed');
      })
      .catch(() => {
        if (current) setVisitSave('failed');
      });
    return () => {
      current = false;
    };
  }, [frame.refugeReady, visitRetry]);
  const d = frame.dawn;
  if (!d) return null;
  const last = frame.winter !== null && frame.winter.night >= frame.winter.nights;
  // F-1592: an open visit holds the dawn until the player chooses.
  const visitOpen = frame.refugeVisit?.status === 'agreed';
  const canAskVisit = frame.refugeChecklist !== undefined;
  const prepareBlock = frame.refugeChecklist?.prepareBlock;
  const prepareReason = prepareBlock
    ? {
        daylight: 'There is too little daylight left to prepare.',
        grain: 'There is too little grain to share.',
        'daylight-and-grain': 'There is too little daylight left and too little grain to share.',
      }[prepareBlock]
    : null;
  return (
    <div className="w-page w-dawn">
      <h2 className="w-dawn-outcome">{dawnOutcome(d)}</h2>
      {d.homes?.map((text) => (
        <p key={text} className="w-grain-warning">
          {text}
        </p>
      ))}
      {frame.tonight.map((text) => (
        <p key={text} className="w-grain-warning">
          {settingWords(text)}
        </p>
      ))}
      {frame.watchers
        .filter((w) => w.duskRest?.account && !w.duskRest.refused)
        .map((w) => (
          <p key={w.id}>{w.duskRest?.account}</p>
        ))}
      {(frame.talks?.said.length
        ? []
        : d.voices.filter((v, i) => (d.lead ? v.who === d.lead : i === d.voices.length - 1))
      ).map((v) => (
        <blockquote className="w-dawn-heard" key={`${v.who}-${v.text}`}>
          {v.text}{' '}
          <cite>
            <Face who={v.who} />
            {nameIn(frame, v.who)}
          </cite>
        </blockquote>
      ))}
      {d.unkept ? null : (
        <button type="button" className="w-secondary" onClick={() => setAccount(true)}>
          The night's account — what happened on the wall
        </button>
      )}
      <Talks frame={frame} actions={actions} />
      <AlbumLink kind="dawn" />
      {visitOpen ? (
        <section aria-label="Kian and Ada’s visit" className="w-open-choice">
          <p>
            Kian and his little sister Ada agreed to spend one day at the refuge, a safe place down the
            valley, and to come back by the next dawn.
          </p>
          <RefugeChecklist frame={frame} />
          <div className="w-visit-choice">
            <p className="w-grain-warning" role="status">
              {inputPending
                ? 'Waiting for Kian and Ada…'
                : `${last ? 'Into the thaw' : 'On to dusk'} waits until you choose for Kian and Ada.`}
            </p>
            {!fileSession && frame.refugeReady && visitSave === 'saving' && (
              <p role="status">Saving Kian and Ada’s visit…</p>
            )}
            {!fileSession && frame.refugeReady && visitSave === 'failed' && (
              <p role="alert">
                The visit could not be saved for another game.{' '}
                <button
                  type="button"
                  onClick={() => {
                    visitCapture.current = null;
                    setVisitRetry((n) => n + 1);
                  }}
                >
                  Try saving again
                </button>
              </p>
            )}
            {!fileSession && frame.refugeReady && visitSave === 'saved' && (
              <p role="status">Their visit is saved. The Warren has closed. They can stay here together.</p>
            )}
            <div className="w-choice-pair">
              {frame.refugeReady ? null : (
                <button
                  type="button"
                  className="w-secondary"
                  disabled={inputPending || frame.refugeChecklist?.canPrepare === false}
                  onClick={() => actions.input({ k: 'refugeVisit', choice: 'prepare' })}
                >
                  Let them care for each other today
                </button>
              )}
              <button
                type="button"
                className="w-secondary"
                disabled={
                  inputPending ||
                  (!fileSession && frame.refugeReady && (visitSave === 'idle' || visitSave === 'saving'))
                }
                onClick={() => actions.input({ k: 'refugeVisit', choice: 'stay' })}
              >
                Stay here together
              </button>
            </div>
            {prepareReason ? <p className="w-note">{prepareReason} They can stay here today.</p> : null}
          </div>
        </section>
      ) : canAskVisit ? (
        <section aria-label="A visit together">
          <p>
            Kian and his little sister Ada could spend one day at the refuge, a safe place down the valley.
          </p>
          <RefugeChecklist frame={frame} />
          <button
            type="button"
            className="w-secondary"
            disabled={inputPending}
            onClick={() => actions.input({ k: 'refugeVisit', choice: 'ask' })}
          >
            Ask Kian and Ada about visiting the refuge together
          </button>
        </section>
      ) : null}
      {d.scout ? <p className="w-scoutline">{d.scout}</p> : null}
      {frame.grainWarning ? <p className="w-grain-warning">{frame.grainWarning}</p> : null}

      {account ? (
        <div className="w-overlay">
          <section className="w-sub-sheet" role="dialog" aria-label="The night's account">
            <header>
              <h2>The night's account</h2>
              <button type="button" onClick={() => setAccount(false)}>
                ← Back
              </button>
            </header>
            <div className="w-sheet-body">
              <AccountLines dawn={d} frame={frame} />
              {frame.nightLog.length ? <NightMessages frame={frame} title="The night, hour by hour" /> : null}
              <Granary have={d.grainAfter} lost={d.grainBefore - d.grainAfter} need={frame.need} />
              {d.ropeSnapped ? (
                <p className="w-note">
                  Someone will have to join the broken ends of the bell rope today. The rope will still be
                  worn.
                </p>
              ) : null}
              {last ? (
                <p className="w-note">
                  That was the last night you control this winter. The usual watches continue for the
                  remaining nights.
                </p>
              ) : null}
            </div>
            <footer className="w-sheet-actions">
              <button type="button" className="w-primary" onClick={() => setAccount(false)}>
                Done
              </button>
            </footer>
          </section>
        </div>
      ) : null}
      <PageActions>
        <button
          type="button"
          className="w-primary"
          disabled={visitOpen || inputPending}
          onClick={() => actions.input({ k: 'toDusk' })}
        >
          {inputPending && !visitOpen ? 'Working…' : last ? 'Into the thaw' : 'On to dusk'}
        </button>
      </PageActions>
    </div>
  );
}
