import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { Album, Sitting } from '../sim/album.ts';
import type { Frame } from '../sim/view.ts';
import { Miniature, Portrait, portraitOrder } from './Portrait.tsx';

type Language = 'en' | 'tr';
export function albumLanguage(): Language {
  const query = new URLSearchParams(globalThis.location?.search).get('lang');
  if (query === 'tr' || query === 'en') return query;
  try {
    const saved = localStorage.getItem('kit:lang');
    if (saved === 'tr' || saved === 'en') return saved;
  } catch {
    /* A blocked store leaves the device language. */
  }
  const prefs = navigator.languages?.length ? navigator.languages : [navigator.language];
  return prefs
    .find((lang) => /^(tr|en)(-|$)/i.test(lang))
    ?.toLowerCase()
    .startsWith('tr')
    ? 'tr'
    : 'en';
}

const walls = {
  gate: ['the Gate', 'kapıda', 'kapıyı', 'kapıya'],
  west: ['the west wall', 'batı surunda', 'batı surunu', 'batı suruna'],
  east: ['the east wall', 'doğu surunda', 'doğu surunu', 'doğu suruna'],
  mill: ['the mill wall', 'değirmen surunda', 'değirmen surunu', 'değirmen suruna'],
} as const;
const title = { en: 'Village album', tr: 'Köy albümü' };
const date = (p: Sitting, tr: boolean) => {
  const year = tr ? `${p.year}. yıl` : `Year ${p.year}`;
  if (p.kind === 'thaw') return year + (tr ? ' · Karlar erirken' : ' · The thaw');
  return 'night' in p && p.night ? year + (tr ? ` · ${p.night}. gece` : ` · Night ${p.night}`) : year;
};

// Translate the recorded action, never a guessed motive or a consequence of the answer.
export function caption(album: Album, p: Sitting, lang: Language) {
  const tr = lang === 'tr',
    name = album.faces[p.who]?.name;
  switch (p.kind) {
    case 'arrival': {
      const others = p.subjects.filter((s) => s.id !== p.who).map((s) => album.faces[s.id]?.name);
      if (p.who === 'kian' && others.length)
        return tr
          ? `${name}, küçük kız kardeşi ${others[0]}’ya bakıyordu.`
          : `${name} was looking after his little sister, ${others[0]}.`;
      if (p.who === 'samira' && others.length === 2)
        return tr
          ? `${name} ve iki çocuğu, ${others.join(' ve ')}, ilk kışı burada karşıladı.`
          : `${name} and her children, ${others.join(' and ')}, were here on the first night.`;
      if (p.night) return tr ? `${name} nöbete katıldı.` : `${name} joined the watch.`;
      if (others.length === 2)
        return tr
          ? `${name} ve ${others[0]}, çocukları ${others[1]} ile köye geldi.`
          : `${name} and ${others[0]} came to the village with their child, ${others[1]}.`;
      return tr ? `${name} köye geldi.` : `${name} came to the village.`;
    }
    case 'birth': {
      const parents = p.subjects.slice(1).map((s) => album.faces[s.id]?.name);
      if (parents.length === 2)
        return tr
          ? `${parents.join(' ve ')} bir bebek sahibi oldu. Adı ${name}.`
          : `${parents.join(' and ')} had a baby, ${name}.`;
      return tr ? `${name} köyde doğdu.` : `${name} was born in the village.`;
    }
    case 'farewell':
      if (p.children.length) {
        const names = new Intl.ListFormat(lang).format(p.children.map((id) => album.faces[id]?.name ?? ''));
        const role = album.faces[p.who]?.female ? 'mother' : 'father';
        return tr
          ? `${name} öldüğünde ${p.children.length === 1 ? 'çocuğu' : 'çocukları'} ${names} köydeydi.`
          : `${name}, ${role} of ${names}, died.`;
      }
      return tr ? `${name} öldü.` : `${name} died.`;
    case 'left':
      return tr ? `${name} köyden ayrıldı.` : `${name} left the village.`;
    case 'thaw': {
      if (!p.turns) return tr ? `${name} bu kışı atlattı.` : `${name} lived through the winter.`;
      const { section } = p.turns;
      return tr
        ? `${name} bu kış${section ? ` ${walls[section][1]}` : ''} nöbet tuttu.`
        : `${name} stood quiet watch${section ? ` at ${walls[section][0]}` : ''} this winter.`;
    }
    case 'return':
      return tr
        ? `${name} aşağı indi. Sonra onu yine ${walls[p.section][1]} gördün.`
        : `${name} went down. Later you saw ${album.faces[p.who]?.female ? 'her' : 'him'} back at ${walls[p.section][0]}.`;
    case 'refusal': {
      const other = album.faces[p.other]?.name;
      const [where, , target, to] = walls[p.section];
      const request = {
        hold: [`hold ${where}`, `${target} tutmasını`],
        callback: [`return to ${where}`, `${to} dönmesini`],
        down: ['go down from the wall', 'surdan inmesini'],
        help: [`help ${other}`, `${other} için yardıma gitmesini`],
        carry: [`carry ${other} down`, `${other} adlı nöbetçiyi aşağı taşımasını`],
        cover: [`cover for ${other}`, `${other} yerine nöbet tutmasını`],
        relieve: [`relieve ${other}`, `nöbeti ${other} yerine devralmasını`],
      }[p.request];
      return tr
        ? `${name}, ${request[1]} istediğinde hayır dedi.`
        : `${name} said no when you asked ${album.faces[p.who]?.female ? 'her' : 'him'} to ${request[0]}.`;
    }
  }
}

