// 3D example: shadows, repeated textures, a normal map from noise, a spot light, glowing material, and a custom mesh.
Grafika.sketch({
  params: {
    count: { type: 'int', min: 3, max: 24, default: 11, description: 'Number of pillars' },
    softness: { type: 'number', min: 0, max: 6, default: 1.6, description: 'Softness of shadow edges' },
    dusk: { type: 'boolean', default: false, description: 'Low light + a spot light' }
  },
  setup() {
    this.createCanvas(820, 520, '3d');
    this.camera(316, 378, 578);
    // tiles: an ordinary 2D buffer used as a texture
    const u = this.tiles = this.createGraphics(128, 128);
    u.background('#cfc6b4'); u.noStroke();
    u.fill('#b9ae99'); u.rect(0, 0, 64, 64); u.rect(64, 64, 64, 64);
    u.noFill(); u.stroke('#8f8672'); u.strokeWeight(2); u.rect(0, 0, 128, 128); u.line(64, 0, 64, 128); u.line(0, 64, 128, 64);
    this.relief = this.makeRelief(128);
    // crystal: a hexagonal bipyramid without shared indices -> flat faces
    const P = [], n = 6;
    for (let i = 0; i < n; i++) {
      const a = i / n * this.TWO_PI, b = (i + 1) / n * this.TWO_PI, A = [Math.cos(a), 0, Math.sin(a)], B = [Math.cos(b), 0, Math.sin(b)];
      P.push(0, 1.7, 0, ...B, ...A, 0, -1.7, 0, ...A, ...B);
    }
    this.crystal = this.createMesh({ positions: P }, { size: 120 });
  },
  // normal map (OpenGL) from a noise field
  makeRelief(n) {
    if (typeof document === 'undefined') return { width: n, height: n };
    const c = document.createElement('canvas'); c.width = c.height = n;
    const x = c.getContext('2d'), img = x.createImageData(n, n);
    const h = (i, j) => { const a = (i % n) / n * this.TWO_PI, b = (j % n) / n * this.TWO_PI; return this.noise(Math.cos(a) * 2 + 5.3, Math.sin(a) * 2 + Math.cos(b) * 2 + 9.1, Math.sin(b) * 2 + 3.7); };
    for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const dx = (h(i + 1, j) - h(i + n - 1, j)) * 9, dy = (h(i, j + 1) - h(i, j + n - 1)) * 9, l = Math.hypot(dx, dy, 1);
      img.data[o++] = 128 - dx / l * 127; img.data[o++] = 128 + dy / l * 127; img.data[o++] = 128 + 127 / l; img.data[o++] = 255;
    }
    x.putImageData(img, 0, 0);
    return c;
  },
  draw() {
    const { count, softness, dusk } = this.params, t = this.millis() / 1000;
    this.background(dusk ? '#141a2e' : '#a9c3cf');
    this.orbitControl();
    this.ambientLight(dusk ? '#2a3050' : '#6b7785');
    this.directionalLight(dusk ? '#c9764a' : '#fff0d8', -0.7, dusk ? -0.45 : -1.1, -0.55);
    this.shadows({ softness: softness });
    if (dusk) this.spotLight('#ffe2a8', 0, 330, 60, 0, -1, -0.15, 0.55, 0.5);
    this.noStroke();

    this.push();
    this.translate(0, -90, 0); this.rotateX(-this.HALF_PI);
    this.fill(255); this.texture(this.tiles); this.textureRepeat(9);
    this.plane(1300, 1300);
    this.pop();

    const colors = ['#d1495b', '#edae49', '#66a182', '#2e4057'];
    for (let i = 0; i < count; i++) {
      const a = i / count * this.TWO_PI, h = 90 + this.noise(i * 0.7 + 0.3, 0.5) * 170;
      this.push();
      this.translate(Math.cos(a) * 235, -90 + h / 2, Math.sin(a) * 235);
      this.fill(colors[i % 4]); this.normalMap(this.relief, 0.9); this.textureRepeat(2, 3);
      this.cylinder(24, h, 40);
      this.noNormalMap(); this.textureRepeat(1);
      this.translate(0, h / 2 + 16, 0); this.shininess(60, 0.7); this.sphere(17, 32);
      this.pop();
    }
    this.push();
    this.translate(0, 38 + Math.sin(t * 1.4) * 14, 0); this.rotateY(t * 0.7);
    this.fill('#f7f3e8'); this.emissive(dusk ? '#6a4a20' : '#1c1a14'); this.shininess(40, 0.6);
    this.mesh(this.crystal);
    this.pop();
  }
});
