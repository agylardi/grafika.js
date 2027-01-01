// Animation example: gradients, smooth curves, holes, and blend modes. View it with: strip examples/waves.js
Grafika.sketch({
  params: {
    layers: { type: 'int', min: 2, max: 12, default: 6, description: 'Number of wave layers' },
    time: { type: 'choice', options: ['dawn', 'night'] }
  },
  setup() { this.createCanvas(640, 640); },
  draw() {
    const dawn = this.params.time === 'dawn', t = this.millis() / 1000, W = this.width, H = this.height;
    const sky = dawn ? ['#2b2d5b', '#c8553d', '#f6bd60'] : ['#050914', '#14213d', '#34507a'];
    this.background(sky[0]);
    this.noStroke();
    this.fill(this.linearGradient(0, 0, 0, H * 0.7, sky));
    this.rect(0, 0, W, H);

    // sun/moon ring: one shape with a hole, plus a glow
    const cy = H * 0.36 + Math.sin(t * 0.8) * 24, ring = (r, reverse) => {
      for (let i = 0; i < 60; i++) { const a = i / 60 * this.TWO_PI * (reverse ? -1 : 1); this.vertex(W / 2 + Math.cos(a) * r, cy + Math.sin(a) * r); }
    };
    this.blendMode(this.ADD);
    this.fill(this.radialGradient(W / 2, cy, 230, ['#ffd9a066', '#ffd9a000']));
    this.circle(W / 2, cy, 460);
    this.blendMode(this.BLEND);
    this.fill('#fff1d6');
    this.beginShape(); ring(92); this.beginContour(); ring(66, true); this.endContour(); this.endShape('close');

    const n = this.params.layers;
    for (let k = 0; k < n; k++) {
      const u = k / (n - 1), y0 = H * (0.5 + 0.4 * u), amp = 14 + 26 * u;
      const y = (i) => y0 + (this.noise(i * 0.45, k * 7.3 + 0.4, t * 0.35 + 0.5) - 0.5) * amp * 5;
      this.fill(this.linearGradient(0, y0 - amp, 0, H, dawn
        ? [this.lerpColor('#e07a5f', '#1d2a4d', u), this.lerpColor('#81405a', '#0b132b', u)]
        : [this.lerpColor('#4a6fa5', '#0d1b2a', u), this.lerpColor('#1b2f4b', '#02060d', u)]));
      this.beginShape();
      this.vertex(-20, H + 20);
      this.vertex(-20, y(0));
      for (let i = -1; i <= 11; i++) this.curveVertex(-20 + i * (W + 40) / 10, y(i));
      this.vertex(W + 20, H + 20);
      this.endShape('close');
    }
  }
});
