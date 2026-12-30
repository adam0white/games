// A missing engine identifies HF 5.1.3. A run stays on its exact build.
export const LEARNING_HF='5.2.0';
export const CURRENT_HF='5.3.1';
// The new camp layout and physiology share one rules edition. A successor
// in the same world keeps it. New Game+ starts a different world.
export const CURRENT_RULES=24;
export const currentRules=w=>w?.rules===CURRENT_RULES;
export const learningRules=w=>w.lived===1&&
  (w.rules===undefined?w.hf===LEARNING_HF:currentRules(w)&&w.hf===CURRENT_HF);
export const priorRules=w=>w.lived!==1?' · Earlier rules':w.hf===undefined?' · 2.2 rules':currentRules(w)?'':' · 2.3 rules';
