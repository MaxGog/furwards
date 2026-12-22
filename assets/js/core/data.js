const DATA_ROOT = "./data";

export async function loadSiteConfig() {
  const response = await fetch(`${DATA_ROOT}/site.json`);
  if (!response.ok) throw new Error("Не удалось загрузить site.json");
  return response.json();
}

export async function loadYearData(year) {
  const response = await fetch(`${DATA_ROOT}/years/${year}.json`);
  if (!response.ok) throw new Error(`Не удалось загрузить сезон ${year}`);
  return response.json();
}

export async function loadActiveSeason() {
  const response = await fetch(`${DATA_ROOT}/years.json`);
  if (!response.ok) throw new Error("Не удалось загрузить список сезонов");
  const { activeYear } = await response.json();
  return loadYearData(activeYear);
}
