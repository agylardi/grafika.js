// HDR panorama example: one image provides the background, reflections, and all ambient light.
// Panorama: "Venice Sunset" by Greg Zaal, Poly Haven, CC0 license.
// Compare: node grafika-agent.mjs batch examples/sunset.js --vary light=hdr,studio
Grafika.sketch({
  params: {
    light: { type: 'choice', options: ['hdr', 'studio'], description: 'Source of ambient light' },
    exposure: { type: 'number', min: 0.2, max: 3, default: 0.9, description: 'Like camera exposure' }
  },
  async setup() {
    this.createCanvas(900, 560, '3d');
    this.venice = await this.loadHDR('venice_sunset_512.hdr');
    // a twisted square ring: each side has its own vertices, so it is smooth along its length but sharp at the edges
    const P = [], I = [], n = 240, point = (i, j) => { const u = i / n * Math.PI * 2, v = j / 4 * Math.PI * 2 + u * 1.25, r = 74 + Math.cos(v) * 21; return [r * Math.cos(u), r * Math.sin(u), Math.sin(v) * 21]; };
    for (let j = 0; j < 4; j++) for (let i = 0; i <= n; i++) { const k = P.length; P.push(point(i, j), point(i, j + 1)); if (i < n) I.push([k, k + 2, k + 1], [k + 1, k + 2, k + 3]); }
    this.ring = this.createMesh({ positions: P, indices: I });
  },
  draw() {
    const t = this.millis() / 1000;
    this.background(20); this.toneMapping('aces', this.params.exposure);
    this.camera(420 * Math.sin(t * 0.2 - 0.5), 60, 420 * Math.cos(t * 0.2 - 0.5));
    this.environment(this.params.light === 'hdr' ? this.venice : 'studio');
    this.noStroke();
    this.push(); this.fill('#ffcf7a'); this.material({ metalness: 1, roughness: 0.16 }); this.tag('gold ring'); this.rotateY(t * 0.5); this.rotateX(0.5); this.mesh(this.ring); this.pop();
    this.push(); this.fill(255); this.material({ roughness: 0, refraction: 1, ior: 1.45 }); this.tag('glass'); this.sphere(34, 96); this.pop();
    [['#ffffff', 1, 0], ['#e8a48c', 1, 0.35], ['#7fb8c9', 0, 0.12], ['#d96a4a', 0, 0.6]].forEach(([w, metal, rough], i) => {
      const a = i * Math.PI / 2 + t * 0.35; this.push(); this.translate(Math.cos(a) * 170, Math.sin(a * 2 + t) * 16, Math.sin(a) * 170); this.fill(w); this.material({ metalness: metal, roughness: rough }); this.tag('ball ' + (i + 1)); this.sphere(26, 64); this.pop();
    });
    this.filter('bloom', 0.18);
  }
});
