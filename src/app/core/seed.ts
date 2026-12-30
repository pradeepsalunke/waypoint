import type { Issue, Priority, SavedView, StatusId } from './model';
import { rankSeries } from './rank';

type Row = [string, StatusId, Priority, string | null, string[], string?];

// Ferryline is an invented ferry-booking company. None of this is real data.
const ROWS: Row[] = [
  ['Sold-out sailings can still be added to the basket', 'progress', 1, 'asha', ['bug'], 'Two people can hold the last car space at once. The second one only finds out at payment.\n\nHold the space for 10 minutes when it goes into the basket.'],
  ['Show sailing times in the port’s own time zone', 'progress', 2, 'ben', ['bug'], 'A 07:30 departure shows as 06:30 for anyone booking from another country.'],
  ['Let foot passengers add a bicycle', 'todo', 2, 'chidi', ['feature']],
  ['Timetable takes six seconds to load on 3G', 'review', 1, 'ben', ['speed'], 'Most of the wait is the full-year calendar. Load the visible month first.'],
  ['Rebuild the seat map for screen readers', 'todo', 2, 'dana', ['design', 'feature']],
  ['Refund email shows the wrong currency', 'review', 2, 'asha', ['bug']],
  ['Remember the last vehicle a customer booked', 'backlog', 3, null, ['feature']],
  ['Add wheelchair space count to each sailing', 'todo', 1, 'dana', ['feature']],
  ['Boarding pass is cut off when printed on A5', 'done', 3, 'chidi', ['bug', 'design']],
  ['Write the harbour staff guide for manual check-in', 'progress', 3, 'dana', ['docs']],
  ['Cancel button sits too close to Pay now', 'done', 2, 'asha', ['design']],
  ['Warn when the return sailing leaves before the outbound one arrives', 'todo', 2, 'ben', ['feature']],
  ['Search forgets the passenger count after going back', 'review', 3, 'chidi', ['bug']],
  ['Send a text when a sailing is delayed by over 20 minutes', 'backlog', 2, 'ben', ['feature']],
  ['Compress port photos to under 80 KB', 'done', 4, 'chidi', ['speed']],
  ['Price breakdown hides the fuel surcharge', 'todo', 1, 'asha', ['bug', 'design']],
  ['Support dogs in the cabin booking step', 'backlog', 3, null, ['feature']],
  ['Card payment fails when the postcode has a space', 'done', 1, 'ben', ['bug']],
  ['Document the sailing status codes', 'todo', 4, 'chidi', ['docs']],
  ['Let groups of ten or more ask for a quote', 'backlog', 3, 'dana', ['feature']],
  ['Dark theme makes the tide chart unreadable', 'todo', 3, 'dana', ['design', 'bug']],
  ['Cache the route list between visits', 'progress', 3, 'ben', ['speed']],
  ['Add a “next sailing” card to the home page', 'review', 3, 'asha', ['feature', 'design']],
  ['Vehicle length field accepts negative numbers', 'done', 2, 'chidi', ['bug']],
  ['Translate the safety notice into Welsh and Irish', 'backlog', 4, null, ['docs']],
  ['Booking reference is hard to read aloud over the phone', 'todo', 3, 'dana', ['design']],
  ['Offer the next available sailing when one is cancelled', 'backlog', 1, 'asha', ['feature']],
  ['Move the weather banner above the fold on phones', 'canceled', 4, 'dana', ['design']],
  ['Double charge when the Pay button is tapped twice', 'done', 1, 'ben', ['bug'], 'Fixed by giving each payment attempt one key, so a second tap returns the first result.'],
  ['Check-in queue slows down above 400 passengers', 'todo', 2, 'ben', ['speed']],
  ['Record why customers cancel', 'backlog', 0, null, []],
  ['Replace the old departures widget', 'canceled', 3, 'chidi', ['feature']],
  ['Explain luggage limits before payment', 'todo', 3, null, ['docs', 'design']],
  ['Lounge upgrade is offered on boats without a lounge', 'progress', 2, 'chidi', ['bug']],
  ['Keep the timetable usable without a connection', 'backlog', 2, null, ['feature', 'speed']],
  ['Name fields reject apostrophes', 'done', 2, 'asha', ['bug']],
];

export function seedIssues(now = Date.now()): Issue[] {
  const ranks = rankSeries(ROWS.length);
  return ROWS.map(([title, statusId, priority, assigneeId, labelIds, body], i) => ({
    id: `seed-${i + 1}`, key: i + 1, title, body: body ?? '', statusId, priority, assigneeId, labelIds,
    rank: ranks[i], createdAt: now - (ROWS.length - i) * 8.3e7, updatedAt: now - ((i * 7) % 19) * 2.9e7 - 6e5, deletedAt: null,
  }));
}

/** Stress data for checking that long lists stay fast. */
export function manyIssues(count: number, now = Date.now()): Issue[] {
  const ranks = rankSeries(count);
  return ranks.map((rank, i) => {
    const [title, statusId, priority, assigneeId, labelIds, body] = ROWS[(i * 7) % ROWS.length];
    return { id: `load-${i + 1}`, key: i + 1, title: i < ROWS.length ? title : `${title} (${i + 1})`, body: body ?? '', statusId, priority, assigneeId, labelIds, rank, createdAt: now - i * 6e4, updatedAt: now - i * 6e4, deletedAt: null };
  });
}

export const seedViews = (): SavedView[] => [
  { id: 'urgent', name: 'Urgent and open', query: { status: 'backlog,todo,progress,review', priority: '1' } },
  { id: 'bugs', name: 'Bug board', query: { view: 'board', label: 'bug' } },
];
