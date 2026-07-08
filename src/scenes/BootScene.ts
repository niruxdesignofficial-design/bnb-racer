import Phaser from "phaser";
import { generateTextures } from "../game/textures";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("Boot");
  }

  create() {
    generateTextures(this);
    // seed a per-session leaderboard shuffle seed once
    if (!this.registry.has("sessionSeed")) {
      this.registry.set("sessionSeed", Math.floor(Math.random() * 1e9));
    }
    this.scene.start("Menu");
  }
}
