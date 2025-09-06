import React, { useEffect, useRef, useState } from "react";
import Phaser from "phaser";

// --- Design notes ---
// This is an original mini survival‑horror prototype inspired by the genre.
// Controls: WASD to move, Mouse to aim, Left click to shoot. R to reload.
// Goal: survive, collect keycard, reach exit door. Avoid the stalker.
// Everything uses generated shapes (no external assets) so it runs in this single file.

const WIDTH = 900;
const HEIGHT = 600;

// Simple grid map: 0 floor, 1 wall, 2 ammo, 3 medkit, 4 keycard, 5 exit
const MAP = [
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
  [1,0,0,0,0,0,0,0,0,1,0,0,0,0,0,0,4,1],
  [1,0,1,1,1,0,1,1,0,1,0,1,1,1,1,0,0,1],
  [1,0,1,0,0,0,0,1,0,1,0,0,0,0,1,0,0,1],
  [1,0,1,0,1,1,0,1,0,1,1,1,0,0,1,0,1,1],
  [1,0,0,0,1,0,0,0,0,0,0,1,0,0,1,0,0,1],
  [1,1,1,0,1,0,1,1,1,1,0,1,0,1,1,1,0,1],
  [1,0,0,0,0,0,1,0,0,0,0,1,0,0,0,1,0,1],
  [1,0,1,1,1,0,1,0,1,1,0,1,1,1,0,1,0,1],
  [1,0,0,0,1,0,0,0,1,0,0,0,0,1,0,0,0,1],
  [1,0,1,0,1,1,1,0,1,0,1,1,0,1,1,1,0,1],
  [1,0,1,0,0,0,0,0,1,0,0,1,0,0,0,0,0,1],
  [1,0,1,1,1,1,1,0,1,1,0,1,1,1,1,1,0,1],
  [1,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,5,1],
  [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
];

const TILE = Math.floor(Math.min(WIDTH / MAP[0].length, HEIGHT / MAP.length));
const OFFSET_X = Math.floor((WIDTH - TILE * MAP[0].length) / 2);
const OFFSET_Y = Math.floor((HEIGHT - TILE * MAP.length) / 2);

function makeTexture(scene, key, drawFn) {
  const g = scene.make.graphics({ x: 0, y: 0, add: false });
  drawFn(g);
  g.generateTexture(key, g.width || 32, g.height || 32);
  g.destroy();
}

function createTextures(scene) {
  // Player
  makeTexture(scene, "player", (g) => {
    g.fillStyle(0x7fdfff, 1); g.fillCircle(16, 16, 14);
    g.lineStyle(4, 0x003a5f, 1); g.strokeCircle(16, 16, 14);
    g.fillStyle(0x003a5f, 1); g.fillRect(16, 2, 2, 12); // facing marker
  });
  // Enemy
  makeTexture(scene, "enemy", (g) => {
    g.fillStyle(0xe74c3c, 1); g.fillCircle(16, 16, 14);
    g.lineStyle(4, 0x490000, 1); g.strokeCircle(16, 16, 14);
  });
  // Bullet
  makeTexture(scene, "bullet", (g) => {
    g.fillStyle(0xffffff, 1); g.fillRect(0, 0, 6, 2);
  });
  // Wall
  makeTexture(scene, "wall", (g) => {
    g.fillStyle(0x30343f, 1); g.fillRect(0, 0, TILE, TILE);
    g.lineStyle(2, 0x171a21, 1); g.strokeRect(1, 1, TILE-2, TILE-2);
  });
  // Floor
  makeTexture(scene, "floor", (g) => {
    g.fillStyle(0x0f1116, 1); g.fillRect(0, 0, TILE, TILE);
    g.fillStyle(0x121521, 1);
    for (let i = 0; i < 5; i++) g.fillRect(i*6, i*3, 2, 2);
  });
  // Loot
  makeTexture(scene, "ammo", (g) => {
    g.fillStyle(0xf1c40f, 1); g.fillRect(0,0, TILE*0.6, TILE*0.4);
    g.lineStyle(3, 0x8a6d00, 1); g.strokeRect(0,0, TILE*0.6, TILE*0.4);
  });
  makeTexture(scene, "med", (g) => {
    g.fillStyle(0x2ecc71, 1); g.fillRect(0,0, TILE*0.5, TILE*0.5);
    g.fillStyle(0xffffff, 1); g.fillRect(TILE*0.2, TILE*0.05, TILE*0.1, TILE*0.4);
    g.fillRect(TILE*0.15, TILE*0.2, TILE*0.25, TILE*0.1);
  });
  makeTexture(scene, "keycard", (g) => {
    g.fillStyle(0x3498db, 1); g.fillRect(0,0, TILE*0.7, TILE*0.45);
    g.fillStyle(0x1b4f72, 1); g.fillRect(TILE*0.05, TILE*0.1, TILE*0.6, TILE*0.1);
  });
  makeTexture(scene, "exit", (g) => {
    g.fillStyle(0x6c5ce7, 1); g.fillRect(0,0, TILE, TILE);
    g.fillStyle(0xffffff, 1); g.fillRect(TILE*0.4, TILE*0.1, TILE*0.2, TILE*0.8);
  });
}

class MainScene extends Phaser.Scene {
  constructor(ui) {
    super("main");
    this.ui = ui; // reference to React state setters
  }

  preload() {
    createTextures(this);
  }

  create() {
    this.cameras.main.setBackgroundColor("#000000");
    this.physics.world.setBounds(0, 0, WIDTH, HEIGHT);

    // Lighting
    this.lights.enable().setAmbientColor(0x0a0a0a);

    // Groups
    this.walls = this.physics.add.staticGroup();
    this.loot = this.physics.add.staticGroup();
    this.exit = this.physics.add.staticGroup();

    // Build map
    const floors = this.add.group();
    for (let r = 0; r < MAP.length; r++) {
      for (let c = 0; c < MAP[0].length; c++) {
        const x = OFFSET_X + c * TILE + TILE / 2;
        const y = OFFSET_Y + r * TILE + TILE / 2;
        floors.add(this.add.image(x, y, "floor").setOrigin(0.5).setDisplaySize(TILE, TILE).setPipeline("Light2D"));
        if (MAP[r][c] === 1) {
          const w = this.walls.create(x, y, "wall").setOrigin(0.5);
          w.setDisplaySize(TILE, TILE).refreshBody().setPipeline("Light2D");
        } else if (MAP[r][c] === 2) {
          const a = this.loot.create(x, y, "ammo").setOrigin(0.5).setName("ammo");
          a.setPipeline("Light2D");
        } else if (MAP[r][c] === 3) {
          const m = this.loot.create(x, y, "med").setOrigin(0.5).setName("med");
          m.setPipeline("Light2D");
        } else if (MAP[r][c] === 4) {
          const k = this.loot.create(x, y, "keycard").setOrigin(0.5).setName("keycard");
          k.setPipeline("Light2D");
        } else if (MAP[r][c] === 5) {
          const e = this.exit.create(x, y, "exit").setOrigin(0.5).setName("exit");
          e.setPipeline("Light2D");
        }
      }
    }

    // Player
    this.player = this.physics.add.image(OFFSET_X + TILE * 2.5, OFFSET_Y + TILE * 2.5, "player");
    this.player.setCollideWorldBounds(true).setPipeline("Light2D");
    this.player.speed = 160;

    // Light following the player (acts like a flashlight radius)
    this.flash = this.lights.addLight(this.player.x, this.player.y, 220, 0xffffff, 2.0);

    // Enemy (stalker)
    this.enemy = this.physics.add.image(OFFSET_X + TILE * 10.5, OFFSET_Y + TILE * 12.5, "enemy");
    this.enemy.setPipeline("Light2D");
    this.enemy.speed = 90;

    // Bullets
    this.bullets = this.physics.add.group({ classType: Phaser.Physics.Arcade.Image });

    // Collisions
    this.physics.add.collider(this.player, this.walls);
    this.physics.add.collider(this.enemy, this.walls);
    this.physics.add.collider(this.bullets, this.walls, (b) => b.destroy());

    // Overlaps
    this.physics.add.overlap(this.player, this.loot, this.handlePickup, undefined, this);
    this.physics.add.overlap(this.player, this.exit, this.tryExit, undefined, this);
    this.physics.add.overlap(this.enemy, this.player, this.enemyHitPlayer, undefined, this);
    this.physics.add.overlap(this.bullets, this.enemy, this.bulletHitEnemy, undefined, this);

    // Input
    this.cursors = this.input.keyboard.addKeys({
      up: "W", down: "S", left: "A", right: "D", reload: "R"
    });
    this.pointer = this.input.activePointer;

    // State
    this.state = {
      hp: 100, ammo: 8, magSize: 8, reserve: 24, keycard: false, alive: true, win: false,
      fireCooldown: 0, fireRate: 200
    };
    this.ui.setState(this.state);

    // Camera slight zoom
    this.cameras.main.startFollow(this.player, true, 0.08, 0.08);
    this.cameras.main.setZoom(1.1);

    // Timers
    this.time.addEvent({ delay: 1000, loop: true, callback: () => {
      if (!this.state.alive || this.state.win) return;
      // Very light enemy tracking buff over time
      this.enemy.speed = Math.min(this.enemy.speed + 1, 140);
    }});
  }

  handlePickup(player, item) {
    if (!item.active) return;
    const name = item.name;
    if (name === "ammo") {
      this.state.reserve += 8; item.destroy();
    } else if (name === "med") {
      this.state.hp = Math.min(100, this.state.hp + 30); item.destroy();
    } else if (name === "keycard") {
      this.state.keycard = true; item.destroy();
    }
    this.ui.setState({ ...this.state });
  }

  tryExit(player, exit) {
    if (this.state.keycard) {
      this.state.win = true; this.ui.setState({ ...this.state });
      this.scene.pause();
    }
  }

  enemyHitPlayer() {
    if (!this.state.alive) return;
    this.state.hp -= 12;
    if (this.state.hp <= 0) {
      this.state.hp = 0; this.state.alive = false; this.scene.pause();
    }
    this.ui.setState({ ...this.state });
  }

  bulletHitEnemy(bullet, enemy) {
    bullet.destroy();
    // Simple knockback & temporary slow
    const angle = Phaser.Math.Angle.Between(bullet.x, bullet.y, enemy.x, enemy.y);
    enemy.body.velocity.x += Math.cos(angle) * 120;
    enemy.body.velocity.y += Math.sin(angle) * 120;
  }

  shoot() {
    if (!this.state.alive || this.state.win) return;
    const now = this.time.now;
    if (now < this.state.fireCooldown) return;
    if (this.state.ammo <= 0) return;

    this.state.ammo -= 1;
    this.state.fireCooldown = now + this.state.fireRate;
    this.ui.setState({ ...this.state });

    const b = this.bullets.get(this.player.x, this.player.y, "bullet");
    if (!b) return;
    b.setActive(true).setVisible(true).setPipeline("Light2D");
    b.body.collideWorldBounds = true;
    const angle = Phaser.Math.Angle.Between(this.player.x, this.player.y, this.pointer.worldX, this.pointer.worldY);
    b.setRotation(angle);
    const SPEED = 400; 
    b.setVelocity(Math.cos(angle) * SPEED, Math.sin(angle) * SPEED);
    this.time.delayedCall(900, () => b.destroy());
  }

  reload() {
    if (this.state.ammo === this.state.magSize || this.state.reserve <= 0) return;
    const needed = this.state.magSize - this.state.ammo;
    const take = Math.min(needed, this.state.reserve);
    this.state.ammo += take; this.state.reserve -= take;
    this.ui.setState({ ...this.state });
  }

  update(time, delta) {
    if (!this.player) return;

    // Player movement
    const spd = this.state.alive && !this.state.win ? this.player.speed : 0;
    let vx = 0, vy = 0;
    if (this.cursors.left.isDown) vx -= spd;
    if (this.cursors.right.isDown) vx += spd;
    if (this.cursors.up.isDown) vy -= spd;
    if (this.cursors.down.isDown) vy += spd;
    this.player.setVelocity(vx, vy);

    // Face pointer
    const angle = Phaser.Math.Angle.Between(this.player.x, this.player.y, this.pointer.worldX, this.pointer.worldY);
    this.player.setRotation(angle);

    // Enemy simple pathing with line-of-sight bias
    const ex = this.enemy.x, ey = this.enemy.y;
    const toPlayer = Phaser.Math.Angle.Between(ex, ey, this.player.x, this.player.y);
    const evx = Math.cos(toPlayer) * this.enemy.speed;
    const evy = Math.sin(toPlayer) * this.enemy.speed;
    this.enemy.setVelocity(evx, evy);

    // Light follows player
    this.flash.x = this.player.x; this.flash.y = this.player.y;

    // Shooting
    if (this.input.activePointer.isDown) this.shoot();
    if (Phaser.Input.Keyboard.JustDown(this.cursors.reload)) this.reload();
  }
}

export default function NocturneProtocol() {
  const containerRef = useRef(null);
  const gameRef = useRef(null);
  const [state, setState] = useState({ hp: 100, ammo: 8, magSize: 8, reserve: 24, keycard: false, alive: true, win: false });

  useEffect(() => {
    if (gameRef.current) return;
    const config = {
      type: Phaser.AUTO,
      width: WIDTH,
      height: HEIGHT,
      parent: containerRef.current,
      physics: { default: "arcade", arcade: { gravity: { y: 0 }, debug: false } },
      render: { pixelArt: true },
      scene: new MainScene({ setState })
    };
    gameRef.current = new Phaser.Game(config);

    return () => {
      if (gameRef.current) {
        gameRef.current.destroy(true);
        gameRef.current = null;
      }
    };
  }, []);

  const resetGame = () => {
    // Hard reset by fully recreating the Phaser instance
    if (gameRef.current) {
      gameRef.current.destroy(true);
      gameRef.current = null;
    }
    setTimeout(() => {
      const config = {
        type: Phaser.AUTO,
        width: WIDTH,
        height: HEIGHT,
        parent: containerRef.current,
        physics: { default: "arcade", arcade: { gravity: { y: 0 }, debug: false } },
        render: { pixelArt: true },
        scene: new MainScene({ setState })
      };
      gameRef.current = new Phaser.Game(config);
    }, 0);
  };

  return (
    <div className="w-full flex flex-col items-center gap-3">
      <div className="text-center mt-4">
        <h1 className="text-2xl font-bold">Nocturne Protocol</h1>
        <p className="text-sm opacity-80">WASD للحركة — الماوس للتصويب — اضغط للضرب — R لإعادة تعبئة المخزن</p>
      </div>
      <div className="relative rounded-2xl shadow-xl overflow-hidden" style={{ width: WIDTH, height: HEIGHT }}>
        <div ref={containerRef} className="w-full h-full bg-black" />
        <div className="absolute top-2 left-2 bg-black/60 text-white backdrop-blur px-3 py-2 rounded-xl text-sm flex gap-4">
          <span>❤️ الصحة: <b>{state.hp}</b></span>
          <span>🔫 الذخيرة: <b>{state.ammo}</b> / {state.magSize}</span>
          <span>📦 الاحتياطي: <b>{state.reserve}</b></span>
          <span>🗝️ البطاقة: <b>{state.keycard ? "✔" : "✖"}</b></span>
        </div>
        {(state.win || !state.alive) && (
          <div className="absolute inset-0 bg-black/70 text-white flex flex-col items-center justify-center gap-3">
            <div className="text-3xl font-bold">{state.win ? "نجوت!" : "انتهت اللعبة"}</div>
            <button onClick={resetGame} className="px-4 py-2 rounded-2xl shadow bg-white/10 hover:bg-white/20 transition">ابدأ من جديد</button>
          </div>
        )}
      </div>
      <div className="max-w-xl text-sm opacity-80 text-center">
        هذه تجربة صغيرة أصلية وليست مرتبطة بأي علامة تجارية. اجمع البطاقة الزرقاء وافتح باب الخروج بنفس لونها.
      </div>
    </div>
  );
}
