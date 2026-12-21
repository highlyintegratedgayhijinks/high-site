// The projects still in the works. Their cards are in Home.astro with the
// rest, but only the dev-only /future/ views show them. Take a project off
// this list the day it ships.
export const soon = new Set([
  'dejanuit', 'burglarize', 'station-epsilon', 'wizards-bay',
  'iwanttoplaythisgame', 'shaperino',
  'liljunker', 'pizzaspin', 'tinyatlas', 'elevator', 'kana',
  'mundialazo', 'vexillomania', 'monica', 'shipshape-ios',
]);

/** Render the named slots a catalog shows, shipped ones only unless `future`. */
export async function renderCards(
  slots: { has(name: string): boolean; render(name: string): Promise<string> },
  ids: string[],
  future: boolean,
): Promise<Record<string, string>> {
  const shown = ids.filter((id) => (future || !soon.has(id)) && slots.has(id));
  return Object.fromEntries(await Promise.all(shown.map(async (id) => [id, await slots.render(id)])));
}
