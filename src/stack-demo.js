function mountStackDemo(root, { THREE, OrbitControls, pinBase, movingPin, flex, bearing }) {
  const panel = root.querySelector('#stack-demo');
  const canvas = panel.querySelector('[data-demo-canvas]');
  const steps = [...panel.querySelectorAll('[data-demo-step]')];
  const play = panel.querySelector('[data-demo-play]');
  const caption = panel.querySelector('#demo-description');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-120, 120, 90, -90, 0.1, 1800);
  const renderer = new THREE.WebGLRenderer({ canvas, alpha:true, antialias:true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minZoom = .8;
  controls.maxZoom = 3;
  const fitLights = lightStudio(THREE, renderer, scene);
  function makePins(mesh, deformation) {
    return [mesh, mesh.clone()].map(body => createMovingPin(THREE, deformation, body));
  }
  let movingPins = makePins(movingPin, flex);
  const pinLift = pinBase + 3;
  const gap = pinLift + 9;
  const poses = [
    [gap, 2 * gap, pinLift, pinLift],
    [gap, 2 * gap, 0, pinLift],
    [0, gap, 0, pinLift],
    [0, gap, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, gap, 0, 0],
  ];
  const captions = [
    '三层托盘的取机口朝向同一侧。将卡销任一端对准柱顶孔。',
    '压入底层的 4 个卡销。下端弹臂受压收拢，越过窄口后回弹。',
    '让第二层的 4 个底孔对准卡销，平稳下压，直到柱端贴合。',
    '把另外 4 个卡销压入第二层的柱座。',
    '压下第三层，直到四个柱端贴合。两组卡销分别扣住相邻两层。',
    '让手机平放，沿取机口滑入，直到手机由托盘承托。',
    '托住手机，朝取机口平稳抽出。',
    '扶稳下层再提起顶层。卡销可能留在任一层。',
  ];
  const hold = 850;
  const travel = 1100;
  const interval = hold + travel;
  let trays, pins, handset, size, phoneIn, phoneOut, fits, variantKey, modelKey, extent;
  let elapsed = 0;
  let selected = -1;
  let frame = 0;
  let previousTime;

  function render() { renderer.render(scene, camera); }
  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height || !extent) return;
    renderer.setSize(width, height, false);
    const aspect = width / height;
    const halfHeight = Math.max(extent.y, extent.x / aspect) * 1.17;
    camera.left = -halfHeight * aspect;
    camera.right = halfHeight * aspect;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    render();
  }
  function resetView() {
    if (!size) return;
    controls.target.set(0, size.pitch * 1.5, -size.depth / 2);
    camera.position.copy(controls.target).addScaledVector(new THREE.Vector3(.68, .63, 1), 400);
    camera.zoom = 1;
    controls.update();
    camera.updateMatrixWorld();

    const rack = new THREE.Box3().setFromObject(trays);
    rack.max.y = 3 * size.pitch + 2 * gap;
    rack.min.y = 0;
    const envelope = [rack];
    if (fits) {
      const phoneBounds = new THREE.Box3().setFromObject(handset);
      phoneBounds.translate(new THREE.Vector3(0, 0, phoneOut - handset.position.z));
      envelope.push(phoneBounds);
    }
    const screenBounds = new THREE.Box3();
    for (const { min, max } of envelope) {
      for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
        screenBounds.expandByPoint(new THREE.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse));
      }
    }
    const center = screenBounds.getCenter(new THREE.Vector3());
    const shift = new THREE.Vector3(center.x, center.y, 0).applyQuaternion(camera.quaternion);
    controls.target.add(shift);
    camera.position.add(shift);
    controls.update();
    extent = screenBounds.getSize(new THREE.Vector3()).multiplyScalar(.5);
    resize();
  }

  function seek(time) {
    elapsed = Math.min(time, (poses.length - 1) * interval);
    const index = Math.floor(elapsed / interval);
    const fraction = reduceProgress(elapsed % interval);
    const next = Math.min(index + 1, poses.length - 1);
    const pose = poses[index].map((value, axis) => THREE.MathUtils.lerp(value, poses[next][axis], fraction));
    trays.children[1].position.y = size.pitch + pose[0];
    trays.children[2].position.y = 2 * size.pitch + pose[1];
    movingPins[0].update(pose[2], pose[0]);
    movingPins[1].update(pose[3], pose[1] - pose[0]);
    pins.children.forEach((pin, pinIndex) => {
      pin.position.y = pinIndex < 4 ? size.pitch + pose[2] : 2 * size.pitch + pose[0] + pose[3];
    });
    const current = fraction > 0 ? next : index;
    handset.visible = fits && ((index === 4 && fraction > 0) || index === 5 || index === 6);
    handset.position.z = THREE.MathUtils.lerp(index === 5 ? phoneIn : phoneOut, next === 5 ? phoneIn : phoneOut, fraction);
    render();
    if (current === selected) return;
    selected = current;
    for (const [i, button] of steps.entries()) {
      if (i === current) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    }
    caption.textContent = (current === 5 || current === 6) && !fits
      ? '当前尺寸无法演示示例手机的取放。' : captions[current];
    if (current === 5 && variantKey === 'overhang' && fits) {
      caption.textContent += '外悬款会留一段机身在取机口外。';
    }
  }
  function reduceProgress(time) {
    if (reducedMotion.matches) return 0;
    const ratio = Math.max(0, (time - hold) / travel);
    return .5 - Math.cos(Math.PI * ratio) / 2;
  }
  function pause() {
    cancelAnimationFrame(frame);
    frame = 0;
    previousTime = undefined;
    play.textContent = elapsed === 0 ? '播放演示' : elapsed >= (poses.length - 1) * interval ? '重播' : '继续播放';
  }
  function tick(time) {
    let nextTime = elapsed + (previousTime === undefined ? 0 : Math.min(time - previousTime, 64));
    if (!fits && nextTime >= 5 * interval && nextTime < 7 * interval) nextTime = 7 * interval;
    seek(nextTime);
    previousTime = time;
    if (elapsed >= (poses.length - 1) * interval) pause();
    else frame = requestAnimationFrame(tick);
  }
  steps.forEach((button, index) => button.addEventListener('click', () => {
    seek(index * interval);
    pause();
  }));
  play.addEventListener('click', () => {
    if (frame) return pause();
    if (elapsed >= (poses.length - 1) * interval) seek(0);
    play.textContent = '暂停';
    frame = requestAnimationFrame(tick);
  });
  panel.querySelector('[data-demo-reset]').addEventListener('click', resetView);
  controls.addEventListener('change', render);
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => { if (!entry.isIntersecting && frame) pause(); }).observe(panel);
  panel.hidden = false;

  function update(assembly, nextSize, variant, name, travelDepth, canFit) {
    const nextKey = name + ':' + assembly.meshKey;
    if (modelKey === nextKey) return;
    modelKey = nextKey;
    pause();
    scene.remove(trays, pins, handset);
    trays = assembly.trays.clone();
    pins = assembly.pins.clone();
    pins.children.forEach((pin, i) => movingPins[Math.floor(i / 4)].attach(pin));
    handset = assembly.phones.children[0].clone();
    scene.add(trays, pins, handset);
    size = nextSize;
    fitLights(size);
    fits = canFit;
    variantKey = name;
    phoneIn = handset.position.z + assembly.phones.position.z;
    phoneOut = travelDepth + 6;
    handset.position.y = bearing + .02;
    panel.querySelector('[data-demo-variant]').textContent = variant.label;
    panel.querySelector('[data-demo-fit]').hidden = fits;
    steps[5].disabled = steps[6].disabled = !fits;
    selected = -1;
    seek(0);
    pause();
    resetView();
  }
  function setPin(mesh, deformation) {
    movingPins.forEach(pin => pin.dispose());
    movingPins = makePins(mesh, deformation);
    pins.children.forEach((pin, i) => movingPins[Math.floor(i / 4)].attach(pin));
    seek(elapsed);
  }
  return { update, setPin };
}
