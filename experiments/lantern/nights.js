// Lantern's story nights as data (round eighteen-A; owner, 2026-12-04: "Turn the nights' increasing difficulty are just required
// modifiers, too, no?"). Each night 1 to 50 is a base stack: the values sim.js reads for that night. A player's knobs (mods/) multiply on
// top of them. The endless river, Today's river and the tower keep their own formulas in sim.js; only story nights read this table.
// Columns:
//   grade     the night's place on the difficulty gradient (kit/curve.js grade; shown, not read by the sim)
//   pace      the river's pace (speed and flame drain both scale with it; a rebirth multiplies it)
//   spacing   rock rows come this many times as often as on night 1
//   narrow    how much narrower the river runs (a share of the screen width)
//   swing     the chance a lone rock swings, before the late-river extra
//   ice       the chance a row is an ice floe (from the night 'ice' is in hazards)
//   ember     the chance a row has an ember beside it
//   burn      the flame's drain against the plain night (1)
//   falls     where waterfalls start, as shares of the river; fallLen their length in river units; fallPeak the extra speed at the top
//   hazards   what the night has, by name (mods/index.js HAZARDS has the night each one first comes)
// The rows of round eighteen-A's first commit were the old formulas' own numbers (bots.mjs parity: 0 ticks differ). Changed since, with
// the before and after per night in NOTES.md ("Round eighteen-A"): fallLen 3 -> 6 and fallPeak 0.7 -> 0.45, a gentler waterfall
// whose longer rock-free stretch takes about 4% of the rows from nights 5-15 and 9% from 16-50; ember 0.62 -> 0.645 (nights 5-15) and
// from 0.68 on night 16 to 0.76 on night 50 puts back the embers those rows carried (a night-50 save that bought stats earns no
// fewer embers than before: scripts/lantern-round18.test.mjs).
const N = [
  null,
  {n: 1, grade: 0, pace: 1, spacing: 1, narrow: 0, swing: 0, ice: 0.3, ember: 0.62, burn: 1, falls: [], fallLen: 6, fallPeak: 0.45, hazards: ''},
  {n: 2, grade: 0.0246926125903715, pace: 1.0446490791438527, spacing: 1.0165270283723244, narrow: 0.00041214534594325586, swing: 0.08962671459345423, ice: 0.18, ember: 0.62, burn: 1, falls: [], fallLen: 6, fallPeak: 0.45, hazards: 'ice'},
  {n: 3, grade: 0.09531017980432487, pace: 1.1664192949907237, spacing: 1.061600742115028, narrow: 0.0015361781076066797, swing: 0.2667463098951333, ice: 0.3, ember: 0.62, burn: 1, falls: [], fallLen: 6, fallPeak: 0.45, hazards: 'ice'},
  {n: 4, grade: 0.13976194237515868, pace: 1.2387755102040816, spacing: 1.0883836734693877, narrow: 0.002204081632653062, swing: 0.3365491130769163, ice: 0.3, ember: 0.62, burn: 1, falls: [], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob'},
  {n: 5, grade: 0.18232155679395462, pace: 1.3051020408163265, spacing: 1.112934693877551, narrow: 0.0028163265306122443, swing: 0.3837159803193111, ice: 0.3, ember: 0.645, burn: 1, falls: [0.5], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall'},
  {n: 6, grade: 0.22314355131420976, pace: 1.3661224489795918, spacing: 1.1355216326530613, narrow: 0.003379591836734693, swing: 0.41611392, ice: 0.3, ember: 0.645, burn: 1, falls: [0.5], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log'},
  {n: 7, grade: 0.26236426446749106, pace: 1.422448979591837, spacing: 1.156371114599686, narrow: 0.003899529042386187, swing: 0.4387052630079872, ice: 0.3, ember: 0.645, burn: 1, falls: [0.5], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog'},
  {n: 8, grade: 0.30010459245033805, pace: 1.4746031746031747, spacing: 1.1756761904761905, narrow: 0.004380952380952381, swing: 0.4546789611331565, ice: 0.3, ember: 0.645, burn: 1, falls: [0.5], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool'},
  {n: 9, grade: 0.33647223662121295, pace: 1.5230320699708457, spacing: 1.193602332361516, narrow: 0.004827988338192422, swing: 0.4661198192270644, ice: 0.3, ember: 0.645, burn: 1, falls: [0.5], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind'},
  {n: 10, grade: 0.37156355643248307, pace: 1.5681210415200564, spacing: 1.2102921885995777, narrow: 0.005244194229415905, swing: 0.47441261012900476, ice: 0.3, ember: 0.645, burn: 1, falls: [0.5], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp'},
  {n: 11, grade: 0.4054651081081644, pace: 1.610204081632653, spacing: 1.2258693877551021, narrow: 0.00563265306122449, swing: 0.4804907788446883, ice: 0.3, ember: 0.645, burn: 1, falls: [0.5], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate'},
  {n: 12, grade: 0.4382549309311553, pace: 1.6495720868992758, spacing: 1.2404416063199473, narrow: 0.005996050032916393, swing: 0.4849922212356635, ice: 0.3, ember: 0.645, burn: 1, falls: [0.5], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser'},
  {n: 13, grade: 0.4700036292457356, pace: 1.6864795918367346, spacing: 1.2541030612244897, narrow: 0.006336734693877551, swing: 0.4883584678173065, ice: 0.3, ember: 0.645, burn: 1, falls: [0.5], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain'},
  {n: 14, grade: 0.5007752879124893, pace: 1.7211502782931354, spacing: 1.2669365491651206, narrow: 0.006656771799628942, swing: 0.49089880434890326, ice: 0.3, ember: 0.645, burn: 1, falls: [0.5], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide'},
  {n: 15, grade: 0.5306282510621704, pace: 1.753781512605042, spacing: 1.2790151260504201, narrow: 0.00695798319327731, swing: 0.49283231958351575, ice: 0.3, ember: 0.645, burn: 1, falls: [0.5], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden'},
  {n: 16, grade: 0.5596157879354227, pace: 1.7845481049562684, spacing: 1.290403498542274, narrow: 0.0072419825072886305, swing: 0.49431584889053415, ice: 0.3, ember: 0.68, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden'},
  {n: 17, grade: 0.5877866649021191, pace: 1.8136054421768706, spacing: 1.3011591836734693, narrow: 0.007510204081632653, swing: 0.4954627786864417, ice: 0.3, ember: 0.6824, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner'},
  {n: 18, grade: 0.6151856390902335, pace: 1.8410921125206838, spacing: 1.3113334804191945, narrow: 0.00776392719249862, swing: 0.4963558505699695, ice: 0.3, ember: 0.6847, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser'},
  {n: 19, grade: 0.6418538861723948, pace: 1.8671321160042966, spacing: 1.3209722878625134, narrow: 0.008004296455424276, swing: 0.4970559770126389, ice: 0.3, ember: 0.6871, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash'},
  {n: 20, grade: 0.6678293725756554, pace: 1.8918367346938776, spacing: 1.330116797488226, narrow: 0.008232339089481948, swing: 0.49760837484073234, ice: 0.3, ember: 0.6894, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 21, grade: 0.6931471805599453, pace: 1.9153061224489796, spacing: 1.338804081632653, narrow: 0.008448979591836735, swing: 0.498046875, ice: 0.3, ember: 0.6918, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 22, grade: 0.7178397931503169, pace: 1.937630662020906, spacing: 1.3470675958188152, narrow: 0.008655052264808363, swing: 0.49839697935388066, ice: 0.3, ember: 0.6941, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 23, grade: 0.7419373447293773, pace: 1.9588921282798835, spacing: 1.354937609329446, narrow: 0.00885131195335277, swing: 0.4986780481210377, ice: 0.3, ember: 0.6965, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 24, grade: 0.7654678421395714, pace: 1.9791646891314665, spacing: 1.3624415757000474, narrow: 0.009038443284290461, swing: 0.49890487845040354, ice: 0.3, ember: 0.6988, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 25, grade: 0.7884573603642702, pace: 1.9985157699443414, spacing: 1.369604452690167, narrow: 0.009217068645640075, swing: 0.4990888527730279, ice: 0.3, ember: 0.7012, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 26, grade: 0.8109302162163288, pace: 2.0170068027210886, spacing: 1.3764489795918367, narrow: 0.009387755102040818, swing: 0.4992387805798263, ice: 0.3, ember: 0.7035, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 27, grade: 0.832909122935104, pace: 2.03469387755102, spacing: 1.3829959183673468, narrow: 0.009551020408163266, swing: 0.4993615199729567, ice: 0.3, ember: 0.7059, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 28, grade: 0.8544153281560676, pace: 2.0516283108988276, spacing: 1.3892642640034736, narrow: 0.009707338254450717, swing: 0.49946243980084637, ice: 0.3, ember: 0.7082, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 29, grade: 0.8754687373538999, pace: 2.067857142857143, spacing: 1.3952714285714285, narrow: 0.009857142857142856, swing: 0.4995457655481223, ice: 0.3, ember: 0.7106, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 30, grade: 0.8960880245566356, pace: 2.083423573511037, spacing: 1.4010334027488545, narrow: 0.010000832986255728, swing: 0.49961483986574123, ice: 0.3, ember: 0.7129, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 31, grade: 0.9162907318741551, pace: 2.0983673469387756, spacing: 1.4065648979591836, narrow: 0.010138775510204083, swing: 0.49967232, ice: 0.3, ember: 0.7153, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 32, grade: 0.9360933591703348, pace: 2.1127250900360144, spacing: 1.4118794717887153, narrow: 0.010271308523409364, swing: 0.49972032827516844, ice: 0.3, ember: 0.7176, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 33, grade: 0.9555114450274365, pace: 2.126530612244898, spacing: 1.4169896389324959, narrow: 0.010398744113029828, swing: 0.49976056743362496, ice: 0.3, ember: 0.72, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 34, grade: 0.9745596399981308, pace: 2.139815171351559, spacing: 1.4219069695802848, narrow: 0.010521370812475932, swing: 0.4997944095141587, ice: 0.3, ember: 0.7224, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 35, grade: 0.9932517730102834, pace: 2.152607709750567, spacing: 1.4266421768707482, narrow: 0.010639455782312925, swing: 0.4998229646919264, ice: 0.3, ember: 0.7247, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 36, grade: 1.0116009116784799, pace: 2.164935064935065, spacing: 1.4312051948051947, narrow: 0.010753246753246754, swing: 0.4998471348616529, ice: 0.3, ember: 0.7271, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 37, grade: 1.0296194171811583, pace: 2.1768221574344024, spacing: 1.435605247813411, narrow: 0.010862973760932947, swing: 0.4998676555438557, ice: 0.3, ember: 0.7294, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 38, grade: 1.0473189942805592, pace: 2.1882921589688507, spacing: 1.4398509129967776, narrow: 0.010968850698174007, swing: 0.4998851288089065, ice: 0.3, ember: 0.7318, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 39, grade: 1.0647107369924282, pace: 2.1993666432090078, spacing: 1.4439501759324418, narrow: 0.011071076706544686, swing: 0.49990004925831644, ice: 0.3, ember: 0.7341, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 40, grade: 1.0818051703517284, pace: 2.210065721203736, spacing: 1.4479104808024903, narrow: 0.011169837426496023, swing: 0.4999128246145088, ice: 0.3, ember: 0.7365, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 41, grade: 1.0986122886681096, pace: 2.220408163265306, spacing: 1.4517387755102038, narrow: 0.011265306122448979, swing: 0.49992379210486204, ice: 0.3, ember: 0.7388, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 42, grade: 1.1151415906193203, pace: 2.2304115088658416, spacing: 1.4554415523586484, narrow: 0.01135764469722315, swing: 0.49993323155074326, ice: 0.3, ember: 0.7412, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 43, grade: 1.1314021114911006, pace: 2.2400921658986173, spacing: 1.4590248847926266, narrow: 0.011447004608294932, swing: 0.4999413758642018, ice: 0.3, ember: 0.7435, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 44, grade: 1.1474024528375417, pace: 2.2494655004859085, spacing: 1.4624944606413992, narrow: 0.011533527696793004, swing: 0.4999484194968733, ice: 0.3, ember: 0.7459, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 45, grade: 1.1631508098056809, pace: 2.258545918367347, spacing: 1.4658556122448978, narrow: 0.01161734693877551, swing: 0.49995452526491135, ice: 0.3, ember: 0.7482, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 46, grade: 1.1786549963416462, pace: 2.26734693877551, spacing: 1.469113343799058, narrow: 0.011698587127158554, swing: 0.49995982988116494, ice: 0.3, ember: 0.7506, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 47, grade: 1.1939224684724346, pace: 2.275881261595547, spacing: 1.4722723562152131, narrow: 0.011777365491651206, swing: 0.4999644484544879, ice: 0.3, ember: 0.7529, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 48, grade: 1.208960345836975, pace: 2.2841608285105086, spacing: 1.4753370697532744, narrow: 0.011853792263173926, swing: 0.4999684781608893, ice: 0.3, ember: 0.7553, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 49, grade: 1.2237754316221157, pace: 2.2921968787515006, spacing: 1.478311644657863, narrow: 0.01192797118847539, swing: 0.4999720012483731, ice: 0.3, ember: 0.7576, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
  {n: 50, grade: 1.2383742310432684, pace: 2.3, spacing: 1.4811999999999999, narrow: 0.012, swing: 0.49997508750389835, ice: 0.3, ember: 0.76, burn: 1, falls: [0.5,0.8], fallLen: 6, fallPeak: 0.45, hazards: 'ice bob fall log fog pool wind wisp gate chaser rain slide hidden spinner geyser flash isle'},
];
export const NIGHT_TABLE = N.map(r => r && Object.freeze({ ...r, has: Object.freeze(Object.fromEntries(r.hazards.split(' ').filter(Boolean).map(h => [h, true]))), falls: Object.freeze([...r.falls]) }));

// Round eighteen-B (owner: "knob for more nights that auto push the limits"): the nights past 50. Night 50 + x moves each value from
// night 50's own along a saturating curve, v50 + (cap - v50)(1 - e^(-x/tau)), so every night is a little harder than the one before and
// no night is ever beyond what the sim can step. The caps were checked with bots (NOTES.md "Round eighteen-B"):
//   pace 2.6     at the river's end with a waterfall the boat moves 1.24 x 2.6 x 1.45 / 60 = 0.078 a tick, under the 0.08 a smallest
//                rock and the boat span together, so a boat does not pass through a rock between two ticks
//   narrow 0.04  the pinch keeps a half width of 0.125, more than five boats
//   swing 0.7    the night card's own ceiling; ice 0.45, ember 0.84, burn 1.4, spacing 1.9
// Waterfalls: a third at 0.3 from night 60, a fourth at 0.1 from night 75, a last one at 0.98 from night 90 (each fall's ride ends before
// the next one's lookahead starts, so no fall is cut short). Every hazard is on. Any whole night above 50 has a row; rows are cached.
const LAST = N[50];
const CAP = { pace: [2.6, 40], spacing: [1.9, 60], narrow: [0.04, 80], swing: [0.7, 60], ice: [0.45, 60], ember: [0.84, 60], burn: [1.4, 60] };
const made = new Map();
function beyond(n) {
  const x = n - 50, row = { n, grade: LAST.grade + Math.log(n / 50), fallLen: LAST.fallLen, fallPeak: LAST.fallPeak, hazards: LAST.hazards };
  for (const [k, [cap, tau]] of Object.entries(CAP)) row[k] = LAST[k] + (cap - LAST[k]) * -Math.expm1(-x / tau);
  row.falls = [...(x >= 25 ? [0.1] : []), ...(x >= 10 ? [0.3] : []), 0.5, 0.8, ...(x >= 40 ? [0.98] : [])];
  return Object.freeze({ ...row, has: NIGHT_TABLE[50].has, falls: Object.freeze(row.falls) });
}
// A story night's row: the table for 1 to 50, a made row for any whole night above it, and null otherwise.
export function nightAt(n) {
  if (!Number.isSafeInteger(n) || n < 1) return null;
  if (n <= 50) return NIGHT_TABLE[n];
  let row = made.get(n);
  if (!row) { if (made.size > 256) made.clear(); row = beyond(n); made.set(n, row); }
  return row;
}
