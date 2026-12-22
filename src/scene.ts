import * as T from "three";
export function mount(el: HTMLElement, paused: boolean) {
  const renderer = new T.WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-2, 2, 2, -2, 0.1, 30);
  camera.position.z = 7;
  const g = new T.Group();
  scene.add(g);
  const shape = new T.Shape();
  shape.moveTo(0, -1.14);
  shape.bezierCurveTo(-0.25, -0.94, -1.39, -0.24, -1.39, 0.46);
  shape.bezierCurveTo(-1.39, 1.26, -0.43, 1.45, 0, 0.75);
  shape.bezierCurveTo(0.43, 1.45, 1.39, 1.26, 1.39, 0.46);
  shape.bezierCurveTo(1.39, -0.24, 0.25, -0.94, 0, -1.14);
  const geo = new T.ExtrudeGeometry(shape, {
    depth: 0.22,
    bevelThickness: 0.33,
    bevelSize: 0.21,
    bevelSegments: 12,
    curveSegments: 24,
  });
  geo.center();
  const heart = new T.Mesh(
    geo,
    new T.MeshPhongMaterial({
      color: 0xff517c,
      specular: 0xffdfef,
      shininess: 36,
    }),
  );
  g.add(heart);
  const ink = new T.MeshBasicMaterial({ color: 0x662038 });
  for (const side of [-1, 1]) {
    const eye = new T.Mesh(
      new T.TorusGeometry(0.113, 0.027, 8, 24, Math.PI),
      ink,
    );
    eye.position.set(side * 0.46, 0.13, 0.48);
    g.add(eye);
    const blush = new T.Mesh(
      new T.SphereGeometry(0.13, 20, 12),
      new T.MeshBasicMaterial({ color: 0xff96a3 }),
    );
    blush.scale.set(1.15, 0.58, 0.2);
    blush.position.set(side * 0.62, -0.08, 0.48);
    g.add(blush);
  }
  const smile = new T.Mesh(
    new T.TorusGeometry(0.14, 0.029, 8, 24, Math.PI),
    ink,
  );
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.035, 0.48);
  g.add(smile);
  const light = new T.DirectionalLight(0xfff1e7, 2.6);
  light.position.set(-3, 6, 5);
  scene.add(light, new T.HemisphereLight(0xffffff, 0xff9cb2, 1.8));
  el.appendChild(renderer.domElement);
  let frame = 0,
    last = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function draw(time: number) {
    const t = time * 0.0023;
    g.position.y = 0.28 * Math.sin(t);
    g.rotation.z = -0.14 + 0.08 * Math.sin(t);
    g.rotation.y = 0.25 * Math.cos(t);
    const scale = 1 - 0.055 * Math.max(0, -Math.sin(t)) ** 12;
    g.scale.set(1 / scale, scale, 1);
    renderer.render(scene, camera);
  }
  function loop(t: number) {
    if (t - last > 32) {
      draw(t);
      last = t;
    }
    frame = requestAnimationFrame(loop);
  }
  function restart() {
    cancelAnimationFrame(frame);
    draw(0);
    if (!paused && !document.hidden && !reduced.matches)
      frame = requestAnimationFrame(loop);
  }
  const observer = new ResizeObserver(() => {
    const size = Math.max(1, Math.min(el.clientWidth, el.clientHeight));
    renderer.setSize(size, size);
    draw(last);
  });
  observer.observe(el);
  restart();
  document.addEventListener("visibilitychange", restart);
  reduced.addEventListener("change", restart);
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    document.removeEventListener("visibilitychange", restart);
    reduced.removeEventListener("change", restart);
    g.traverse((o) => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
    renderer.dispose();
    renderer.domElement.remove();
  };
}
