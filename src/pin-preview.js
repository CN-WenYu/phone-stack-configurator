function mountPinModel(root, { THREE, OrbitControls, pin }) {
  const canvas = root.querySelector('[data-pin-canvas]');
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 100);
  const renderer = new THREE.WebGLRenderer({ canvas, alpha:true, antialias:true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  const part = pin.clone();
  const bounds = new THREE.Box3().setFromObject(part);
  part.position.copy(bounds.getCenter(new THREE.Vector3()).negate());
  const size = bounds.getSize(new THREE.Vector3()).length();
  scene.add(part);
  lightStudio(THREE, renderer, scene, { detail:true });

  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minZoom = 0.8;
  controls.maxZoom = 3;
  const angles = { iso:[9, 8, 22], front:[0, 0, 24], side:[24, 0, 0] };
  const buttons = [...root.querySelectorAll('[data-pin-view]')];
  function render() { renderer.render(scene, camera); }
  function setAngle(angle) {
    camera.position.set(...angles[angle]);
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    controls.update();
    for (const button of buttons) {
      const selected = button.dataset.pinView === angle;
      button.setAttribute('aria-pressed', String(selected));
      button.classList.toggle('btn-primary', selected);
    }
    render();
  }
  for (const button of buttons) {
    button.addEventListener('click', () => setAngle(button.dataset.pinView));
  }
  controls.addEventListener('start', () => {
    for (const button of buttons) {
      button.setAttribute('aria-pressed', 'false');
      button.classList.remove('btn-primary');
    }
  });
  controls.addEventListener('change', render);
  new ResizeObserver(() => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const aspect = width / height;
    renderer.setSize(width, height, false);
    camera.top = size * .65 / Math.min(1, aspect);
    camera.bottom = -camera.top;
    camera.right = camera.top * aspect;
    camera.left = -camera.right;
    camera.updateProjectionMatrix();
    render();
  }).observe(canvas);
  setAngle('iso');
  return render;
}

