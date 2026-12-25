const entrance = document.querySelector(".entrance");
const entry = document.querySelector(".door-entry");
let entering = false;

function openDoors(event) {
  event.preventDefault();
  if (entering) return;
  entering = true;
  entrance.classList.add("doors-opening");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  setTimeout(() => location.assign(entry.href), reducedMotion ? 0 : 850);
}

document.querySelectorAll(".wood-door, .door-entry").forEach(control => {
  control.addEventListener("click", openDoors);
});
