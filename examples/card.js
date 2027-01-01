// Print-ready 2D example: clip, dashed lines, gradients, boxed text. Vector export: svg examples/card.js
Grafika.sketch({
  params: {
    motif: { type: 'choice', options: ['kawung', 'waves', 'network'] },
    color: { type: 'choice', options: ['indigo', 'soga', 'green'] },
    title: { type: 'string', default: 'Generative Batik Exhibition' }
  },
  setup() { this.createCanvas(520, 720); this.noLoop(); },
  draw() {
    const [paper, dark, light, accent] = { indigo: ['#f5f0e3', '#1f2f56', '#6d8bb8', '#d1603d'], soga: ['#f7efdd', '#4a2c1a', '#b9793f', '#2f5d62'], green: ['#f2f1e4', '#1f4037', '#7fa88b', '#c8553d'] }[this.params.color];
    this.background(paper);
    this.push();
    this.clip(() => { this.rect(40, 40, 440, 440, 220, 220, 12, 12); });
    this.noStroke(); this.fill(this.linearGradient(0, 40, 0, 480, [dark, light])); this.rect(0, 0, 520, 520);
    this[this.params.motif](paper, accent);
    this.pop();
    this.noFill(); this.stroke(dark); this.strokeWeight(1.5); this.strokeCap(this.SQUARE);
    this.strokeDash(7, 5); this.rect(30, 30, 460, 460, 230, 230, 18, 18); this.strokeDash(0);
    this.noStroke(); this.fill(dark); this.textFont('Georgia'); this.textStyle('bold'); this.textSize(38); this.textLeading(44); this.textAlign(this.LEFT, this.TOP);
    this.text(this.params.title, 40, 524, 440, 100);
    this.fill(accent); this.textStyle('normal'); this.textSize(17);
    this.text('Creative Computing Laboratory', 40, 636);
    this.rect(40, 672, 64, 5);
  },
  kawung(pale, accent) {
    const s = 55;
    for (let y = 0; y < 11; y++) for (let x = 0; x < 11; x++) {
      this.push(); this.translate(x * s, y * s);
      for (let k = 0; k < 4; k++) { this.fill(pale); this.beginShape(); this.vertex(3, 3); this.bezierVertex(30, 2, 26, 22, 25, 25); this.bezierVertex(22, 26, 2, 30, 3, 3); this.endShape('close'); this.fill(accent); this.circle(15, 15, 4); this.rotate(this.HALF_PI); }
      this.pop();
    }
  },
  waves(pale, accent) {
    this.noFill(); this.strokeWeight(3);
    for (let j = 0; j < 26; j++) { this.stroke(j % 5 ? pale : accent); this.beginShape(); for (let i = -1; i <= 14; i++) this.curveVertex(i * 42, j * 20 + (this.noise(i * 0.4 + 0.3, j * 0.17 + 0.5) - 0.5) * 120); this.endShape(); }
  },
  network(pale, accent) {
    const p = Array.from({ length: 90 }, () => [this.random(20, 500), this.random(20, 500)]);
    this.stroke(pale); this.strokeWeight(1.2);
    p.forEach((a, i) => p.slice(i + 1).forEach(b => { if (this.dist(...a, ...b) < 85) this.line(...a, ...b); }));
    this.noStroke(); p.forEach(([x, y], i) => { this.fill(i % 6 ? pale : accent); this.circle(x, y, i % 6 ? 6 : 13); });
  }
});
