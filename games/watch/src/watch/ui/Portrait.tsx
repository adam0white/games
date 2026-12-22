/** Hold Still's oval heads, curls, double buns, bead eyes and turned poses, redrawn for a small SVG. */
import { memo, useId } from 'react';
import type { AgeBand } from '../sim/age-band.ts';
import type { Album, Face, Sitting } from '../sim/album.ts';

const skin = ['#f3b57d', '#be7656', '#a85c45', '#ed996b', '#d68c60', '#8f503f'];
const hair = ['#302039', '#74332e', '#442531', '#9d4e32', '#43252d'];
const wool = [
  '#178782',
  '#d05339',
  '#bd365c',
  '#5671aa',
  '#9a5e89',
  '#357795',
  '#dd8731',
  '#41785d',
  '#7865aa',
];
const ink = '#332137',
  cream = '#fff4d8',
  gold = '#ffba45';
const sides = [-1, 1];
const flakes = Array.from({ length: 40 }, (_, i) => ({
  x: (i * 97) % 317,
  y: (i * 47) % 131,
  r: i % 3 === 0 ? 1.7 : 1,
}));

function Bust({
  face: f,
  age,
  baby = false,
  turn = 0,
  quiet = false,
}: {
  face: Face;
  age: AgeBand;
  baby?: boolean;
  turn?: number;
  quiet?: boolean;
}) {
  const old = age === 'old';
  const tone = skin[f.skin],
    locks = old ? '#ded1c5' : hair[f.hair],
    coat = wool[f.coat];
  const beard = !f.female && (age === 'grown' || old) && (f.style === 3 || f.style === 0);
  const bun = !baby && f.female && f.style === 0,
    twins = !baby && f.female && (f.style === 5 || f.style === 4 || f.style === 3);
  const specs = !baby && (f.style === 4 || bun);
  const eyes = 12 + f.eyes;
  const smile = quiet ? 0 : 2 + f.smile;
  return (
    <g>
      <path fill={coat} d="M-43 86 Q-43 35 -19 30 Q0 23 19 30 Q43 35 43 86Z" />
      <path fill="#291633" opacity=".24" d="M-36 43 Q-17 64 18 47 L34 34 Q45 46 44 86 H-44Z" />
      <path fill={cream} d="M-26 33 Q0 21 26 33 L12 51 L0 43 L-12 51Z" />
      <path fill={coat} d="M-28 31 Q0 39 28 31 L26 41 Q0 54 -26 41Z" />
      <path stroke={gold} strokeWidth="2" fill="none" d="M-26 39 Q0 49 26 39" />
      <circle cy="49" r="4" fill={gold} />
      <circle cy="48" r="1.7" fill={cream} />
      {baby && (
        <g>
          <path fill={cream} d="M-43 86 Q-42 30 0 25 Q42 30 43 86Z" />
          <path fill={coat} d="M-42 61 Q-5 56 28 39 Q42 54 43 86 H-43Z" />
          <path d="M-40 69 Q-3 64 32 46" fill="none" stroke={gold} strokeWidth="4" />
        </g>
      )}
      <g transform={`rotate(${turn * 6})`}>
        <g fill={locks}>
          {!baby && <ellipse cy="-10" rx="36" ry="34" />}
          {bun && <circle cx="-12" cy="-38" r="14" />}
          {twins && sides.map((s) => <circle key={s} cx={s * 29} cy="-28" r="14" />)}
        </g>
        {sides.map((s) => (
          <g key={s}>
            <ellipse fill={tone} cx={s * 34} cy="3" rx="7" ry="9" />
            <circle fill="#9a3d3a" opacity=".44" cx={s * 35} cy="4" r="4" />
            {f.female && !baby && <circle fill={gold} cx={s * 35} cy="11" r="3.5" />}
          </g>
        ))}
        <ellipse fill={tone} rx="34" ry={baby ? 30 : 35} />
        <path fill="#70253e" opacity=".19" d="M-32 -9 Q-36 33 14 24 Q31 20 34 -2 A34 35 0 0 1 -32 -9" />
        {beard && (
          <path fill={locks} d="M-34 1 Q-27 17 -15 14 Q0 10 15 14 Q29 16 34 1 Q34 39 0 40 Q-34 39 -34 1" />
        )}
        <g fill={locks}>
          {baby ? (
            <path d="M-15 -26 Q-1 -39 10 -29 Q19 -21 5 -19 Q10 -26 -1 -25Z" />
          ) : f.style === 2 ? (
            <>
              {[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((n) => (
                <circle key={n} cx={Math.sin(n * 0.4) * 34} cy={-5 - Math.cos(n * 0.4) * 27} r="10" />
              ))}
              <g transform="translate(-28 -23)">
                {[0, 72, 144, 216, 288].map((a) => (
                  <ellipse key={a} transform={`rotate(${a})`} fill={cream} cy="-5" rx="3.5" ry="5" />
                ))}
                <circle r="4" fill={gold} />
              </g>
            </>
          ) : twins ? (
            <>
              {[-3, -2, -1, 0, 1, 2, 3].map((i) => (
                <ellipse key={i} cx={i * 9} cy={-26 + i * i * 0.45} rx="8" ry="12" />
              ))}
              <path d="M19 -26 L29 -16" stroke="#f44944" strokeLinecap="round" strokeWidth="4" />
            </>
          ) : bun ? (
            sides.map((s) => (
              <ellipse
                key={s}
                cx={s * 17}
                cy="-25"
                rx="22"
                ry="11"
                transform={`rotate(${s * 32} ${s * 17} -25)`}
              />
            ))
          ) : (
            <>
              <path d="M-34 0 Q-45 -42 -11 -41 Q17 -40 26 -49 Q35 -39 26 -32 Q39 -33 34 0 L24 -21 Q6 -10 -22 -18Z" />
              <path
                d="M-23 -24 Q-6 -19 14 -29"
                fill="none"
                stroke={cream}
                opacity=".2"
                strokeWidth="4"
                strokeLinecap="round"
              />
            </>
          )}
          {old && sides.map((s) => <ellipse key={s} cx={s * 31} cy="-11" fill="#c5ae9c" rx="4" ry="10" />)}
        </g>
        <g transform={`translate(${turn * 3} ${baby ? 1 : 0})`}>
          {sides.map((s) => (
            <g key={s} transform={`translate(${s * eyes} 0)`}>
              <ellipse fill="#de5358" opacity=".66" cx={s * 6} cy="8" rx="7" ry="3.7" />
              <ellipse fill={ink} cx={turn} rx="3.8" ry={4.3 + f.eyes * 0.27} />
              <circle fill={cream} cx={turn - 1} cy="-2" r="1.4" />
              {!baby && (
                <path
                  d={`M-5 ${-10 - s} Q0 ${quiet ? -10 : -13} 5 ${-10 + s}`}
                  stroke={hair[f.hair]}
                  strokeWidth="3"
                  strokeLinecap="round"
                  fill="none"
                />
              )}
              {specs && <circle r="10" fill="none" stroke={bun ? '#792648' : ink} strokeWidth="2" />}
              {f.freckles &&
                [0, 1, 2].map((n) => (
                  <circle key={n} cx={s * (n * 3 + 2)} cy={7 + (n % 2) * 2} r="1" fill="#783730" />
                ))}
            </g>
          ))}
          {specs && <path d={`M${10 - eyes} 0 H${eyes - 10}`} stroke={ink} strokeWidth="2" />}
          <ellipse cy="6" rx="5" ry="4" fill="#b94d39" opacity=".73" />
          <ellipse cy="5" rx="4" ry="2" fill="#ffa36b" opacity=".82" />
          <path
            d={`M-8 15 Q0 ${16 + smile} 8 15 Q0 ${16 + smile * 2.5} -8 15`}
            stroke={beard ? cream : '#68243a'}
            fill="#70243b"
            strokeLinecap="round"
            strokeWidth="2"
          />
          {beard &&
            sides.map((s) => (
              <ellipse
                key={s}
                fill={locks}
                cx={s * 7}
                cy="12"
                rx="8"
                ry="3.7"
                transform={`rotate(${s * 12} ${s * 7} 12)`}
              />
            ))}
        </g>
      </g>
    </g>
  );
}

export const Miniature = memo(
  function Miniature({ face, age }: { face: Face; age: AgeBand }) {
    return (
      <svg className="w-face" aria-hidden="true" viewBox="-52 -54 104 104" width="32" height="32">
        <circle cy="-2" r="52" fill="#ffcf85" />
        <Bust face={face} age={age} />
      </svg>
    );
  },
  (a, b) => a.age === b.age && JSON.stringify(a.face) === JSON.stringify(b.face),
);

function Village({ picture, ember }: { picture: Sitting; ember: boolean }) {
  const id = useId();
  const warm = picture.kind !== 'farewell' && picture.kind !== 'left';
  const winter = picture.season === 'winter';
  const autumn = picture.season === 'autumn';
  const ground = winter ? '#c1ccdf' : autumn ? '#d99050' : '#79af77';
  return (
    <>
      <defs>
        <linearGradient id={id} x2="0%" y2="100%">
          <stop stopColor={warm ? (ember ? '#ab4e55' : '#465888') : '#232648'} />
          <stop offset=".62" stopColor={warm ? (ember ? '#ffbf69' : '#a6c8dc') : '#777eaa'} />
          <stop offset="1" stopColor="#ffdc99" />
        </linearGradient>
      </defs>
      <path fill={`url(#${id})`} d="M0 0H320V180H0Z" />
      <circle cx="271" cy="35" r="28" fill={cream} opacity=".12" />
      <circle cx="271" cy="35" r="19" fill={cream} />
      <path fill="#66618a" d="M0 65L42 36L100 84L176 51L256 78L303 47L320 59V180H0" />
      <path fill="#eee3d6" d="M13 56L42 36L69 58L45 48L38 53L33 48Z" />
      <path fill="#344560" d="M0 75L68 60L174 102L320 63V180H0" />
      {[
        [7, 104],
        [77, 78],
        [209, 96],
        [278, 91],
      ].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path fill="#533647" d="M0 0H40V45H0Z" />
          <path fill={winter ? cream : '#b75741'} d="M-5 3L18 -14L45 3Z" />
          <path fill={gold} d="M6 10h6v9H6Z M16 10h6v9H16Z M26 10h6v9H26Z" />
        </g>
      ))}
      <path fill={ground} d="M0 124 Q100 116 177 140 Q253 116 320 120 V180H0" />
      {[10, 54, 253, 309].map((x, i) => (
        <g key={x} transform={`translate(${x} ${i % 2 ? 82 : 63})`}>
          <path fill="#174f56" d="M0 0L-15 29H-9L-23 54H-15L-29 79H29L15 54H23L9 29H15Z" />
          <path
            fill={winter ? '#dfefff' : autumn ? '#e9a446' : '#62a862'}
            d="M0 0L-13 25L0 18L13 25Z M-9 30L-18 47L1 38L17 47L9 30Z"
          />
        </g>
      ))}
      {winter &&
        flakes.map(({ x, y, r }) => <circle key={x} cx={x} cy={y} r={r} fill={cream} opacity=".8" />)}
    </>
  );
}

