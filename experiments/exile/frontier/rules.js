// A missing edition identifies HF 5.1.3. Practice uses the new resident
// clock without creating a traveller or changing the length of the ride.
export const LEARNING_HF='5.2.0';
export const learningRules=w=>w.lived===1&&w.hf===LEARNING_HF;
// A 2.2 household has traveller practice but no lessons with the smith.
export const priorRules=w=>w.lived!==1?' · Earlier rules':w.hf===undefined?' · 2.2 rules':'';
