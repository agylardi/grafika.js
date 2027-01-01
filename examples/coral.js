// Custom shader example: displace moves vertices, surface colors them, effect processes the whole canvas.
// Lights, shadows, and pick are still handled by grafika.js.
Grafika.sketch({
  params: {
    palette: { type: 'choice', options: ['coral', 'moss', 'obsidian'] },
    waves: { type: 'number', min: 0, max: 60, default: 34, description: 'Bump height (px)' },
    grain: { type: 'number', min: 0, max: 0.2, default: 0.05, description: 'Film grain' }
  },
  setup() {
    this.createCanvas(720, 520, '3d');
    this.form = this.createShader(`
      uniform float height;
      uniform vec3 valley, peak;
      float field(vec3 p) {
        float a = 0.0, k = 0.55;
        for (int i = 0; i < 4; i++) { a += k * noise(p); p = p * 2.03 + 7.1; k *= 0.5; }
        return a;
      }
      vec3 displace(vec3 p, vec3 n, vec2 uv) {
        return p + n * height * (field(p * 0.022 + time * 0.12) * 2.0 - 0.9);
      }
      void surface(inout Surface s) {
        float h = smoothstep(95.0, 150.0, length(s.position));
        float band = smoothstep(0.42, 0.5, abs(fract(length(s.position) * 0.11) - 0.5));
        s.color = mix(valley, peak, h) * (1.0 - 0.25 * band);
        s.roughness = mix(0.75, 0.22, h);
        float rim = pow(1.0 - max(dot(normalize(s.normal), s.view), 0.0), 3.0);
        s.emission = peak * rim * 0.35;
      }`);
    this.finish = this.createShader(`
      uniform float grain;
      vec4 effect(vec2 uv, vec4 color) {
        vec2 d = (uv - 0.5) * 0.006;
        vec3 c = vec3(tex(uv + d).r, color.g, tex(uv - d).b);
        c *= 1.0 - 0.55 * dot(uv - 0.5, uv - 0.5) * 2.0;
        return vec4(c + (rand(gl_FragCoord.xy + frame) - 0.5) * grain, 1.0);
      }`);
  },
  draw() {
    const [sky, floor, valley, peak] = { coral: ['#20303f', '#5b6f7c', '#7a1f3d', '#ff9b71'], moss: ['#1c2a22', '#5d6b57', '#17402f', '#c9d86a'], obsidian: ['#26242c', '#6b6774', '#15131c', '#a9b8ff'] }[this.params.palette];
    const t = this.millis() / 1000;
    this.background(sky); this.toneMapping('aces', 1.15);
    this.camera(330 * Math.sin(t * 0.15), 150, 330 * Math.cos(t * 0.15));
    this.fog(sky, 420, 1500);
    this.environment('studio', { intensity: 0.35, background: false });
    this.ambientLight(30); this.directionalLight(255, 238, 214, -1, -1.6, -0.8); this.shadows({ softness: 2 });
    this.noStroke();
    this.shader(this.form, { height: this.params.waves, valley, peak });
    this.material({ roughness: 0.5 }); this.tag('coral'); this.sphere(120, 200);
    this.noShader(); this.tag('floor'); this.fill(floor); this.material({ roughness: 0.9 });
    this.push(); this.translate(0, -165, 0); this.rotateX(-this.HALF_PI); this.plane(6000, 6000); this.pop();
    this.filter(this.finish, { grain: this.params.grain });
  }
});
