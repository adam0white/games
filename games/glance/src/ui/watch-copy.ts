export const durationWords = () =>
  'You work five nights, Monday to Friday. What you leave behind the dam each morning is still there the next night.';
export const firstWatch = {
  goal: 'Keep the water below the top of the dam. Keep the town dry, or warn people before it floods.',
  level: 'First, find out how high the water is. Tap to ask Dai. Hold the button to insist.',
  gate: 'Opening the gate lets water out of the dam. Let out too much at once, and the river floods the town.',
};
export const catchWords = () =>
  'A wrong figure counts as caught if you had it read again within twenty minutes, if lightning showed the wall within twenty minutes, or if you had marked it as doubtful.';

/** The first watch prints this line above the desk. Later watches omit it. */
export const watchGoal = (night: number) =>
  night === 1 ? 'Keep the water in the dam and the town dry.' : '';

/** Match the report on the desk. Without a reading the player can try every position. */
export const gateTargets = (turns: number, reported?: number) =>
  Array.from({ length: turns + 1 }, (_, t) => t).filter((t) => t !== reported);
