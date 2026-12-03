// Ember Ridge GP — all canvas drawing.
//
// Grass with soft mowed patches, asphalt with edge and centre dashes,
// red and white curbs on the bends, the checkered start line, glowing
// boost chevrons, decorations, skid marks, smoke, four car silhouettes
// with name tags over the rivals, the HUD, the minimap, the countdown
// lights, the title screen and the results table. The camera follows the
// player with a little look-ahead, clamped to the world.

import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, LAPS, SILHOUETTES } from './config.js';
import { formatTime, formatSpeed } from './race.js';
import { normAngle } from './track.js';

const GRASS = '#2e4a28';
const GRASS_LIGHT = '#355430';
const ASPHALT = '#3b3e44';
const CURB_RED = '#d23b2e';
const CURB_WHITE = '#e8e4d8';

export class Renderer {
  constructor(canvas, track) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.track = track;
  }

  render(race) {
    const ctx = this.ctx;
    const player = race.player;
    // Camera: follow the player with a look-ahead, clamped to the world.
    const camX = Math.max(0, Math.min(WORLD_W - VIEW_W, player.x + player.vx * 0.22 - VIEW_W / 2));
    const camY = Math.max(0, Math.min(WORLD_H - VIEW_H, player.y + player.vy * 0.22 - VIEW_H / 2));
    ctx.save();
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    ctx.translate(-camX, -camY);
    this.drawGrass(ctx);
    this.drawTrack(ctx);
    this.drawDecorations(ctx);
    this.drawSkids(ctx, race);
    this.drawBoostPads(ctx);
    this.drawStartLine(ctx);
    for (const car of race.cars) this.drawCar(ctx, car);
    this.drawSmoke(ctx, race);
    ctx.restore();
    this.drawHUD(ctx, race);
    if (race.state === 'countdown') this.drawCountdown(ctx, race);
    if (race.state === 'title') this.drawTitle(ctx, race);
    if (race.state === 'finished') this.drawResults(ctx, race);
  }

  drawGrass(ctx) {
    ctx.fillStyle = GRASS;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    for (const p of this.track.decorations.patches) {
      ctx.fillStyle = p.light ? GRASS_LIGHT : '#2a4425';
      ctx.fillRect(p.x, p.y, p.w, p.h);
    }
  }

  // The asphalt ribbon, its white edge, centre dashes and curbs.
  drawTrack(ctx) {
    const s = this.track.samples;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // White edge first, slightly wider than the asphalt, so a thin
    // white line frames the road on both sides.
    ctx.beginPath();
    ctx.moveTo(s[0].x, s[0].y);
    for (let i = 1; i < s.length; i++) ctx.lineTo(s[i].x, s[i].y);
    ctx.closePath();
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = this.track.halfWidth * 2 + 4;
    ctx.stroke();
    ctx.strokeStyle = ASPHALT;
    ctx.lineWidth = this.track.halfWidth * 2;
    ctx.stroke();
    // Centre dashes.
    ctx.beginPath();
    ctx.moveTo(s[0].x, s[0].y);
    for (let i = 1; i < s.length; i++) ctx.lineTo(s[i].x, s[i].y);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.setLineDash([20, 26]);
    ctx.stroke();
    ctx.setLineDash([]);
    // Red and white curbs where the track bends: short blocks on both
    // edges, alternating colour every block.
    for (let i = 0; i < s.length; i += 3) {
      const a0 = s[(i - 8 + s.length) % s.length].angle;
      const a1 = s[(i + 8) % s.length].angle;
      if (Math.abs(normAngle(a1 - a0)) < 0.1) continue;
      const smp = s[i];
      const px = -Math.sin(smp.angle);
      const py = Math.cos(smp.angle);
      const red = Math.floor(i / 3) % 2 === 0;
      ctx.fillStyle = red ? CURB_RED : CURB_WHITE;
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(smp.x + px * side * this.track.halfWidth, smp.y + py * side * this.track.halfWidth);
        ctx.rotate(smp.angle);
        ctx.fillRect(-7, -6, 14, 12);
        ctx.restore();
      }
    }
  }

  drawStartLine(ctx) {
    const s = this.track.samples[0];
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    for (let col = 0; col < 8; col++) {
      for (let row = 0; row < 2; row++) {
        ctx.fillStyle = (col + row) % 2 === 0 ? '#f5f5f5' : '#141414';
        ctx.fillRect(-this.track.halfWidth + col * 23, -14 + row * 14, 23, 14);
      }
    }
    ctx.restore();
  }

  drawBoostPads(ctx) {
    for (const pad of this.track.boostPads) {
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.rotate(pad.angle);
      ctx.strokeStyle = '#37e0d8';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.shadowColor = '#37e0d8';
      ctx.shadowBlur = 16;
      for (const off of [-34, 0, 34]) {
        ctx.beginPath();
        ctx.moveTo(off - 8, -52);
        ctx.lineTo(off + 12, 0);
        ctx.lineTo(off - 8, 52);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawDecorations(ctx) {
    const d = this.track.decorations;
    for (const t of d.trees) {
      ctx.fillStyle = '#1d3a1a';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3f7a34';
      ctx.beginPath();
      ctx.arc(t.x - 2, t.y - 2, t.r * 0.75, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const b of d.bushes) {
      ctx.fillStyle = '#4a7d3c';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const t of d.tyres) {
      ctx.fillStyle = '#151515';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2c2c2c';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const g of d.stands) {
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.angle);
      ctx.fillStyle = '#5a5f6a';
      ctx.fillRect(-70, -22, 140, 44);
      ctx.fillStyle = '#c8ccd4';
      for (let i = 0; i < 4; i++) ctx.fillRect(-64 + i * 34, -16, 26, 10);
      ctx.fillStyle = '#7a2e2e';
      ctx.fillRect(-70, -26, 140, 6);
      ctx.restore();
    }
  }

  drawSkids(ctx, race) {
    for (const s of race.skids) {
      ctx.strokeStyle = 'rgba(12,12,12,' + Math.min(0.55, s.life / 3) + ')';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
  }

  drawSmoke(ctx, race) {
    for (const s of race.smoke) {
      ctx.fillStyle = 'rgba(220,220,220,' + (s.life / s.max) * 0.45 + ')';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r + (s.max - s.life) * 14, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // One car, in one of four silhouettes, with a name tag over rivals.
  drawCar(ctx, car) {
    const size = SILHOUETTES[car.shape] || SILHOUETTES.wedge;
    const L = size.length;
    const W = size.width;
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.heading);
    // Wheels.
    ctx.fillStyle = '#101010';
    for (const [wx, wy] of [[-L * 0.22, -W / 2 - 2], [-L * 0.22, W / 2 - 2], [L * 0.28, -W / 2 - 2], [L * 0.28, W / 2 - 2]]) {
      ctx.fillRect(wx, wy, 10, 5);
    }
    // Body by silhouette.
    ctx.fillStyle = car.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (car.shape === 'wedge') {
      ctx.moveTo(-L / 2, -W / 2);
      ctx.lineTo(L * 0.32, -W / 2);
      ctx.lineTo(L / 2, -W * 0.28);
      ctx.lineTo(L / 2, W * 0.28);
      ctx.lineTo(L * 0.32, W / 2);
      ctx.lineTo(-L / 2, W / 2);
    } else if (car.shape === 'longnose') {
      ctx.moveTo(-L / 2, -W / 2);
      ctx.lineTo(L * 0.42, -W / 2);
      ctx.lineTo(L / 2, -W * 0.2);
      ctx.lineTo(L / 2, W * 0.2);
      ctx.lineTo(L * 0.42, W / 2);
      ctx.lineTo(-L / 2, W / 2);
    } else if (car.shape === 'hatch') {
      ctx.moveTo(-L / 2 + 4, -W / 2);
      ctx.lineTo(L / 2 - 6, -W / 2);
      ctx.quadraticCurveTo(L / 2, -W / 2, L / 2, -W / 2 + 6);
      ctx.lineTo(L / 2, W / 2 - 6);
      ctx.quadraticCurveTo(L / 2, W / 2, L / 2 - 6, W / 2);
      ctx.lineTo(-L / 2 + 4, W / 2);
      ctx.quadraticCurveTo(-L / 2, W / 2, -L / 2, W / 2 - 6);
      ctx.lineTo(-L / 2, -W / 2 + 6);
      ctx.quadraticCurveTo(-L / 2, -W / 2, -L / 2 + 4, -W / 2);
    } else {
      ctx.moveTo(-L / 2 + 5, -W / 2);
      ctx.lineTo(L / 2 - 8, -W / 2);
      ctx.lineTo(L / 2, -W * 0.3);
      ctx.lineTo(L / 2, W * 0.3);
      ctx.lineTo(L / 2 - 8, W / 2);
      ctx.lineTo(-L / 2 + 5, W / 2);
      ctx.lineTo(-L / 2, W * 0.3);
      ctx.lineTo(-L / 2, -W * 0.3);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cockpit and spoiler.
    ctx.fillStyle = 'rgba(20,30,44,0.9)';
    ctx.fillRect(-L * 0.08, -W * 0.32, L * 0.26, W * 0.64);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(-L / 2 - 2, -W / 2 - 1, 4, W + 2);
    // Headlights.
    ctx.fillStyle = '#fff6c8';
    ctx.fillRect(L / 2 - 2, -W * 0.32, 3, 4);
    ctx.fillRect(L / 2 - 2, W * 0.32 - 4, 3, 4);
    ctx.restore();
    // Name tag over rivals, never over the player.
    if (!car.isPlayer) {
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillText(car.name, car.x + 1, car.y - W / 2 - 9);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(car.name, car.x, car.y - W / 2 - 10);
    }
  }

  // The HUD stays off the road: lap and sector top left, position top
  // centre, speed and clock top right, minimap bottom right.
  drawHUD(ctx, race) {
    const p = race.player;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillText('LAP ' + race.lapOf(p) + '/' + LAPS, 21, 41);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('LAP ' + race.lapOf(p) + '/' + LAPS, 20, 40);
    ctx.font = 'bold 17px sans-serif';
    ctx.fillStyle = '#d8d8d8';
    ctx.fillText('SECTOR ' + race.sectorOf(p), 20, 66);
    if (race.bestLap !== null) {
      ctx.fillStyle = '#ffd21f';
      ctx.fillText('BEST ' + formatTime(race.bestLap), 20, 90);
    }
    // Position, top centre.
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillText('P' + race.positionOf(p) + '/' + race.cars.length, VIEW_W / 2 + 1, 46);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('P' + race.positionOf(p) + '/' + race.cars.length, VIEW_W / 2, 45);
    // Speed and clock, top right.
    ctx.textAlign = 'right';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillText(formatSpeed(p.speed) + ' km/h', VIEW_W - 19, 46);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(formatSpeed(p.speed) + ' km/h', VIEW_W - 20, 45);
    ctx.font = 'bold 17px sans-serif';
    ctx.fillStyle = '#d8d8d8';
    ctx.fillText(formatTime(race.raceClock), VIEW_W - 20, 70);
    if (race.state === 'racing' || race.state === 'grace') {
      const boosting = race.raceClock < p.boostUntil;
      ctx.fillStyle = boosting ? '#37e0d8' : '#9a9a9a';
      ctx.fillText(boosting ? 'BOOST!' : 'SPACE drift', VIEW_W - 20, 94);
    }
    this.drawMinimap(ctx, race);
    // Lap flash, centre screen, fading.
    if (race.lapFlash > 0) {
      ctx.textAlign = 'center';
      ctx.globalAlpha = Math.min(1, race.lapFlash);
      ctx.font = 'bold 54px sans-serif';
      ctx.fillStyle = '#ffd21f';
      ctx.fillText(race.lapFlashText, VIEW_W / 2, VIEW_H / 2 - 60);
      ctx.globalAlpha = 1;
    }
    // Wrong way warning.
    if (race.wrongWay) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillStyle = '#ff3b30';
      ctx.fillText('WRONG WAY', VIEW_W / 2, 150);
    }
  }

  drawMinimap(ctx, race) {
    const mw = 230;
    const mh = 150;
    const mx = VIEW_W - mw - 16;
    const my = VIEW_H - mh - 16;
    const sx = mw / WORLD_W;
    const sy = mh / WORLD_H;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(mx - 6, my - 6, mw + 12, mh + 12);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    const s = this.track.samples;
    ctx.moveTo(mx + s[0].x * sx, my + s[0].y * sy);
    for (let i = 4; i < s.length; i += 4) ctx.lineTo(mx + s[i].x * sx, my + s[i].y * sy);
    ctx.closePath();
    ctx.stroke();
    for (const car of race.cars) {
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(mx + car.x * sx, my + car.y * sy, car.isPlayer ? 6 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.7)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  // Three red lights, then a green GO. The number lit is the elapsed
  // whole seconds of the countdown, so 0.4 seconds left means all three.
  drawCountdown(ctx, race) {
    const elapsed = 3 - race.countdownT;
    const cx = VIEW_W / 2;
    const cy = VIEW_H / 2 - 120;
    for (let i = 0; i < 3; i++) {
      const lit = elapsed >= i + 0.01;
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.beginPath();
      ctx.arc(cx - 90 + i * 90, cy, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = lit ? '#ff2e2e' : '#5a1515';
      ctx.beginPath();
      ctx.arc(cx - 90 + i * 90, cy, 28, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawTitle(ctx, race) {
    ctx.fillStyle = 'rgba(8,12,8,0.62)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd21f';
    ctx.font = 'bold 72px sans-serif';
    ctx.fillText('EMBER RIDGE GP', VIEW_W / 2, 250);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('3 laps  ·  5 cars  ·  one ridge, no mercy', VIEW_W / 2, 300);
    ctx.font = '20px sans-serif';
    ctx.fillStyle = '#d8d8d8';
    ctx.fillText('Arrows / WASD to drive  ·  SPACE to drift  ·  P pause  ·  M mute  ·  R restart', VIEW_W / 2, 360);
    ctx.fillText('Boost pads glow cyan on the straights — hit them flat out.', VIEW_W / 2, 392);
    ctx.fillStyle = '#ffd21f';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText('Press ENTER or click to start', VIEW_W / 2, 470);
    void race;
  }

  drawResults(ctx, race) {
    ctx.fillStyle = 'rgba(8,12,8,0.66)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const pw = 620;
    const ph = 130 + race.results.length * 44;
    const px = (VIEW_W - pw) / 2;
    const py = (VIEW_H - ph) / 2;
    ctx.fillStyle = '#14181a';
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = '#ffd21f';
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, pw, ph);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd21f';
    ctx.font = 'bold 36px sans-serif';
    ctx.fillText('RACE RESULTS', VIEW_W / 2, py + 52);
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'left';
    race.results.forEach((r, i) => {
      const y = py + 96 + i * 44;
      ctx.fillStyle = r.color;
      ctx.fillRect(px + 28, y - 16, 18, 18);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(i + 1 + '. ' + r.name, px + 58, y);
      ctx.textAlign = 'right';
      ctx.fillText(r.total !== null ? formatTime(r.total) : 'DNF', px + pw - 150, y);
      ctx.fillStyle = '#d8d8d8';
      ctx.fillText(r.best !== null ? 'best ' + formatTime(r.best) : '', px + pw - 28, y);
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd21f';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('Press R to race again', VIEW_W / 2, py + ph - 22);
  }
}
