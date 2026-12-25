// Decorative café controls work independently of the ordering session.
const scene = document.querySelector(".hero-scene");
const lamp = document.querySelector("#lamp-toggle");
const fan = document.querySelector("#fan-toggle");
lamp.addEventListener("click", () => {
  const on = lamp.getAttribute("aria-pressed") !== "true";
  lamp.setAttribute("aria-pressed", String(on));
  scene.classList.toggle("lights-off", !on);
  lamp.querySelector("span").textContent = on ? "Lights on" : "Lights off";
});
fan.addEventListener("click", () => {
  const on = fan.getAttribute("aria-pressed") !== "true";
  fan.setAttribute("aria-pressed", String(on));
  scene.classList.toggle("fan-stopped", !on);
  fan.querySelector(".fan-label").textContent = on ? "Fan on" : "Fan off";
});

const stories = {
  banana: {
    title: "Banana leaf meal",
    region: "Tamil Nadu · South India",
    text: "Serving food on a banana leaf is a long-standing practice across southern India. In Tamil meals, rice, vegetable sides, sambar and rasam are often served together on the leaf. The arrangement varies with the meal and occasion."
  },
  dosa: {
    title: "Dosa",
    region: "South India",
    text: "Dosa is a thin, savoury pancake traditionally made from fermented rice and lentil batter. It appears in many regional forms, including crisp masala dosa served with a potato filling, chutney and sambar."
  }
};
const dialog = document.querySelector("#food-story");
document.querySelectorAll("[data-story]").forEach(button => {
  button.addEventListener("click", () => {
    const story = stories[button.dataset.story];
    if (!story) return;
    dialog.querySelector("#story-title").textContent = story.title;
    dialog.querySelector("#story-region").textContent = story.region;
    dialog.querySelector("#story-text").textContent = story.text;
    dialog.showModal();
  });
});
dialog.addEventListener("click", event => {
  if (event.target === dialog) dialog.close();
});
