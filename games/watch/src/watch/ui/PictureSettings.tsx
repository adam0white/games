import { useEffect, useState } from 'react';
import { SCENE_LOOKS, type SceneLook } from './scene/types.ts';

const LOOK_KEY = 'hf-watch-scene-look';
const SOUND_KEY = 'hf-watch-scene-sound';
const LABELS: Record<SceneLook, string> = { ink: 'Ink', ember: 'Ember', off: 'Off' };

function stored(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The preference still applies to this session.
  }
}

function readLook(): SceneLook {
  const value = stored(LOOK_KEY);
  return SCENE_LOOKS.find((look) => look === value) ?? 'ink';
}

const readSound = () => stored(SOUND_KEY) === '1';

export function usePictureSettings() {
  const [look, setLook] = useState(readLook);
  const [sound, setSound] = useState(readSound);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === LOOK_KEY || event.key === null) setLook(readLook());
      if (event.key === SOUND_KEY || event.key === null) setSound(readSound());
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  return {
    look,
    sound,
    changeLook: (next: SceneLook) => {
      setLook(next);
      store(LOOK_KEY, next);
    },
    changeSound: (next: boolean) => {
      setSound(next);
      store(SOUND_KEY, next ? '1' : '0');
    },
  };
}

export function PictureSettings({
  look,
  sound,
  changeLook,
  changeSound,
}: ReturnType<typeof usePictureSettings>) {
  return (
    <div className="w-picture-settings">
      <fieldset>
        <legend>Picture</legend>
        <div className="w-picture-choices">
          {SCENE_LOOKS.map((choice) => (
            <label key={choice}>
              <input
                type="radio"
                name="watch-picture"
                checked={look === choice}
                onChange={() => changeLook(choice)}
              />
              {LABELS[choice]}
            </label>
          ))}
        </div>
      </fieldset>
      <label>
        <input
          type="checkbox"
          role="switch"
          aria-checked={sound}
          checked={sound}
          onChange={(e) => changeSound(e.target.checked)}
        />
        Sound
      </label>
    </div>
  );
}
