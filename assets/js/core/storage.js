const STORAGE_PREFIX = "furwards:v1";

export function getVotes(year) {
  try { return JSON.parse(localStorage.getItem(`${STORAGE_PREFIX}:${year}`) || "{}"); }
  catch { return {}; }
}

export function saveVote(year, categoryId, nomineeId) {
  const votes = getVotes(year);
  if (Object.prototype.hasOwnProperty.call(votes, categoryId)) {
    throw new Error("Голос за эту номинацию уже учтён.");
  }
  votes[categoryId] = nomineeId;
  localStorage.setItem(`${STORAGE_PREFIX}:${year}`, JSON.stringify(votes));
  return votes;
}
