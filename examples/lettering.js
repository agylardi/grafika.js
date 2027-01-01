// Letters as drawing material: textPoints() returns points on the glyph outlines.
// SVG export turns the text into curves, so it prints correctly on computers without this font:
//   node grafika-agent.mjs svg examples/lettering.js --out lettering.svg
Grafika.sketch({
  params: {
    word: { type: 'string', default: 'form' },
    palette: { type: 'choice', options: ['ember', 'sea', 'leaf'] },
    hair: { type: 'number', min: 5, max: 120, default: 58, description: 'Stroke length (px)' }
  },
  async setup() {
    this.createCanvas(900, 600);
    this.font = await this.loadFont('CrimsonText-Bold.ttf');
    this.noLoop();
  },
  draw() {
    const { word, palette, hair } = this.params;
    const [paper, a, b, c] = { ember: ['#fbf3e4', '#d1495b', '#edae49', '#2b2d42'], sea: ['#eef4f3', '#1d4e89', '#00b2ca', '#132238'], leaf: ['#f4f5e6', '#386641', '#a7c957', '#1f2a1c'] }[palette];
    this.background(paper);
    this.textFont(this.font); this.textAlign(this.CENTER, this.CENTER);
    let size = 330; this.textSize(size); size *= Math.min(1, 700 / this.textWidth(word)); this.textSize(size);
    // strokes grow outward from the letter edges, bent by noise
    this.noFill(); this.strokeWeight(0.9); this.strokeCap(this.ROUND);
    for (const p of this.textPoints(word, 450, 270, 2.2)) {
      const n = this.noise(p.x * 0.012, p.y * 0.012), dir = p.angle - this.HALF_PI + (n - 0.5) * 3.2, L = hair * (0.25 + n);
      const x1 = p.x + Math.cos(dir) * L * 0.5, y1 = p.y + Math.sin(dir) * L * 0.5, bend = dir + (n - 0.5) * 2.4;
      this.stroke(this.lerpColor(a, b, this.constrain((p.y - 130) / 300 + (n - 0.5), 0, 1)));
      this.beginShape(); this.vertex(p.x, p.y); this.quadraticVertex(x1, y1, x1 + Math.cos(bend) * L * 0.5, y1 + Math.sin(bend) * L * 0.5); this.endShape();
    }
    this.noStroke(); this.fill(this.linearGradient(0, 130, 0, 420, [c, a])); this.text(word, 450, 270);
    this.fill(c); this.textSize(24); this.text('letters growing into lines', 450, 545);
  }
});
