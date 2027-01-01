// Texture mapping example: eight ways to put an image on a 3D shape.
// Every image is made with createGraphics(), so there are no files to load.
Grafika.sketch({
  params: {
    palette: { type: 'choice', options: ['ceramic', 'night', 'market'] },
    spin: { type: 'boolean', default: true }
  },
  setup() {
    this.createCanvas(960, 600, '3d');
    const make = (n, f) => { const g = this.createGraphics(n, n, '2d', { pixelDensity: 1 }); g.noStroke(); f(g, n); const im = g.toImage(); g.remove(); return im; };
    this.W = { ceramic: ['#f3ead7', '#1d4e6b', '#d9793d', '#cfd8d6'], night: ['#e8e3f5', '#352a6b', '#e0557a', '#3a3f58'], market: ['#fff3d0', '#0f7b6c', '#e2413b', '#ead9b4'] }[this.params.palette];
    const [a, b, c] = this.W;
    this.kawung = make(256, (g, n) => { g.background(a); for (const [x, y] of [[0, 0], [n, 0], [0, n], [n, n], [n / 2, n / 2]]) for (let i = 0; i < 4; i++) { g.push(); g.translate(x, y); g.rotate(Math.PI / 4 + i * Math.PI / 2); g.fill(i % 2 ? b : c); g.ellipse(n * 0.19, 0, n * 0.27, n * 0.13); g.fill(a); g.ellipse(n * 0.19, 0, n * 0.12, n * 0.025); g.pop(); } });
    this.bumps = make(256, (g, n) => { for (let y = 0; y < n; y += 2) for (let x = 0; x < n; x += 2) { const r = Math.hypot(x - n / 2, y - n / 2) / n; g.fill(127 + 120 * Math.cos(r * 34) * Math.max(0, 1 - r * 1.9)); g.rect(x, y, 2.2, 2.2); } g.filter('blur', 3); }); // smooth: steps in a height map show up as lines
    this.holes = make(256, (g, n) => { g.background(255); g.fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.circle((i + 0.5) * n / 4, (j + 0.5) * n / 4, n * 0.17); });
    this.scratches = make(256, (g, n) => { g.background(90); for (let i = 0; i < 500; i++) { g.fill(this.random(40, 235)); g.rect(0, this.random(n), n, this.random(0.5, 2.5)); } });
    this.wax = make(256, (g, n) => { g.background(b); g.fill(g.radialGradient(n * 0.36, n * 0.3, n * 0.62, [a, c, b])); g.circle(n / 2, n / 2, n * 1.02); });
    this.faces = [c, b, a, b, c, a].map((w, i) => make(128, (g, n) => { g.background(w); g.fill(w === a ? b : a); const p = [[1], [1, 1], [1, 1, 1], [2, 2], [2, 1, 2], [2, 2, 2]][i]; p.forEach((k, r) => { for (let q = 0; q < k; q++) g.circle(n * (k === 1 ? 0.5 : 0.28 + q * 0.44), n * (p.length === 1 ? 0.5 : 0.24 + r * 0.52 / (p.length - 1)), n * 0.17); }); }));
  },
  draw() {
    const t = this.params.spin ? this.millis() / 1000 : 0, [a, , c, floor] = this.W;
    this.background(floor); this.toneMapping('aces', 0.95); this.fog(floor, 900, 2200);
    this.camera(0, 95, 470, 0, 26, 0);
    this.environment('day', { background: false, intensity: 0.55, rotation: 0.6 });
    this.directionalLight(255, 244, 228, -0.7, -1.4, -0.9); this.shadows({ softness: 2 });
    this.noStroke();
    this.push(); this.fill(floor); this.material({ roughness: 0.95 }); this.translate(0, -112, 0); this.rotateX(-this.HALF_PI); this.plane(5000, 5000); this.pop();
    const place = (i, name, draw) => { this.push(); this.translate((i % 4 - 1.5) * 185, i < 4 ? 112 : -46, i < 4 ? -90 : 60); this.rotateY(t * 0.4 + i * 0.5); this.fill(255); this.tag(name); draw(); this.pop(); };
    place(0, 'uv', () => { this.material({ roughness: 0.35 }); this.texture(this.kawung); this.textureRepeat(4, 2); this.sphere(62, 64); });
    place(1, 'triplanar', () => { this.material({ roughness: 0.4 }); this.texture(this.kawung); this.textureMapping('box', { size: 62 }); this.torusKnot(44, 17); });
    place(2, 'six-faces', () => { this.material({ roughness: 0.5 }); this.texture(this.faces); this.rotateX(0.5); this.box(86); });
    place(3, 'alphaMap', () => { this.fill(c); this.material({ roughness: 0.4 }); this.textureMaps({ alphaMap: { image: this.holes, repeat: [4, 2] }, alphaTest: 0.5 }); this.sphere(62, 64); });
    place(4, 'displacement', () => { this.fill(a); this.material({ roughness: 0.45 }); this.textureMaps({ displacementMap: { image: this.bumps, repeat: [3, 2] }, displacementScale: 15 }); this.sphere(54, 192); });
    place(5, 'roughnessMap', () => { this.fill(230); this.textureMaps({ roughnessMap: { image: this.scratches, repeat: [1, 2] } }); this.material({ roughness: 0.75, metalness: 1 }); this.cylinder(48, 104, 64); });
    place(6, 'matcap', () => { this.textureMaps({ matcap: this.wax }); this.torus(44, 20, 64); });
    place(7, 'glass', () => { this.fill(a); this.material({ roughness: 0.03, refraction: 1, ior: 1.45 }); this.polyhedron(20, 60); });
  }
});
