// The message shown while the page is loading or when loading fails.

const status = document.getElementById("status");

export function showPage() {
  status.hidden = true;
  document.getElementById("charts").hidden = false;
}

export function showLoadError(error) {
  console.error(error);
  status.hidden = false;
  status.textContent = `Strani ni mogoče prikazati. ${error.message}`;
}
