// Material example: metal on the top row, plastic on the bottom row, from smooth to rough. Click an object to see its name.
Grafika.sketch({
  params: {
    setting: { type: 'choice', options: ['studio', 'sunset', 'day', 'night'] },
    fog: { type: 'boolean', default: false },
    bloom: { type: 'number', min: 0, max: 2, default: 0.35, description: 'Glow of bright areas' }
  },
  setup() {
    this.createCanvas(820, 520, '3d');
    this.camera(0, 210, 760, 0, 40, 0);
    this.toneMapping('aces', 1.15);
    const star = [], n = 10;
    for (let i = 0; i < n; i++) { const a = i / n * this.TWO_PI, r = i % 2 ? 22 : 48; star.push([Math.sin(a) * r, Math.cos(a) * r]); }
    this.star = this.extrude([star, [[-8, -8], [8, -8], [8, 8], [-8, 8]]], 22);
    this.vase = this.lathe([[0, -60], [34, -60], [46, -30], [30, 10], [16, 34], [24, 60], [20, 60], [12, 34], [26, 8], [40, -30], [30, -55], [0, -55]], 64);
    this.picked = null;
  },
  mousePressed() { const p = this.pick(this.mouseX, this.mouseY); this.picked = p && p.tag; },
  draw() {
    const { setting, fog, bloom } = this.params, t = this.millis() / 1000;
    this.background('#15171c');
    this.orbitControl();
    this.environment(setting, { intensity: 0.9 });
    if (fog) this.fog('#8d93a0', 600, 1500); else this.noFog();
    this.directionalLight('#fff3e0', -0.5, -1, -0.6);
    this.shadows({ softness: 2, strength: 0.75 });

    this.push(); this.translate(0, -62, 0); this.rotateX(-this.HALF_PI);
    this.fill('#7b7f88'); this.material({ roughness: 0.55 }); this.tag('floor'); this.disc(620, 0, 96); this.pop();

    const metal = ['#ffd27a', '#e8a07c', '#dfe3ea', '#9fb4c8', '#c9a0dc'], plastic = ['#d1495b', '#edae49', '#66a182', '#3f7cac', '#f4f1de'];
    for (let i = 0; i < 5; i++) for (const [j, tones] of [metal, plastic].entries()) {
      this.push();
      this.translate((i - 2) * 122, j ? -24 : 62, j ? 130 : -30);
      this.fill(tones[i]); this.material({ roughness: 0.05 + i * 0.22, metalness: j ? 0 : 1 });
      this.tag((j ? 'plastic ' : 'metal ') + (i + 1));
      if (this.picked === this._tag) this.emissive('#3a2a10');
      this.sphere(j ? 38 : 48, 64);
      this.pop();
    }
    this.fill('#ffd27a'); this.material({ roughness: 0.18, metalness: 1 });
    this.push(); this.translate(-390, 60, -40); this.rotateY(t * 0.6); this.tag('star'); this.mesh(this.star); this.pop();
    this.push(); this.translate(390, 60, -40); this.rotateY(-t * 0.5); this.tag('knot'); this.fill('#9fd8cb'); this.torusKnot(42, 11, 2, 3); this.pop();
    this.push(); this.translate(-370, 0, 170); this.tag('vase'); this.fill('#3f7cac'); this.material({ roughness: 0.12 }); this.mesh(this.vase); this.pop();
    this.push(); this.translate(370, -14, 170); this.rotateY(t); this.tag('crystal'); this.stroke('#ffffff'); this.strokeWeight(1.5); this.wireframe(); this.polyhedron(20, 46); this.pop();

    this.tag(null); this.textFont('Georgia'); this.textAlign(this.CENTER, this.CENTER); this.textSize(26); this.fill('#ffffff');
    this.text3D(this.picked || 'smooth  →  rough', 0, 168, -30, { billboard: true });
    if (bloom > 0) this.filter('bloom', bloom);
    this.filter('vignette', 0.35);
  }
});
