import { CityScene } from "./scene/CityScene";

const root = document.getElementById("app");
if (!root) throw new Error("Missing #app root");

const city = new CityScene(root);
city.start();

// Tiny dev helper: expose the scene on window for live tweaking.
declare global {
  interface Window {
    nyc: CityScene;
  }
}
window.nyc = city;
