// Regional notes link to the Ministry of Tourism's Incredible India guides.
const stories = {
  dosa: {
    title: "Dosa · Karnataka",
    text: "A thin rice-batter preparation, often served with sambar and chutney. Bengaluru's food guide describes dosa as a familiar local breakfast.",
    source: "https://www.prod.incredibleindia.gov.in/content/incredible-india-v2/en/destinations/bengaluru/food-and-cuisine.html"
  },
  idli: {
    title: "Idli · South India",
    text: "Soft steamed idlis are a familiar breakfast across southern India. Bengaluru also serves versions made with semolina.",
    source: "https://www.prod.incredibleindia.gov.in/content/incredible-india-v2/en/destinations/bengaluru/food-and-cuisine.html"
  },
  biryani: {
    title: "Biryani · Hyderabad",
    text: "Hyderabad's culinary heritage was shaped in part by its former Nizam rulers. The city's fragrant biryani remains a signature dish.",
    source: "https://www.prod.incredibleindia.gov.in/content/incredible-india-v2/en/destinations/hyderabad.html"
  },
  dhokla: {
    title: "Dhokla · Gujarat",
    text: "Gujarat's light, steamed dhokla is a popular breakfast and snack. The Ahmedabad food guide describes its fermented batter and local variations.",
    source: "https://www.incredibleindia.gov.in/en/gujarat/ahmedabad"
  }
};
const dialog = document.querySelector("#food-story");
const scene = document.querySelector(".hero-scene");
const lamp = document.querySelector("#lamp-toggle");
lamp.addEventListener("click", () => {
  const on = lamp.getAttribute("aria-pressed") !== "true";
  lamp.setAttribute("aria-pressed", String(on));
  scene.classList.toggle("lights-off", !on);
});
document.querySelectorAll("[data-fan]").forEach(fan => {
  fan.addEventListener("click", () => {
    const on = fan.getAttribute("aria-pressed") !== "true";
    fan.setAttribute("aria-pressed", String(on));
    fan.classList.toggle("fan-stopped", !on);
  });
});
document.querySelectorAll("[data-story]").forEach(button => {
  const story = stories[button.dataset.story];
  if (!story) return;
  button.querySelector(".photo-note").textContent = story.title + " — " + story.text;
  button.addEventListener("click", () => {
    dialog.querySelector("#story-title").textContent = story.title;
    dialog.querySelector("#story-region").textContent = "Regional food notes";
    dialog.querySelector("#story-text").textContent = story.text;
    dialog.querySelector("#story-source").href = story.source;
    dialog.showModal();
  });
});
dialog.addEventListener("click", event => {
  if (event.target === dialog) dialog.close();
});
