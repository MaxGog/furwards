import { getVotes, saveVote } from "../core/storage.js";

function waitForTransition(element, propertyName, fallbackDuration) {
  return new Promise(resolve => {
    let timeoutId;
    const finish = () => {
      element.removeEventListener("transitionend", onTransitionEnd);
      window.clearTimeout(timeoutId);
      resolve();
    };
    const onTransitionEnd = event => {
      if (event.target === element && event.propertyName === propertyName) finish();
    };
    element.addEventListener("transitionend", onTransitionEnd);
    timeoutId = window.setTimeout(finish, fallbackDuration);
  });
}

export function initVoting(season) {
  const panel = document.querySelector("#nominees-panel");
  const status = document.querySelector("#vote-status");
  const dialog = document.querySelector("#vote-dialog");
  const dialogStatus = dialog.querySelector("#vote-dialog-status");
  const spinner = dialog.querySelector(".vote-dialog-spinner");
  const successMark = dialog.querySelector(".vote-dialog-check");
  const closeButton = dialog.querySelector(".vote-dialog-close");
  let votePending = false;

  closeButton.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", event => {
    if (votePending) event.preventDefault();
  });

  panel.addEventListener("click", async event => {
    const button = event.target.closest("[data-vote]");
    if (!button || !panel.contains(button)) return;

    const { categoryId, nomineeId } = button.dataset;
    if (votePending || getVotes(season.year)[categoryId]) return;

    const card = button.closest(".fursona-card");
    const categoryButtons = [...panel.querySelectorAll("[data-vote]")]
      .filter(otherButton => otherButton.dataset.categoryId === categoryId);
    categoryButtons.forEach(categoryButton => {
      categoryButton.disabled = true;
    });
    card.classList.add("is-opening");
    status.textContent = "";
    spinner.hidden = false;
    successMark.hidden = true;
    closeButton.hidden = true;
    dialogStatus.textContent = "Засчитываем голос…";
    votePending = true;

    try {
      await waitForTransition(card.querySelector(".fursona-foil"), "transform", 900);
      dialog.showModal();
      await new Promise(resolve => window.setTimeout(resolve, 650));
      saveVote(season.year, categoryId, nomineeId);
      categoryButtons.forEach(otherButton => {
        const isSelected = otherButton.dataset.nomineeId === nomineeId;
        const otherCard = otherButton.closest(".fursona-card");
        otherButton.setAttribute("aria-pressed", String(isSelected));
        otherButton.querySelector(".vote-label").textContent = isSelected ? "Голос учтён" : "Голос закрыт";
        otherButton.disabled = true;
        otherCard.classList.toggle("has-vote", isSelected);
        otherCard.classList.toggle("is-open", isSelected);
      });
      card.classList.remove("is-opening");
      card.classList.add("is-open", "has-vote");
      status.textContent = `Голос за «${card.querySelector("h3").textContent}» засчитан. Повторный голос из этого браузера заблокирован.`;
      spinner.hidden = true;
      successMark.hidden = false;
      dialogStatus.textContent = "Голос учтён. Повторный голос из этого браузера заблокирован.";
      closeButton.hidden = false;
    } catch (error) {
      console.error(error);
      card.classList.remove("is-opening");
      status.textContent = "Голос учтён. Повторный голос из этого браузера заблокирован.";
      spinner.hidden = true;
      dialogStatus.textContent = "Голос учтён. Повторный голос из этого браузера заблокирован.";
      closeButton.hidden = false;
      categoryButtons.forEach(categoryButton => {
        categoryButton.disabled = false;
      });
    } finally {
      votePending = false;
    }
  });
}