const order = { old: 0, grown: 1, young: 2, child: 3 };
export function portraitOrder(picture: Sitting) {
  return [...picture.subjects].sort((a, b) => order[a.age] - order[b.age]);
}

export function Portrait({
  album,
  picture,
  ember = false,
}: {
  album: Album;
  picture: Sitting;
  ember?: boolean;
}) {
  const group = portraitOrder(picture);
  const rows =
    picture.kind === 'birth' && group.length > 1
      ? [group.slice(0, -1), group.slice(-1)]
      : group.length > 3
        ? [group.slice(0, Math.ceil(group.length / 2)), group.slice(Math.ceil(group.length / 2))]
        : [group];
  return (
    <svg className="w-portrait" aria-hidden="true" viewBox="0 0 320 180" width="320" height="180">
      <Village ember={ember} picture={picture} />
      {rows.map((row, index) => {
        const size = Math.min(
          rows.length === 1 ? 1.55 : picture.kind === 'birth' ? 1.32 : 1.08,
          308 / (row.length * 88),
        );
        const width = size * 85;
        return row.map(({ id, age }, i) => {
          const face = album.faces[id];
          if (!face) return null;
          const x = 160 + (i - (row.length - 1) / 2) * width;
          const baby = picture.kind === 'birth' && id === picture.who;
          const scale = size * (baby ? 0.63 : age === 'child' ? 0.81 : 1);
          const front = index === 1;
          const y =
            picture.kind === 'birth'
              ? front
                ? 139
                : 79
              : rows.length > 1
                ? front
                  ? 134
                  : 62
                : 180 - scale * 56;
          const turn = picture.kind === 'refusal' && id === picture.who ? -1 : Math.sign(160 - x);
          return (
            <g key={id} transform={`translate(${x} ${y}) scale(${scale})`}>
              <Bust
                face={face}
                age={age}
                baby={baby}
                turn={turn}
                quiet={
                  picture.kind === 'farewell' ||
                  picture.kind === 'left' ||
                  (picture.kind === 'refusal' && id === picture.who)
                }
              />
            </g>
          );
        });
      })}
    </svg>
  );
}
