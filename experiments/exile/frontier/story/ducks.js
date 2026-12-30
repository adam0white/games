// A sketch goes into the family book. A willing second household can turn
// it into a signal on its own boat. The landing and public ferries never change.
import { learningRules } from '../rules.js';
import { option } from './scenes.js';

const fitting = drawing => drawing === 'door' ? 'bellPull' : 'duckBoard';
const installed = key => key === 'bellPull' || key === 'duckBoard';

export function passDucks(s, c) {
  if (!c.ducks) return {};
  if (s.generation === 1) {
    const answer = s.invitations?.tam?.choice;
    if (answer !== undefined) return { ducks: answer === 0 ? 'door' : 'beam' };
  }
  if (s.generation === 2 && installed(s.decisions.safety)) return { ducks: s.decisions.safety };
  return {};
}

// Only quote a working signal to a person standing at a staffed post.
// The relief boat leaves Bell Ferry with the first boat. Nobody has to hear
// a bell at the far end of the valley or keep a shared boat waiting.
export function crossingSignal(s, c, q) {
  const terms = c.ducks;
  if (!terms || c.record || c.deceased.includes(q.npc) || s.memorial?.[q.npc]) return;
  const { name, ducks } = s.lineage[0];
  const low = ducks === 'door' || ducks === 'bellPull';
  const paper = ['duck', s.seed, s.household, s.generation, ducks, c.day].join('.');
  if (s.generation === 2 && q.stage === 'safety' && terms.ready) {
    q.text = 'A loaded cart can tip a ferry. Who can stop the crossing? ' + name + ' drew the ducks at Tam’s chapel. ' +
      (low ? 'See how low that one sits on the door? Even a child could reach it.' : 'You could count all twelve from the back row.');
    q.objective = 'Show the smith ' + name + '’s drawing. Choose who can stop the boat.';
    q.choices.push(option(fitting(ducks),
      low ? 'Fit a low bell pull' : 'Make a folding duck sign',
      'Any passenger can stop your boat. Your successor can call a second boat.',
      low ? 'The smith bends the handle into a duck’s head. “One pull to stop. Two for a second boat.”' :
        'The smith paints twelve white ducks on a hinged board. “Raise them once to stop. Twice for a second boat.”',
      { cost: low ? { rope: 1 } : { wood: 1 }, disabled: terms.reserved, paper }));
  }
  if (s.generation === 2 && q.stage === 'riverLaw' && installed(s.decisions.safety)) {
    q.text = (low ? 'Six-year-old Marit rang your bell today.' : 'Six-year-old Marit raised all twelve ducks today.') +
      ' We stopped. “Count again!” she said. Her little brother was asleep under a sack. Where do we send the crews next?';
  }
  if (s.generation !== 3) return;
  if (q.stage === 'fleet' && terms.ready) {
    q.text += ' Marit’s boat is tied up beside ours. She knows ' + name + '’s signal.';
    q.objective = 'At Bell Ferry, ask about ' + name + '’s signal or choose another route.';
    q.choices.push(option('duckBoat', low ? 'Ring twice for Marit' : 'Raise the ducks twice for Marit',
      'Take two boats to Reed Marsh. There you can offer Marit 1 flatbread to bring the cargo home.',
      (low ? 'You pull the little iron beak twice.' : 'Twelve white ducks spring up, drop out of sight and rise again.') +
        ' Marit slips her line. “See you at Reed Marsh.”',
      { paper, ...(low ? { signal: 'bell' } : {}) }));
  }
  if (q.stage === 'pass' && s.decisions.fleet === 'duckBoat' && terms.ready) {
    q.text = 'The fire crews took the last three carts. You can carry the mill hands or the grain. Marit can stay for the grain if you’ve got supper for her.';
    q.objective = 'Meet both boats at Reed Marsh. Decide who takes the load.';
    q.choices.push(option('reliefBoat', 'Give Marit supper',
      'Take the workers home. Marit brings the grain in her boat.',
      'Marit takes the bread. She counts every passenger twice, then checks under the sacks. “You’d think my brother was still four.”',
      { cost: { bread: 1 }, disabled: c.bag.bread ? terms.reserved : 'Bring 1 flatbread for Marit.', paper }));
  }
  if (q.stage === 'riverLaw' && s.decisions.pass === 'reliefBoat')
    q.text = 'Marit got the grain home dry. Her brother asked for a job on the ferry. She handed him the passenger list. Where do we send them next?';
}

// Two bounded rows, each signed at handover. Once the first row ages
// out of the six-row book the second is only a memory, never a usable call.
export function validDucks(s, w) {
  const d = s.decisions;
  const marks = s.lineage.filter(g => g.ducks !== undefined);
  if (!marks.length) return !installed(d.safety) && d.fleet !== 'duckBoat' && d.pass !== 'reliefBoat';
  if (w && !learningRules(w) || s.day < 3 || marks.some(g => g.generation > 2)) return false;
  const sketch = marks.find(g => g.generation === 1)?.ducks;
  const signal = marks.find(g => g.generation === 2)?.ducks;
  if (sketch !== undefined && sketch !== 'door' && sketch !== 'beam') return false;
  const hasFirst = s.lineage.at(-1).generation === 1;
  if (signal !== undefined && (!installed(signal) || hasFirst && (!sketch || signal !== fitting(sketch)) ||
      s.memorial?.tam === 1)) return false;
  if (installed(d.safety) && (s.generation !== 2 || !d.pass || d.safety !== fitting(sketch) || s.memorial?.tam)) return false;
  if (d.fleet === 'duckBoat' && (s.generation !== 3 || !signal || s.memorial?.ivo || s.memorial?.ren)) return false;
  return d.pass !== 'reliefBoat' || d.fleet === 'duckBoat';
}
