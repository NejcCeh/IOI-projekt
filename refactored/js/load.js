// Loads every data file exactly once and shows whether that worked.

const status = document.getElementById("status");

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

export function showPage() {
  status.hidden = true;
  document.getElementById("charts").hidden = false;
}

export function showLoadError(error) {
  console.error(error);
  status.hidden = false;
  status.textContent = `Strani ni mogoče prikazati. ${error.message}`;
}