interface Book {
  frame: Frame;
  lang: Language;
  ember: boolean;
  open: (start: number | string) => void;
}
export const AlbumContext = createContext<Book | null>(null);

export function Face({ who, name, text }: { who?: string; name?: string; text?: string }) {
  const book = useContext(AlbumContext);
  if (!book) return null;
  const { villagers, album } = book.frame;
  // Some old lines carry only a name. Leave ambiguous names unillustrated.
  const matches = !who && name ? Object.keys(album.faces).filter((id) => album.faces[id]?.name === name) : [];
  const id = who ?? (matches.length === 1 ? matches[0] : undefined);
  if (!id) return null;
  const face = album.faces[id];
  // Some alerts carry an internal actor ID even when the Keeper only heard a cry.
  if (!face || (text !== undefined && !text.includes(face.name))) return null;
  const age =
    villagers.find((v) => v.id === id)?.age ??
    album.pictures.find((p) => p.who === id)?.subjects.find((s) => s.id === id)?.age;
  return age === undefined ? null : <Miniature face={face} age={age} />;
}

function Print({ picture }: { picture: Sitting }) {
  const book = useContext(AlbumContext);
  if (!book) return null;
  const {
    frame: { album },
    lang,
    ember,
  } = book;
  return (
    <span className="w-print" lang={lang}>
      <Portrait album={album} picture={picture} ember={ember} />
      <span className="w-print-date">{date(picture, lang === 'tr')}</span>
      <strong>
        {portraitOrder(picture)
          .map((s) => album.faces[s.id]?.name)
          .join(' · ')}
      </strong>
      <span className="w-caption">{caption(album, picture, lang)}</span>
    </span>
  );
}

export function AlbumLink({ kind, who }: { kind?: Sitting['kind'] | 'dawn'; who?: string }) {
  const book = useContext(AlbumContext);
  if (!book) return null;
  const { frame, lang, open } = book;
  const index = frame.album.pictures.findIndex((p) => {
    if (kind === 'dawn')
      return (
        (p.kind === 'refusal' || p.kind === 'return') &&
        p.year === frame.year &&
        p.night === frame.winter?.night
      );
    if (kind === 'thaw') return p.kind === kind && p.year === frame.year;
    if (kind) return p.kind === kind && p.who === who;
    return !who || p.subjects.some((s) => s.id === who);
  });
  const picture = frame.album.pictures[index];
  if (!picture) return null;
  const name = who && frame.album.faces[who]?.name;
  const label = name ? (lang === 'tr' ? `${name} · Fotoğraflar` : `Pictures of ${name}`) : title[lang];
  return (
    <button
      type="button"
      lang={lang}
      className={kind ? 'w-kept' : 'w-menu-row'}
      onClick={() => open(!kind && who ? who : index)}
    >
      {kind && <Print picture={picture} />}
      <span>{kind ? (lang === 'tr' ? 'Albümde gör' : 'See in the village album') : label}</span>
      <span aria-hidden="true"> ›</span>
    </button>
  );
}

function filterOptions(album: Album) {
  const pictured = new Set(album.pictures.flatMap((p) => p.subjects.map((s) => s.id)));
  const people = Object.entries(album.faces).filter(([id]) => pictured.has(id));
  const counts = new Map<string, number>();
  for (const [, { name }] of people) counts.set(name, (counts.get(name) ?? 0) + 1);
  const seen = new Map<string, number>();
  return people.map(([id, { name }]) => {
    const n = (seen.get(name) ?? 0) + 1;
    seen.set(name, n);
    return (
      <option key={id} value={id}>
        {counts.get(name) === 1 ? name : `${name} (${n})`}
      </option>
    );
  });
}

export function AlbumPage({ start, onClose }: { start: number | string; onClose: () => void }) {
  const book = useContext(AlbumContext);
  const box = useRef<HTMLDialogElement>(null);
  const [index, select] = useState(typeof start === 'number' ? start : 0);
  const [person, setPerson] = useState(typeof start === 'string' ? start : '');
  useEffect(() => box.current?.showModal(), []);
  if (!book) return null;
  const {
    frame: { album },
    lang,
  } = book;
  const tr = lang === 'tr';
  const list = album.pictures.filter((p) => !person || p.subjects.some((s) => s.id === person));
  const picture = list[index] ?? list[0];
  return (
    <dialog className="w-album" lang={lang} aria-label={title[lang]} ref={box} onClose={onClose}>
      <header>
        <h2>{title[lang]}</h2>
        <button type="button" className="w-secondary" onClick={() => box.current?.close()}>
          {tr ? 'Kapat' : 'Close'}
        </button>
      </header>
      <select
        aria-label={tr ? 'Kişi seç' : 'Choose a villager'}
        value={person}
        onChange={(e) => {
          setPerson(e.target.value);
          select(0);
        }}
      >
        <option value="">{tr ? 'Tüm köy' : 'Whole village'}</option>
        {filterOptions(album)}
      </select>
      <div aria-live="polite">{picture && <Print picture={picture} />}</div>
      <footer>
        <button type="button" className="w-secondary" disabled={!index} onClick={() => select(index - 1)}>
          ‹ {tr ? 'Daha yeni' : 'Newer'}
        </button>
        <span>
          {index + 1} / {list.length}
        </span>
        <button
          type="button"
          className="w-secondary"
          disabled={index + 1 >= list.length}
          onClick={() => select(index + 1)}
        >
          {tr ? 'Daha eski' : 'Older'} ›
        </button>
      </footer>
    </dialog>
  );
}
