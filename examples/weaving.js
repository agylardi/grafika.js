// Example sketch for agents: every aesthetic decision is a validated param.
Grafika.sketch({
  params: {
    columns: { type: 'int', min: 4, max: 40, default: 14, description: 'Number of grid columns' },
    palette: { type: 'choice', options: ['sunset', 'sea', 'earth'] },
    weight: { type: 'number', min: 0.05, max: 0.5, default: 0.22, description: 'Band width relative to the cell' },
    dots: { type: 'boolean', default: true, description: 'Put circles in some cells' }
  },
  setup() {
    this.createCanvas(600, 780);
    this.noLoop();
  },
  draw() {
    const { columns, palette, weight, dots } = this.params;
    const [paper, ...inks] = {
      sunset: ['#f4ead9', '#d1495b', '#edae49', '#30343f'],
      sea: ['#0b2239', '#66a5ad', '#c4dfe6', '#f2b134'],
      earth: ['#e9e4d4', '#6b4226', '#a3b18a', '#344e41']
    }[palette];
    this.background(paper);
    const s = this.width / columns, rows = Math.floor(this.height / s);
    this.strokeWeight(s * weight);
    for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
      const n = this.noise(i * 0.22, j * 0.22), ink = inks[Math.floor(n * 97) % inks.length];
      this.push();
      this.translate((i + 0.5) * s, (j + 0.5) * s);
      if (dots && this.random() < 0.12) {
        this.noStroke(); this.fill(ink); this.circle(0, 0, s * 0.62);
      } else {
        this.noFill(); this.stroke(ink);
        this.rotate(this.HALF_PI * Math.floor(this.random(4)));
        this.arc(-s / 2, -s / 2, s, s, 0, this.HALF_PI);
        this.arc(s / 2, s / 2, s, s, this.PI, this.PI + this.HALF_PI);
      }
      this.pop();
    }
  }
});
