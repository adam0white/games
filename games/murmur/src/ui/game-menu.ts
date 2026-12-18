/** The shared menu order. Each story supplies its own controls and binds its own events. */
export function gameMenuSections({
  pictures,
  sound,
  guide,
  pace,
  feedback,
  title,
  games,
  tools,
}: {
  pictures: string;
  sound: string;
  guide: string;
  pace?: string;
  feedback: string;
  title?: string;
  games: string;
  tools: string;
}): string {
  return `<div class="game-menu-sections">
    <section><h3>Pictures</h3>${pictures}</section>
    <section><h3>Sound</h3>${sound}</section>
    <section><h3>Guide (hints)</h3>${guide}</section>
    ${pace ? `<section><h3>Pace and timer</h3>${pace}</section>` : ''}
    <section><h3>${feedback}</h3></section>
    ${title ? `<section><h3>${title}</h3></section>` : ''}
    <section><h3>${games}</h3></section>
    <details class="more-tools"><summary>More tools</summary>${tools}</details>
  </div>`;
}
