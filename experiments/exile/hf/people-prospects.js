// An empty pack can be a reason to walk. Only today's posted jobs,
// prices and announced journeys are visible. No future bid is reserved.
import { mealRequests, provisions } from '../frontier/relief-trade.js';
import { itinerary } from '../frontier/roadbook.js';
import { PLACES } from '../frontier/valley.js';
import { marker, mealQuote } from '../frontier/wayfarers.js';

export function prospects(w, c, available, ordinary, posts) {
  if (w.day === 1 || c.count) return ordinary;
  const home = mealQuote(w, c);
  const hungry = !c.meal && (!home || home.price > c.coin);
  if (!hungry && c.receipt?.units && c.receipt.day >= w.day - 1) return ordinary;
  const wanted = mealRequests(w, true);
  let walk, best = -Infinity;
  for (const q of available) {
    const { to, meters } = q.line;
    // Do not count a delivery fee before handover. Only an independent
    // seller spends their own money to buy the outgoing cargo.
    const spent = q.best?.fee ? 0 : q.best?.spent ?? 0;
    const price = hungry && mealQuote(w, { site: to })?.price;
    const food = price && price <= c.coin - spent ? price : 0;
    let jobs = 0, fee = 0;
    for (const kitchen of wanted) {
      const job = provisions(w, to, kitchen, 2);
      if (!job) continue;
      const route = itinerary(w, PLACES[to], kitchen);
      if (!route || route.water?.swim) continue;
      jobs++;
      fee = Math.max(fee, job.fee);
    }
    if (!jobs && !food) continue;
    const rivals = w.carriers.filter(a => a !== c && !a.count &&
      (a.trip?.to ?? a.site) === to && !posts?.[marker(a.trade)]?.deceased).length;
    // Discount an unbooked lead by the number of competing empty packs.
    // A meal is optional on arrival. Its full price is checked then.
    const wage = fee * (jobs / (1 + jobs + rivals));
    q.prospect = { food, wage };
    const score = (wage + Number(!!food)) / (1 + meters / 100);
    if (!q.best && score > best) {
      best = score;
      walk = q;
    }
  }
  if (!walk) return ordinary;
  return ordinary[0]?.best ? [...ordinary, walk] : [walk];
}
