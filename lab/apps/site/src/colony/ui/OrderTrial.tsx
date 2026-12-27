import { useEffect, useMemo, useState } from 'react';
import type { HindsightChoice, HindsightReply, OpenComparison } from '../hindsight-port.ts';
import { CURRENT_RULES } from '../sim/human-side.ts';
import type { PlaceId } from '../sim/map.ts';
import type { OrderComparison } from '../sim/order-comparison.ts';
import { placesFor } from '../sim/orders.ts';
import type { Resources } from '../sim/world-types.ts';
import { dayClock, type EndSummary } from './contract.ts';
import { hindsightLine, nearMisses } from './end-report.ts';
import { PLACE_LABEL, shortName } from './parts.tsx';
import { runComparison } from './report-worker.ts';
import { wellWords as settingWords } from './words.ts';

const stores: [keyof Resources, string][] = [
  ['timber', 'Timber'],
  ['water', 'Water'],
  ['grain', 'Grain'],
  ['meals', 'Meals'],
];

function ComparisonResult({ summary, result }: { summary: EndSummary; result: OrderComparison }) {
  const { first, final } = result;
  return (
    <div className="trial-result">
      <p role="status">
        {first ? (
          <>
            The Human village’s stores first differed at <b>{dayClock(first.minute)}</b>.
          </>
        ) : (
          'The Human village had the same stores at every minute.'
        )}
      </p>
      {first && (
        <ul>
          {stores
            .filter(([key]) => first.original[key] !== first.alternative[key])
            .map(([key, label]) => (
              <li key={key}>
                <b>{label}</b> · {first.original[key]} in your run, {first.alternative[key]} with the new
                order.
              </li>
            ))}
        </ul>
      )}
      <table className="end-table">
        <caption>Human village at {dayClock(final.minute)}</caption>
        <thead>
          <tr>
            <th scope="col">Result</th>
            <th scope="col">Your run</th>
            <th scope="col">New order</th>
          </tr>
        </thead>
        <tbody>
          {stores.map(([key, label]) => (
            <tr key={key}>
              <th scope="row">{label}</th>
              <td>{final.original[key]}</td>
              <td>{final.alternative[key]}</td>
            </tr>
          ))}
          <tr>
            <th scope="row">Injuries</th>
            <td>{summary.scoreboard.human.injuries}</td>
            <td>{result.injuries}</td>
          </tr>
          {summary.goals.map((goal) => {
            const changed = result.goals.find((row) => row.id === goal.id)?.human;
            return (
              <tr key={goal.id}>
                <th scope="row">
                  {settingWords(goal.label)}
                  <span className="end-when">{dayClock(goal.deadlineMinute)}</span>
                </th>
                <td>{goal.human.status}</td>
                <td>{changed?.status ?? '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function OrderTrial({ summary, open }: { summary: EndSummary; open?: OpenComparison }) {
  const orders = useMemo(
    () => summary.log.flatMap((entry, index) => (entry.kind === 'order' ? [{ index, entry }] : [])),
    [summary],
  );
  const [index, setIndex] = useState(
    () => orders.find((o) => o.entry.input.placeId === 'cedar')?.index ?? orders[0]?.index ?? -1,
  );
  const order = summary.log[index];
  const input = order?.kind === 'order' ? order.input : null;
  const places = input
    ? placesFor(input.personId, CURRENT_RULES).filter((place) => place !== input.placeId)
    : [];
  const [destination, setDestination] = useState<PlaceId>();
  const placeId = destination ?? (input?.placeId === 'cedar' ? 'forest' : places[0]);
  const [job, setJob] = useState<HindsightChoice | null>(null);
  const [reply, setReply] = useState<HindsightReply | null>(null);
  const busy = job && (!reply || reply.kind === 'started' || reply.kind === 'progress');
  useEffect(() => {
    if (!job || !open) return;
    return runComparison(summary, open, job, setReply);
  }, [job, summary, open]);
  function choose(choice: HindsightChoice | null) {
    setReply(null);
    setJob(choice);
  }
  const misses = nearMisses(summary);
  const policy = summary.day === 2 && summary.goals.some((g) => g.human.status !== 'met');
  if (!misses.length && !(open && (policy || input))) return null;
  const status = busy ? (
    <div className="trial-progress">
      <p role="status">
        {reply?.kind === 'progress'
          ? job.kind === 'order'
            ? `Repeating the run · ${dayClock(reply.minute)}`
            : `Trying Rush orders from ${dayClock(reply.minute)}`
          : 'Preparing the same village and people…'}
      </p>
      <button type="button" className="btn btn-ghost" onClick={() => choose(null)}>
        Stop comparison
      </button>
    </div>
  ) : reply?.kind === 'error' ? (
    <p role="alert">This comparison could not finish. Your run is unchanged. You can try again.</p>
  ) : null;
  return (
    <section className="end-hindsight" aria-label="Choices at dawn">
      {misses.length > 0 && (
        <ul className="end-misses">
          {misses.map((m) => (
            <li key={`${m.side}-${m.text}`}>
              <b>{settingWords(m.side)}</b> {settingWords(m.text)}
            </li>
          ))}
        </ul>
      )}
      {open && input && placeId && (
        <details
          className="end-fold order-trial"
          onToggle={(e) => {
            if (!e.currentTarget.open && job?.kind === 'order' && busy) choose(null);
          }}
        >
          <summary>Try a different order</summary>
          <p>
            Change one destination. The same people start in the same village. Every other order and
            cancellation stays at its original time. This local replay leaves your run and scores alone.
          </p>
          <label>
            Order
            <select
              value={index}
              onChange={(event) => {
                choose(null);
                setIndex(Number(event.target.value));
                setDestination(undefined);
              }}
            >
              {orders.map(({ index: i, entry }, n) => (
                <option key={i} value={i}>
                  {n + 1} · {dayClock(entry.minute)} · {shortName(entry.input.personId)} →{' '}
                  {PLACE_LABEL[entry.input.placeId]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Send {shortName(input.personId)} to
            <select
              value={placeId}
              onChange={(event) => {
                choose(null);
                setDestination(event.target.value as PlaceId);
              }}
            >
              {places.map((place) => (
                <option key={place} value={place}>
                  {PLACE_LABEL[place]}
                </option>
              ))}
            </select>
          </label>
          {placeId === 'cedar' && <p>Cutting the cedar can injure the person who fells it.</p>}
          {!(busy && job.kind === 'order') && (
            <button
              type="button"
              className="btn"
              disabled={!!busy}
              onClick={() => choose({ kind: 'order', change: { index, placeId } })}
            >
              Compare orders
            </button>
          )}
          {job?.kind === 'order' && status}
          {reply?.kind === 'order' && <ComparisonResult summary={summary} result={reply.result} />}
        </details>
      )}
      {open && policy && (
        <details
          className="end-fold"
          onToggle={(e) => {
            if (!e.currentTarget.open && job?.kind === 'policy' && busy) choose(null);
          }}
        >
          <summary>One plan replayed</summary>
          <p>
            Try repeated Rush orders from up to four starting times. This tests the three Human goals. It
            leaves prayer and rest unscored.
          </p>
          {!(busy && job.kind === 'policy') && (
            <button
              type="button"
              className="btn btn-ghost"
              disabled={!!busy}
              onClick={() => choose({ kind: 'policy' })}
            >
              Try the Rush plan
            </button>
          )}
          {job?.kind === 'policy' && status}
          {reply?.kind === 'policy' && (
            <p className="end-won" role="status">
              {settingWords(
                reply.result
                  ? hindsightLine(reply.result)
                  : 'Sending everyone except Maryam to the house with Rush did not win from any point we tried.',
              )}
            </p>
          )}
        </details>
      )}
    </section>
  );
}
