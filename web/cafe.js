// Decorative café controls work independently of the ordering session.
const scene = document.querySelector(".hero-scene");
const lamp = document.querySelector("#lamp-toggle");
lamp.addEventListener("click", () => {
  const on = lamp.getAttribute("aria-pressed") !== "true";
  lamp.setAttribute("aria-pressed", String(on));
  scene.classList.toggle("lights-off", !on);
  lamp.querySelector("span").textContent = on ? "Lights on" : "Lights off";
});
document.querySelectorAll("[data-fan]").forEach(fan => {
  const side = fan.classList.contains("left-fan") ? "Left" : "Right";
  fan.addEventListener("click", () => {
    const on = fan.getAttribute("aria-pressed") !== "true";
    fan.setAttribute("aria-pressed", String(on));
    fan.classList.toggle("fan-stopped", !on);
    fan.querySelector(".fan-label").textContent = side + " fan " + (on ? "on" : "off");
  });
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
  },
  idli: {
    title: "Idli",
    region: "South India",
    text: "These soft steamed cakes are commonly made with fermented rice and urad dal batter. Idli is a familiar breakfast in many southern Indian homes and cafés, often served with chutney and sambar."
  },
  biryani: {
    title: "Biryani",
    region: "Indian regional cooking",
    text: "Biryani has many regional traditions across the Indian subcontinent. Southern styles include Ambur and Hyderabadi biryani, each with its own approach to rice, spices and meat or vegetables."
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
