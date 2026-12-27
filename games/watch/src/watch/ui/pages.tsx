import { CastOffer } from '../../shared/CastOffer.tsx';
import { fileSession } from '../../shared/cast-runtime.ts';
import { Decoration } from '../../shared/Decoration.tsx';
import { EndTally } from '../../shared/EndTally.tsx';
import { watchTally } from './end-tally.ts';
import { RunSecondaries } from './exporting.tsx';
/**
 * The year's pages around the winter (G3-3): the open seasons (date, volume, granary, the people and a season card
 * when one is open), the fair, the thaw, a closed volume and a fallen village, plus the live chronicle strip over the
 * map. Everything is words and drawn values; choices that cannot be undone say so on the page.
 */

import { useEffect, useRef, useState } from 'react';
import { listNames } from '../sim/remember.ts';
import type { SeasonCard } from '../sim/state.ts';
import type { Frame, FrameVillager, FrameVolume } from '../sim/view.ts';
import { AlbumLink, Face } from './Album.tsx';
import { Icon } from './icons.tsx';
import { Impressions, Sacks } from './parts.tsx';
import { PageActions } from './SheetActions.tsx';
import { DayPace, daysGone, OPEN_DAYS } from './season-wait.ts';
import type { WatchActions } from './useWatch.ts';
import { epilogueText, metWords, ordinalWord, picksWords, rootsWords, watchWords } from './words.ts';

const SEASON_WORDS: Record<Frame['season'], string> = {
  winter: 'winter',
  spring: 'spring',
  summer: 'summer',
  autumn: 'autumn',
};

/** The latest chronicle lines over the map, newest first; each fades in as it is written. */
export function ChronicleStrip({ frame }: { frame: Frame }) {
  // Only this season's news: spring's arrivals do not hang over the autumn fair (G3-4 designer review).
  const lines = frame.chronicle
    .filter((l) => l.year === frame.year && l.season === frame.season)
    .slice(-5)
    .reverse();
  if (lines.length === 0) return null;
  return (
    <ol className="w-strip" aria-label="The chronicle, newest first" aria-live="off">
      {lines.map((l) => (
        <li key={`${l.year}-${l.minute}-${l.text}`} className={`w-strip-line w-strip-${l.kind}`}>
          {l.who && <Face who={l.who} text={l.text} />}
          {watchWords(l.text)}
        </li>
      ))}
    </ol>
  );
}

function VolumeLine({ v }: { v: FrameVolume }) {
  return (
    <p className="w-kicker">
      Part {v.numeral} · {v.title}
    </p>
  );
}

/** A season card: a proposal the Keeper may speak to. Play slows while it is open; doing nothing is allowed. */
export function SeasonCardView({ card, actions }: { card: SeasonCard; actions: WatchActions }) {
  return (
    <section className="w-moment w-card" aria-label="A matter for the Keeper">
      <p className="w-moment-text">
        <Face who={card.who} text={card.text} />
        <Face who={card.other} text={card.text} />
        {watchWords(card.text)}
      </p>
      <p className="w-card-read">{watchWords(card.read)}</p>
      <div className="w-moment-options">
        {card.options.map((o) => (
          <button
            key={o.id}
            type="button"
            className="w-option"
            onClick={() => actions.input({ k: 'card', id: card.id, choice: o.id })}
          >
            <span>{o.label}</span>
          </button>
        ))}
      </div>
      <p className="w-moment-let">
        {card.kind === 'proposal'
          ? '…or say nothing; they will decide alone.'
          : card.kind === 'practise'
            ? 'Without an answer, no lessons are arranged this summer.'
            : 'You can leave the family to themselves.'}{' '}
        The days slow while you think.
      </p>
      {card.kind === 'birth' && <AlbumLink kind="birth" who={card.other} />}
    </section>
  );
}

