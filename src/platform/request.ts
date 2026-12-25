/** `fetch` whose own failure (no response) has a Ukrainian message. */
export async function request(url: string, init: RequestInit) {
  try {
    return await fetch(url, init);
  } catch {
    throw new Error("Помилка мережі");
  }
}
