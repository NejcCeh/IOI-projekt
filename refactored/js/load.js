// Loads every data file exactly once.

async function loadJson(path) {
  try {
    const response = await fetch(path);
    if (!response.ok) {
      throw new Error(`HTTP status ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    // The user gets a readable message, the console keeps the real reason.
    throw new Error(`Datoteke ${path} ni mogoče naložiti.`, { cause: error });
  }
}

export async function loadFiles() {
  const [data, world] = await Promise.all([
    loadJson("data/data.json"),
    loadJson("data/world.json"),
  ]);
  return { data, world };
}
