import Phaser from "phaser";
import { CARS } from "../config";

// Draw a top-down car pointing to +x (right) into a reusable texture.
function drawCar(
  scene: Phaser.Scene,
  key: string,
  body: number,
  accent: number,
) {
  const w = 46;
  const h = 26;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);

  // shadow-ish base
  g.fillStyle(0x000000, 0.0);
  g.fillRect(0, 0, w, h);

  // body (rounded)
  g.fillStyle(body, 1);
  g.fillRoundedRect(2, 3, w - 6, h - 6, 7);
  // darker chassis edge
  g.lineStyle(2, accent, 1);
  g.strokeRoundedRect(2, 3, w - 6, h - 6, 7);

  // nose highlight (front third, +x)
  g.fillStyle(0xffffff, 0.12);
  g.fillRoundedRect(w - 18, 5, 12, h - 10, 5);

  // windshield / cockpit
  g.fillStyle(0x0a0f1a, 0.85);
  g.fillRoundedRect(14, 6, 12, h - 12, 4);
  g.fillStyle(0x9fd8ff, 0.25);
  g.fillRoundedRect(15, 7, 5, h - 14, 3);

  // accent racing stripe down the middle
  g.fillStyle(accent, 0.9);
  g.fillRect(4, h / 2 - 1.5, w - 10, 3);

  // headlights (front)
  g.fillStyle(0xfff2c0, 0.95);
  g.fillCircle(w - 5, 8, 1.8);
  g.fillCircle(w - 5, h - 8, 1.8);

  g.generateTexture(key, w, h);
  g.destroy();
}

function drawCircle(scene: Phaser.Scene, key: string, radius: number, color: number) {
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(color, 1);
  g.fillCircle(radius, radius, radius);
  g.generateTexture(key, radius * 2, radius * 2);
  g.destroy();
}

export function carTextureKey(carId: string): string {
  return `car-${carId}`;
}

export function generateTextures(scene: Phaser.Scene) {
  for (const c of CARS) {
    drawCar(scene, carTextureKey(c.id), c.bodyColor, c.accentColor);
  }
  // a generic bot palette in case a bot uses an unlisted color
  drawCircle(scene, "smoke", 8, 0xffffff);
  drawCircle(scene, "spark", 4, 0xffffff);
  drawCircle(scene, "dot", 6, 0xffffff);
}
