/**
 * Array methods for callbacks that query the database. They run one item at a time and in order, as the
 * built-in methods do, so results and side effects stay predictable.
 */
type Step<T, R> = (item: T, index: number, list: readonly T[]) => R | Promise<R>;

export async function mapAsync<T, R>(list: readonly T[], callback: Step<T, R>): Promise<R[]> {
  const results: R[] = [];
  for (const [index, item] of list.entries()) results.push(await callback(item, index, list));
  return results;
}

export async function flatMapAsync<T, R>(list: readonly T[], callback: Step<T, R | R[]>): Promise<R[]> {
  return (await mapAsync(list, callback)).flat() as R[];
}

export async function forEachAsync<T>(list: readonly T[], callback: Step<T, unknown>): Promise<void> {
  for (const [index, item] of list.entries()) await callback(item, index, list);
}

export async function filterAsync<T>(list: readonly T[], callback: Step<T, unknown>): Promise<T[]> {
  const results: T[] = [];
  for (const [index, item] of list.entries()) if (await callback(item, index, list)) results.push(item);
  return results;
}

export async function findAsync<T>(list: readonly T[], callback: Step<T, unknown>): Promise<T | undefined> {
  for (const [index, item] of list.entries()) if (await callback(item, index, list)) return item;
  return undefined;
}

export async function someAsync<T>(list: readonly T[], callback: Step<T, unknown>): Promise<boolean> {
  for (const [index, item] of list.entries()) if (await callback(item, index, list)) return true;
  return false;
}

export async function everyAsync<T>(list: readonly T[], callback: Step<T, unknown>): Promise<boolean> {
  for (const [index, item] of list.entries()) if (!(await callback(item, index, list))) return false;
  return true;
}