function mountPinAssembly(root, { postWidth, pinBase, flex, socketProfile }) {
  const panel = root.querySelector('#pin-assembly');
  const anchor = panel.querySelector('[data-anchor-section]');
  const receiver = panel.querySelector('[data-receiver-section]');
  const pin = panel.querySelector('[data-pin-section]');
  const play = panel.querySelector('[data-pin-play]');
  const buttons = [...panel.querySelectorAll('[data-pin-step]')];
  const description = panel.querySelector('#pin-step-description');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const zoom = panel.querySelector('[data-flex-zoom]');
  const rest = panel.querySelector('[data-rest-outline]');
  const label = panel.querySelector('[data-flex-label]');
  const lowerGap = flex.lower.barb - socketProfile[1][0];
  const upperGap = flex.upper.barb - socketProfile[1][0];
  const steps = [
    { pinY:pinBase + 2, upperY:22, copy:'卡销两端相同，任选一端对准下层柱座。' },
    { pinY:lowerGap, upperY:22, copy:'孔口挤压下端，两侧弹臂向槽内弯曲。虚线标出未受压时的轮廓。' },
    { pinY:0, upperY:22, copy:'下端越过窄口后回弹，中段凸台对准接缝。' },
    { pinY:0, upperY:upperGap, copy:'压下上层，孔口沿斜面滑动，上端弹臂向内收拢。' },
    { pinY:0, upperY:0, copy:'上端弹臂在孔内回弹，两层柱端贴合。' },
    { pinY:0, upperY:upperGap, copy:'扶稳下层，提起上层。上端弹臂再次收拢，滑过窄口。' },
    { pinY:0, upperY:12, copy:'这里演示上端脱开。实际拆开时，卡销可能留在任一层。' },
  ];
  const path = points => 'M ' + points.map(([x, y]) => x.toFixed(5) + ' ' + y.toFixed(5)).join(' L ') + ' Z';
  function socketPath(profile, direction) {
    const half = postWidth / 2;
    const end = direction * (profile.at(-1)[0] + 1.4);
    const left = profile.map(([depth, width]) => [-width, depth * direction]);
    const right = left.slice().reverse().map(([x, y]) => [-x, y]);
    return path([...left, ...right, [half, 0], [half, end], [-half, end], [-half, 0]]);
  }
  anchor.setAttribute('d', socketPath(socketProfile, -1));
  receiver.setAttribute('d', socketPath(socketProfile, 1));

  rest.setAttribute('d', path(flex.contour));
  function draw(pinY, upperY, showLower) {
    const bottom = flex.lower.bend(pinY);
    const top = flex.upper.bend(upperY - pinY);
    receiver.setAttribute('transform', 'translate(0 ' + upperY + ')');
    pin.setAttribute('transform', 'translate(0 ' + pinY + ')');
    pin.setAttribute('d', path(flex.contour.map(([x, y]) => [x + flex.offset(x, y, bottom, top), y])));

    const focus = showLower ? -flex.lower.tip / 2 : flex.upper.tip / 2;
    zoom.setAttribute('viewBox', '-5 ' + (-pinY - focus - 5) + ' 10 10');
    rest.setAttribute('transform', 'translate(0 ' + -pinY + ') scale(1 -1)');
    const bent = (showLower ? bottom : top) > .001;
    rest.style.display = bent ? '' : 'none';
    const title = (showLower ? '下端' : '上端') + (bent ? ' · 受压弯曲' : ' · 自然状态');
    if (label.textContent !== title) label.textContent = title;
  }

  const hold = 550;
  const travel = 1050;
  const interval = hold + travel;
  const last = steps.length - 1;
  let elapsed = 0;
  let previousTime;
  let frame = 0;
  let selectedStep = -1;
  function seek(time) {
    elapsed = Math.min(time, last * interval);
    const current = Math.floor(elapsed / interval);
    const from = steps[current];
    const to = steps[Math.min(current + 1, last)];
    const fraction = reduceMotion.matches ? 0 : Math.max(0, (elapsed % interval - hold) / travel);
    // Slow the last millimetre at the rim so the small deflection is visible.
    const eased = (1 - Math.cos(Math.PI * fraction)) / 2;
    const position = current === 4 ? eased ** 2 : 1 - (1 - eased) ** 2;
    const active = fraction > 0 ? current + 1 : current;
    draw(from.pinY + (to.pinY - from.pinY) * position,
      from.upperY + (to.upperY - from.upperY) * position, active <= 2);
    if (selectedStep === active) return;
    selectedStep = active;
    for (const [i, button] of buttons.entries()) {
      button.setAttribute('aria-pressed', String(i === active));
      button.classList.toggle('btn-primary', i === active);
    }
    description.textContent = steps[active].copy;
  }
  function pause() {
    cancelAnimationFrame(frame);
    frame = 0;
    previousTime = undefined;
    play.textContent = elapsed === 0 ? '播放演示' : elapsed >= last * interval ? '重播' : '继续播放';
  }
  function tick(time) {
    seek(elapsed + (previousTime === undefined ? 0 : Math.min(time - previousTime, 48)));
    previousTime = time;
    if (elapsed >= last * interval) pause();
    else frame = requestAnimationFrame(tick);
  }
  for (const [i, button] of buttons.entries()) {
    button.addEventListener('click', () => {
      seek(i * interval);
      pause();
    });
  }
  play.addEventListener('click', () => {
    if (frame) {
      pause();
      return;
    }
    if (elapsed >= last * interval) seek(0);
    play.textContent = '暂停';
    frame = requestAnimationFrame(tick);
  });
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting && frame) pause();
  }).observe(panel);
  seek(0);
  return nextFlex => {
    flex = nextFlex;
    rest.setAttribute('d', path(flex.contour));
    seek(elapsed);
  };
}