function PersonCard({ v }: { v: FrameVillager }) {
  const facts = [
    v.ageWords,
    v.spouse ? `married to ${v.spouse}` : null,
    v.family,
    rootsWords(v.bornHere, v.gen),
    v.limp ? 'walks with a stick' : null,
  ].filter((x): x is string => !!x);
  return (
    <li className={v.watcher ? 'w-villager is-watcher' : 'w-villager'}>
      <span className="w-person-head">
        <span className="w-person-name">
          <Face who={v.id} />
          {v.name}
        </span>
        {v.watcher ? <span className="w-badge">Guards the wall</span> : null}
      </span>
      <span className="w-person-note">{facts.join(' · ')}</span>
      {v.impressions.length > 0 ? <Impressions impressions={v.impressions} /> : null}
    </li>
  );
}

/** The village is a reading sheet, separate from the running season. */
export function People({
  frame,
  onReadingChange,
}: {
  frame: Frame;
  onReadingChange?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    onReadingChange?.(open);
    return () => onReadingChange?.(false);
  }, [open, onReadingChange]);
  return (
    <>
      <button type="button" className="w-menu-row" onClick={() => setOpen(true)}>
        The village <Decoration kind="chevron" />
      </button>
      {open ? (
        <div className="w-overlay w-sub-sheet" role="dialog" aria-label="The village">
          <div className="w-menu-head">
            <h2>The village</h2>
          </div>
          <div className="w-sheet-body">
            <p>{frame.souls}.</p>
            <AlbumLink />
            <ul className="w-villagers">
              {frame.villagers.map((v) => (
                <PersonCard key={v.id} v={v} />
              ))}
            </ul>
          </div>
          <div className="w-sheet-actions">
            <button type="button" className="w-primary" onClick={() => setOpen(false)}>
              Back to the village
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** A pending matter takes the sheet; the village returns after the answer. */
export function SeasonPanel({
  frame,
  actions,
  resting = false,
  reading = false,
  onRest,
  onReadingChange,
}: {
  frame: Frame;
  actions: WatchActions;
  /** The player has stopped the days. */
  resting?: boolean;
  /** Another page holds the clock. */
  reading?: boolean;
  onRest?: (on: boolean) => void;
  onReadingChange?: (open: boolean) => void;
}) {
  const [pace] = useState(() => new DayPace());
  const day = daysGone(frame.yearProgress);
  pace.note(day, performance.now(), !resting && !reading && !frame.card);
  const minutes = pace.minutesLeft(day);
  if (frame.card) return <SeasonCardView key={frame.card.id} card={frame.card} actions={actions} />;
  return (
    <div className="w-season">
      <progress
        className="w-season-bar"
        max={OPEN_DAYS}
        value={day}
        aria-label="Days passed until the next winter"
      />
      <p className="w-season-left">
        {day} of {OPEN_DAYS} days have passed.{' '}
        {resting
          ? 'The days are paused.'
          : minutes === null
            ? 'Counting how long the rest will take.'
            : `About ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} until winter.`}
      </p>
      {onRest ? (
        <button type="button" className="w-secondary" onClick={() => onRest(!resting)}>
          {resting ? 'Let the days go on' : 'Pause the days'}
        </button>
      ) : null}
      <p className="w-note">
        The village lives by itself until winter. It asks for you when there is something to decide.{' '}
        {fileSession
          ? 'Days pass only while this page is open.'
          : 'You can close this page: days pass only while it is open, and the village goes on from here when you come back.'}
      </p>
      <VolumeLine v={frame.volume} />
      <p className="w-note w-question">{frame.volume.question}</p>
      <People frame={frame} onReadingChange={onReadingChange} />
    </div>
  );
}

/** Autumn's fair: two or three choices that draw on the granary and cannot be undone. */
export function FairPage({ frame, actions }: { frame: Frame; actions: WatchActions }) {
  const fair = frame.fair;
  if (!fair) return null;
  return (
    <div className="w-page w-fair">
      <p className="w-kicker">{frame.date}</p>
      <h2>The fair</h2>
      <p>
        Traders and families come up the valley. What you take here is paid from the granary and{' '}
        <strong>cannot be undone</strong>.
      </p>
      <p className="w-picks">{picksWords(fair.picksLeft)} Everyone still needs food through the winter.</p>
      <div className="w-granary">
        <span>The granary</span>
        <Sacks
          have={frame.grain}
          lost={0}
          need={frame.need}
          label="The granary, drawn as sacks; the mark is what the village needs until harvest"
        />
      </div>
      <ul className="w-offers">
        {fair.offers.map((o) => (
          <li key={o.id} className={o.taken ? 'w-offer is-taken' : 'w-offer'}>
            <h3>
              {(o.id === 'heir' || o.id === 'heir2') && <Face who={o.target} />}
              {o.label}
            </h3>
            <p>{watchWords(o.text)}</p>
            {!o.taken && o.affordable && o.after < frame.grain ? (
              <div className="w-offer-after">
                <span className="w-note">Grain remaining after this offer</span>
                <Sacks
                  have={o.after}
                  lost={frame.grain - o.after}
                  need={frame.need}
                  label="The granary if you take it; the mark is what the village needs until harvest"
                />
              </div>
            ) : null}
            {o.taken ? (
              <p className="w-taken">You have taken this offer. It cannot be undone.</p>
            ) : (
              <>
                <button
                  type="button"
                  className="w-secondary"
                  disabled={!o.affordable}
                  onClick={() => actions.input({ k: 'fair', pick: o.id })}
                >
                  Take this offer
                </button>
                {!o.affordable ? (
                  <p className="w-note">
                    {o.named
                      ? 'You have named an heir.'
                      : fair.picksLeft <= 0
                        ? 'No more choices this year.'
                        : 'The granary cannot spare it.'}
                  </p>
                ) : null}
              </>
            )}
          </li>
        ))}
      </ul>
      <PageActions>
        <button type="button" className="w-primary" onClick={() => actions.input({ k: 'continue' })}>
          Leave the fair
        </button>
      </PageActions>
    </div>
  );
}

function Leaves({ frame }: { frame: Frame }) {
  if (frame.leaves.length === 0) return null;
  return (
    <section className="w-leaves" aria-label="Blank pages at the end of this part">
      <h3>Blank pages at the end of this part</h3>
      <ul>
        {frame.leaves.map((l) => (
          <li key={l.id} className={l.filled ? 'w-leaf is-filled' : 'w-leaf'}>
            {l.filled ? (
              <p className="w-leaf-text">{watchWords(l.filled)}</p>
            ) : (
              <span className="w-leaf-blank" />
            )}
            <span className="w-leaf-cond">{watchWords(l.condition)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The thaw: what the winter changed for good, before spring begins. */
/** Who they were, what they did this winter, and what someone who is left shares with them. */
export function FarewellWords({ of }: { of: Frame['farewells'][number] }) {
  return (
    <div className="w-farewell">
      <p className="w-farewell-line">{watchWords(of.text)}</p>
      {of.were.length > 1 ? <p>{watchWords(of.were.slice(1).map(stopped).join(' '))}</p> : null}
      {of.did.length ? (
        <>
          <h3 className="w-sub">Since the winter began</h3>
          <ul className="w-dawnlines">
            {of.did.map((line) => (
              <li key={line}>{watchWords(line)}</li>
            ))}
          </ul>
        </>
      ) : null}
      {of.memory ? (
        <blockquote className="w-dawn-heard">
          “{watchWords(of.memory.text)}”{' '}
          <cite>
            <Face name={of.memory.who} />
            {of.memory.who}
          </cite>
        </blockquote>
      ) : null}
    </div>
  );
}

const stopped = (text: string): string => (/[.!?]”?$/.test(text) ? text : `${text}.`);

/** A death stops the page. Time waits until it is closed. */
export function FarewellPage({ of, onClose }: { of: Frame['farewells'][number]; onClose: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: each farewell takes the focus anew.
  useEffect(() => button.current?.focus(), [of.who]);
  return (
    <div className="w-overlay w-sub-sheet" role="dialog" aria-modal="true" aria-label={`${of.name} has died`}>
      <div className="w-menu-head">
        <h2>{of.name} has died</h2>
      </div>
      <div className="w-sheet-body">
        <AlbumLink kind="farewell" who={of.who} />
        <FarewellWords of={of} />
        <p className="w-note">You can read this again in the chronicle, in the game menu.</p>
      </div>
      <div className="w-sheet-actions">
        <button type="button" className="w-primary" ref={button} onClick={onClose}>
          Go on
        </button>
      </div>
    </div>
  );
}

/** The same people go on into the next year. A new village is there for who wants one. */
function NextChoice({
  year,
  actions,
  onYear,
}: {
  year: number;
  actions: Pick<WatchActions, 'restart'>;
  onYear: () => void;
}) {
  return (
    <>
      <button
        type="button"
        className="w-primary w-next-year"
        aria-describedby="w-next-year-note"
        onClick={onYear}
      >
        Go on to the {ordinalWord(year)} year
      </button>
      <small id="w-next-year-note">
        It takes about 5 to 15 minutes until the next winter, and longer on a phone. You can pause, and you
        are asked when there is something to decide.{' '}
        {fileSession ? '' : 'You can also leave and go on later.'}
      </small>
      {/* A file holds one village. */}
      {fileSession ? null : (
        <button
          type="button"
          className="w-secondary"
          onClick={() => actions.restart(Math.floor(Math.random() * 1e9), true)}
        >
          Begin a new village
        </button>
      )}
    </>
  );
}

export function ThawPage({ frame, actions }: { frame: Frame; actions: WatchActions }) {
  const thaw = frame.thaw;
  if (!thaw) return null;
  const q = frame.winter?.question ?? null;
  // The question's own line is shown with the question.
  const lines = thaw.lines.filter((l) => !/^(Not done|Done): /.test(l));
  const closing = frame.volume.epilogue !== null;
  return (
    <div className="w-page w-thaw">
      <p className="w-kicker">{frame.date}</p>
      <h2>The thaw</h2>
      <p className={thaw.hungry ? 'w-thaw-winter is-hungry' : 'w-thaw-winter'}>{thaw.winter}</p>
      <Sacks have={frame.grain} lost={0} label="What the granary holds into spring" />
      {thaw.ahead.granary.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <section className="w-question-box" aria-label="The year ahead">
        <span className="w-kicker">The year ahead</span>
        <p>{watchWords(thaw.ahead.reason)}</p>
      </section>
      {q ? (
        <div className={`w-question-box is-${q.met === true ? 'met' : q.met === false ? 'unmet' : 'open'}`}>
          <span className="w-kicker">This winter’s question</span>
          <p>{watchWords(q.text)}</p>
          <p className="w-met">{metWords(q.met)}</p>
        </div>
      ) : null}
      <AlbumLink kind="thaw" />
      <h3 className="w-sub">Who lived</h3>
      <ul className="w-epilogue">
        {thaw.lived.map((p) => (
          <li key={p.who}>
            <span className="w-epi-name">
              <Face name={p.who} />
              {p.who}
            </span>
            <span className="w-epi-text">{watchWords(p.text)}</span>
          </li>
        ))}
      </ul>
      {thaw.also.length ? (
        <p>
          {thaw.lived.length ? 'Also alive: ' : ''}
          {watchWords(listNames(thaw.also))}.
        </p>
      ) : null}
      <h3 className="w-sub">Who died</h3>
      {thaw.died.length ? (
        thaw.died.map((f) => (
          <details key={f.who} className="w-farewell-fold">
            <summary>
              <Face who={f.who} />
              {f.name}
            </summary>
            <FarewellWords of={f} />
          </details>
        ))
      ) : (
        <p>Nobody died this winter.</p>
      )}
      {thaw.left.length ? <p>{watchWords(listNames(thaw.left))} left the village.</p> : null}
      {thaw.came.length ? <p>{watchWords(listNames(thaw.came))} came to live here with the thaw.</p> : null}
      {lines.length > 0 ? (
        <details>
          <summary>Written this winter</summary>
          <ul className="w-dawnlines">
            {lines.slice(-12).map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </details>
      ) : (
        <p className="w-note">The wall and the houses stand as they did.</p>
      )}
      <EndTally title="The winter’s tally" lines={watchTally(frame)} />
      <Leaves frame={frame} />
      {closing ? (
        <button type="button" className="w-secondary" onClick={() => actions.input({ k: 'continue' })}>
          Read this part’s last page
        </button>
      ) : null}
      <PageActions>
        <NextChoice
          year={frame.year + 1}
          actions={actions}
          onYear={() => {
            actions.input({ k: 'continue' });
            // The part that ended has a last page of its own. It stays in the chronicle.
            if (closing) actions.input({ k: 'continue' });
          }}
        />
      </PageActions>
    </div>
  );
}

function Epilogue({ v }: { v: FrameVolume }) {
  if (!v.epilogue || v.epilogue.length === 0) return null;
  return (
    <ul className="w-epilogue">
      {v.epilogue.map((e) => (
        <li key={`${e.name}-${e.text}`}>
          <span className="w-epi-name">
            <Face who={e.who} name={e.name} />
            {e.name}
          </span>
          <span className="w-epi-text">{watchWords(epilogueText(e.text))}</span>
        </li>
      ))}
    </ul>
  );
}

/** A volume closed: the end of a chapter, not of the game. */
export function ClosedPage({
  frame,
  actions,
  onFeedback,
}: {
  frame: Frame;
  actions: WatchActions;
  onFeedback?: () => void;
}) {
  const v = frame.volume;
  return (
    <div className="w-page w-closed">
      <p className="w-kicker">Here ends part {v.numeral}</p>
      <h2>{v.title}</h2>
      <p className="w-closed-q">{v.question}</p>
      {v.end ? <p className="w-closed-end">{watchWords(v.end)}</p> : null}
      <p className="w-fleuron" aria-hidden="true">
        ❦
      </p>
      <Epilogue v={v} />
      <AlbumLink />
      <p className="w-note">The village goes on. The next part brings a new question for its people.</p>
      <PageActions>
        <NextChoice year={frame.year + 1} actions={actions} onYear={() => actions.input({ k: 'continue' })} />
      </PageActions>

      <CastOffer game="watch" />
      <RunSecondaries actions={actions} onFeedback={onFeedback} />
    </div>
  );
}

/** The village ended: its volume closes with the epilogue, and a new village can begin. */
export function FallenPage({
  frame,
  actions,
  seed,
  tally: _tally,
  onFeedback,
}: {
  frame: Frame;
  actions: WatchActions;
  seed: number;
  tally?: boolean;
  onFeedback?: () => void;
}) {
  const v = frame.volume;
  return (
    <div className="w-page w-closed w-fallen">
      <p className="w-kicker">The chronicle closes · {frame.date}</p>
      <h2>{watchWords(v.end ?? 'The granary is empty.')}</h2>
      <Sacks have={frame.grain} lost={0} label="The granary as it was left" />
      <p className="w-fleuron" aria-hidden="true">
        ❦
      </p>
      <Epilogue v={v} />
      <AlbumLink />
      <p>The villagers cannot stay here. This part of the chronicle ends.</p>
      <EndTally title="The chronicle’s tally" lines={watchTally(frame)} />

      <CastOffer game="watch" />
      <RunSecondaries actions={actions} onFeedback={onFeedback} />

      {fileSession ? (
        <p>To visit another village, open another game file above.</p>
      ) : (
        <PageActions>
          <button type="button" className="w-primary" onClick={() => actions.restart(seed + 1)}>
            Begin a new village
          </button>
        </PageActions>
      )}
    </div>
  );
}

/** A year in words for the shelf: "the third year". */
export function yearWords(year: number): string {
  return `the ${ordinalWord(year)} year`;
}

export { SEASON_WORDS };
