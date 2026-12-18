const root = document.getElementById('stack-preview');
const status = root.querySelector('.stack-status');
try {
  const { THREE, OrbitControls } = globalThis.PhoneStackThree;
  const compressed = Uint8Array.from(atob(root.querySelector('[data-tray-meshes]').textContent), c => c.charCodeAt(0));
  const unpacked = await new Response(new Blob([compressed]).stream()
    .pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const header = new DataView(unpacked);
  const metadataLength = header.getUint32(0, true);
  const { bearing, pitch, postWidth, postDepth, socketProfile,
    pinBase, pinThickness, pinFits, chargingOpening, phone, variants } = JSON.parse(
    new TextDecoder().decode(new Uint8Array(unpacked, 4, metadataLength))
  );
  const socketDepth = socketProfile.at(-1)[0];
  const meshBuffer = new DataView(unpacked, 4 + metadataLength);
  const canvas = root.querySelector('[data-stack-canvas]');
  const stage = root.querySelector('.stack-stage');
  const summary = root.querySelector('#stack-dimensions');
  const sideOptions = root.querySelector('[data-short-options]');
  const showPhones = root.querySelector('[data-phones]');
  const showCables = root.querySelector('[data-cables]');
  const explode = root.querySelector('[data-explode]');
  const openArea = root.querySelector('#stack-open-area');
  const openValue = root.querySelector('#stack-open-value');
  const save = root.querySelector('[data-save-stl]');
  const sizeForm = root.querySelector('#stack-size-form');
  const sizeFields = [...sizeForm.querySelectorAll('input')];
  const sizeError = root.querySelector('#stack-size-error');
  const fitMessage = root.querySelector('#stack-fit');
  const viewButtons = [...root.querySelectorAll('[data-view]')];
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-150, 150, 90, -90, 0.1, 1800);
  const renderer = new THREE.WebGLRenderer({ canvas, alpha:true, antialias:true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minZoom = 0.65;
  controls.maxZoom = 3.5;
  controls.minPolarAngle = 0.002;
  controls.maxPolarAngle = Math.PI * 0.92;

  const matteWhite = new THREE.MeshStandardMaterial({ color:0xfaf9f6, roughness:.78 });
  const phoneMaterial = new THREE.MeshStandardMaterial({ color:0x77787c, roughness:.46 });
  const cableMaterial = new THREE.MeshStandardMaterial({ color:0xa4a4a5, roughness:.62 });
  const outline = new THREE.LineBasicMaterial({ color:0x333339, transparent:true, opacity:.11 });
  const fitLights = lightStudio(THREE, renderer, scene);

  function solid(geometry, material) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }

  function meshGroup(geometry, material, threshold) {
    const group = new THREE.Group();
    group.add(solid(geometry, material));
    group.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, threshold), outline));
    return group;
  }

  function readMesh(offset) {
    const vertexCount = meshBuffer.getUint16(offset, true);
    const faceCount = meshBuffer.getUint16(offset + 2, true);
    const percent = meshBuffer.getUint16(offset + 4, true) / 10;
    offset += 6;
    const vertices = new Float32Array(vertexCount * 3);
    const triangles = new Uint16Array(faceCount * 3);
    for (let axis = 0; axis < 3; axis++) {
      let current = 0;
      for (let i = axis; i < vertices.length; i += 3) {
        current += meshBuffer.getInt32(offset, true);
        vertices[i] = current / 100000;
        offset += 4;
      }
    }
    for (let axis = 0; axis < 3; axis++) {
      let current = 0;
      for (let i = axis; i < triangles.length; i += 3) {
        current += meshBuffer.getInt16(offset, true);
        triangles[i] = current;
        offset += 2;
      }
    }
    return { vertices, triangles, percent };
  }

  function resizeAxis(span, inset, delta, opening) {
    if (Math.abs(delta) < 1e-5) return [];
    if (!opening) return [[inset, span - inset, delta]];
    const left = (span - opening) / 2;
    return [[inset, left, delta / 2], [span - left, span - inset, delta / 2]];
  }

  function resizeMesh(mesh, template, size) {
    const axes = [
      resizeAxis(template.across, postWidth, size.across - template.across, template.rearOpening ? chargingOpening : 0),
      resizeAxis(template.depth, postDepth, size.depth - template.depth, chargingOpening),
      Math.abs(size.pitch - pitch) < 1e-5 ? [] : [[socketDepth, pitch - socketDepth, size.pitch - pitch]],
    ];
    if (axes.every(segments => segments.length === 0)) return mesh;
    const vertices = [];
    const triangles = [];
    const index = new Map();
    function add(point) {
      const coordinates = point.map((value, axis) => {
        const shift = axes[axis].reduce((sum, [start, stop, delta]) => {
          const weight = Math.min(1, Math.max(0, (value - start) / (stop - start)));
          return sum + weight * delta;
        }, 0);
        return Math.round((value + shift) * 100000) / 100000;
      });
      const key = coordinates.join(',');
      if (!index.has(key)) {
        index.set(key, vertices.length / 3);
        vertices.push(...coordinates);
      }
      return index.get(key);
    }

    // Subdivide faces crossing a resize boundary so the warp preserves their topology.
    function split(face, axis, plane) {
      const side = point => Math.abs(point[axis] - plane) < 1e-5 ? 0 : Math.sign(point[axis] - plane);
      const sides = face.map(side);
      if (!sides.includes(-1) || !sides.includes(1)) return [face];
      const lower = [], upper = [];
      for (let i = 0; i < face.length; i++) {
        const j = (i + 1) % face.length;
        const a = face[i], b = face[j];
        if (sides[i] <= 0) lower.push(a);
        if (sides[i] >= 0) upper.push(a);
        if (sides[i] * sides[j] >= 0) continue;
        const t = (plane - a[axis]) / (b[axis] - a[axis]);
        const point = a.map((value, k) => k === axis ? plane : value + t * (b[k] - value));
        lower.push(point);
        upper.push(point);
      }
      return [lower, upper];
    }

    for (let i = 0; i < mesh.triangles.length; i += 3) {
      let faces = [[...mesh.triangles.subarray(i, i + 3)].map(n => [...mesh.vertices.subarray(n * 3, n * 3 + 3)])];
      for (const [axis, segments] of axes.entries()) {
        for (const [start, stop] of segments) {
          for (const plane of [start, stop]) faces = faces.flatMap(face => split(face, axis, plane));
        }
      }
      for (const face of faces) {
        const corners = face.map(add).filter((value, n, ids) => value !== ids[(n + ids.length - 1) % ids.length]);
        if (corners.length === 3) {
          triangles.push(...corners);
        } else if (corners.length > 3) {
          const center = face[0].map((_, axis) => face.reduce((total, point) => total + point[axis], 0) / face.length);
          const middle = add(center);
          for (let j = 0; j < corners.length; j++) triangles.push(middle, corners[j], corners[(j + 1) % corners.length]);
        }
      }
    }
    return { vertices:new Float32Array(vertices), triangles:new Uint16Array(triangles), percent:mesh.percent };
  }

  function trayGeometry(variant, mesh) {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(mesh.vertices.length);
    for (let i = 0; i < positions.length; i += 3) {
      positions[i] = mesh.vertices[i] - variant.across / 2;
      positions[i + 1] = mesh.vertices[i + 2];
      positions[i + 2] = -mesh.vertices[i + 1];
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setIndex(new THREE.BufferAttribute(mesh.triangles, 1));
    const faces = geometry.toNonIndexed();
    faces.computeVertexNormals();
    geometry.dispose();
    return faces;
  }

  const gap = root.querySelector('[data-pin-gap]');
  const bite = root.querySelector('[data-pin-bite]');
  for (const value of new Set(pinFits.map(fit => fit.gap))) {
    gap.add(new Option(value.toFixed(2), value));
  }
  for (const value of new Set(pinFits.map(fit => fit.bite))) {
    bite.add(new Option(value.toFixed(2), value));
  }
  gap.selectedIndex = bite.selectedIndex = 1;
  function pinGeometry(mesh) {
    return trayGeometry({ across:0 }, mesh)
      .rotateX(Math.PI / 2).translate(0, -pinBase, -pinThickness / 2);
  }
  function selectedPin() {
    const fit = pinFits.find(item => item.gap === Number(gap.value) && item.bite === Number(bite.value));
    const mesh = readMesh(fit.static);
    return { mesh, body:pinGeometry(mesh), movingPin:pinGeometry(readMesh(fit.moving)),
      flex:createPinFlex(fit.profile, socketProfile) };
  }
  let { mesh:pinMesh, body, movingPin, flex } = selectedPin();
  const pin = meshGroup(body, matteWhite, 28);
  pin.children[1].material = new THREE.LineBasicMaterial({ color:0x303136, transparent:true, opacity:.32 });
  root.querySelector('[data-pin-details]').hidden = false;
  const renderPin = mountPinModel(root, { THREE, OrbitControls, pin });
  const setSection = mountPinAssembly(root, { postWidth, pinBase, flex, socketProfile });
  const stackDemo = mountStackDemo(root, { THREE, OrbitControls, pinBase, movingPin, flex, bearing });
  function changePin() {
    const next = selectedPin();
    pinMesh = next.mesh;
    // Static clones in every tray and the detail view share these geometries.
    body.dispose();
    body.copy(next.body);
    const edges = pin.children[1].geometry;
    edges.dispose();
    edges.copy(new THREE.EdgesGeometry(body, 28));
    setSection(next.flex);
    stackDemo.setPin(next.movingPin, next.flex);
    renderPin();
    render();
  }
  gap.addEventListener('change', changePin);
  bite.addEventListener('change', changePin);

  function phoneGeometry(across, insertion, thickness = phone.thickness) {
    const radius = 6;
    const half = across / 2;
    const shape = new THREE.Shape()
      .moveTo(-half + radius, 0).lineTo(half - radius, 0)
      .quadraticCurveTo(half, 0, half, radius)
      .lineTo(half, insertion - radius)
      .quadraticCurveTo(half, insertion, half - radius, insertion)
      .lineTo(-half + radius, insertion)
      .quadraticCurveTo(-half, insertion, -half, insertion - radius)
      .lineTo(-half, radius).quadraticCurveTo(-half, 0, -half + radius, 0);
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth:thickness, bevelEnabled:false, curveSegments:6
    });
    geometry.rotateX(-Math.PI / 2);
    return geometry;
  }

  const plugGeometry = new THREE.BoxGeometry(14, 9, 19);
  const wireGeometry = new THREE.CylinderGeometry(1.8, 1.8, 35, 16)
    .rotateX(Math.PI / 2);
  function chargingCable(x, y, z, angle) {
    const cable = new THREE.Group();
    const plug = solid(plugGeometry, cableMaterial);
    plug.position.z = 9.5;
    const wire = solid(wireGeometry, cableMaterial);
    wire.position.z = 36.5;
    cable.add(plug, wire);
    cable.position.set(x, y, z);
    cable.rotation.y = angle;
    return cable;
  }

  const screenMaterial = new THREE.MeshStandardMaterial({ color:0x3a3b40, roughness:.35 });
  const assemblies = {};
  for (const [name, variant] of Object.entries(variants)) {
    const trays = new THREE.Group();
    const pins = new THREE.Group();
    const phones = new THREE.Group();
    const cables = new THREE.Group();
    const assembly = new THREE.Group();
    const phoneAcross = name === 'long' ? phone.length : phone.width;
    const phoneTravel = name === 'long' ? phone.width : phone.length;
    const mobile = meshGroup(phoneGeometry(phoneAcross, phoneTravel), phoneMaterial, 50);
    const screen = solid(phoneGeometry(phoneAcross - 4, phoneTravel - 4, .02), screenMaterial);
    screen.position.set(0, phone.thickness, -2);
    mobile.add(screen);
    for (let layer = 0; layer < 2; layer++) {
      const handset = mobile.clone();
      handset.position.set(0, bearing + layer * pitch + 0.02,
        (name === 'long' ? phone.width : phone.length) - variant.insertion);
      phones.add(handset);
    }
    const socketHeight = bearing + phone.thickness / 2;
    if (name === 'long') {
      const socketDepth = phone.width / 2 - variant.insertion;
      cables.add(
        chargingCable(-phone.length / 2, socketHeight, socketDepth, -Math.PI / 2),
        chargingCable(phone.length / 2, socketHeight + pitch, socketDepth, Math.PI / 2)
      );
    } else {
      cables.add(
        chargingCable(0, socketHeight, -variant.insertion, Math.PI),
        chargingCable(0, socketHeight + pitch, phone.length - variant.insertion, 0)
      );
    }
    assembly.add(trays, pins, phones, cables);
    scene.add(assembly);
    assemblies[name] = { assembly, phones, trays, pins, cables };
  }

  function setTray(assembly, template, size, offset) {
    const meshKey = [offset, size.across, size.depth, size.pitch].join(':');
    if (assembly.meshKey === meshKey) return;
    if (assembly.trays.children.length) {
      for (const part of assembly.trays.children[0].children) part.geometry.dispose();
      assembly.trays.clear();
    }
    assembly.meshKey = meshKey;
    assembly.mesh = resizeMesh(readMesh(offset), template, size);
    const tray = meshGroup(trayGeometry(size, assembly.mesh), matteWhite, 28);
    for (let layer = 0; layer < 3; layer++) {
      assembly.trays.add(tray.clone());
    }
    assembly.pins.clear();
    const edge = (size.across - postWidth) / 2;
    for (let seam = 0; seam < 2; seam++) {
      for (const x of [-edge, edge]) {
        for (const z of [-postDepth / 2, -size.depth + postDepth / 2]) {
          const connector = pin.clone();
          connector.position.set(x, 0, z);
          assembly.pins.add(connector);
        }
      }
    }
    const phoneEnd = template.rearOpening ? size.insertion
      : Math.min(size.insertion, (size.depth + phone.width) / 2);
    for (const accessories of [assembly.phones, assembly.cables]) {
      accessories.position.z = template.insertion - phoneEnd;
    }
  }

  function downloadMesh({ vertices, triangles }, filename) {
    const file = new ArrayBuffer(84 + 50 * triangles.length / 3);
    const data = new DataView(file);
    data.setUint32(80, triangles.length / 3, true);
    const [a, b, c, edge, normal] = Array.from({ length:5 }, () => new THREE.Vector3());
    for (let i = 0; i < triangles.length; i += 3) {
      a.fromArray(vertices, triangles[i] * 3);
      b.fromArray(vertices, triangles[i + 1] * 3);
      c.fromArray(vertices, triangles[i + 2] * 3);
      normal.subVectors(b, a).cross(edge.subVectors(c, a)).normalize();
      let offset = 84 + 50 * i / 3;
      for (const vector of [normal, a, b, c]) {
        for (const component of [vector.x, vector.y, vector.z]) {
          data.setFloat32(offset, component, true);
          offset += 4;
        }
      }
    }
    const url = URL.createObjectURL(new Blob([file], { type:'model/stl' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  let active;
  let direction;
  const sizes = new Map();
  let view = 'iso';
  const fmt = number => Number(number.toFixed(3));
  const views = {
    iso: () => direction === 'long' ? [0.54, 0.65, 1] : [1, 0.82, 0.77],
    top: () => [0, 1, 0.002],
    opening: () => [0, 0.085, 1],
  };

  function render() { renderer.render(scene, camera); }

  function resize(fit = false) {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height || !active) return;
    renderer.setSize(width, height, false);
    const aspect = width / height;
    if (fit) {
      const bounds = new THREE.Box3().setFromObject(active.trays);
      if (active.phones.visible) bounds.expandByObject(active.phones);
      if (active.cables.visible) bounds.expandByObject(active.cables);
      bounds.getCenter(controls.target);
      camera.position.copy(controls.target).add(new THREE.Vector3(...views[view]()).normalize().multiplyScalar(450));
      camera.zoom = 1;
      controls.update();
      active.bounds = bounds;
    }
    camera.updateMatrixWorld();
    const extent = new THREE.Vector3();
    const { min, max } = active.bounds;
    const center = controls.target.clone().applyMatrix4(camera.matrixWorldInverse);
    for (const x of [min.x,max.x]) for (const y of [min.y,max.y]) for (const z of [min.z,max.z]) {
      const corner = new THREE.Vector3(x,y,z).applyMatrix4(camera.matrixWorldInverse).sub(center);
      extent.x = Math.max(extent.x,Math.abs(corner.x));
      extent.y = Math.max(extent.y,Math.abs(corner.y));
    }
    const heightLimit = Math.max(extent.y, extent.x / aspect, 42) * 1.14;
    camera.left = -heightLimit * aspect;
    camera.right = heightLimit * aspect;
    camera.top = heightLimit;
    camera.bottom = -heightLimit;
    camera.updateProjectionMatrix();
    render();
  }

  function fillSizeFields(variant, values) {
    const original = direction === 'long' ? [variant.across, variant.depth] : [variant.depth, variant.across];
    sizeFields.forEach((field, position) => {
      if (position < 2) {
        field.min = Math.ceil(original[position] * .65);
        field.max = 250;
      }
      field.value = values[position];
      field.removeAttribute('aria-describedby');
      field.removeAttribute('aria-invalid');
    });
    sizeError.hidden = true;
  }

  function update(fit = true, syncSize = false) {
    direction = root.querySelector('[name="stack-direction"]:checked').value;
    const mode = root.querySelector('[name="stack-short-mode"]:checked').value;
    const name = direction === 'long' ? 'long' : mode;
    const pattern = root.querySelector('[name="stack-pattern"]:checked').value;
    sideOptions.hidden = direction === 'long';
    const changedVariant = active !== assemblies[name];
    active = assemblies[name];
    for (const item of Object.values(assemblies)) item.assembly.visible = item === active;
    const variant = variants[name];
    const original = direction === 'long'
      ? [variant.across, variant.depth, variant.height]
      : [variant.depth, variant.across, variant.height];
    const external = sizes.get(name) ?? original;
    if (changedVariant || syncSize) fillSizeFields(variant, external);
    const size = {
      across:external[direction === 'long' ? 0 : 1],
      depth:external[direction === 'long' ? 1 : 0],
      pitch:external[2],
    };
    size.insertion = size.depth - (variant.depth - variant.insertion);
    active.external = external;
    const clearance = fmt(size.pitch - bearing);
    const phoneAcross = direction === 'long' ? phone.length : phone.width;
    const phoneTravel = direction === 'long' ? phone.width : phone.length;
    const usableAcross = size.across - 2 * postWidth;
    const overhang = name === 'overhang' ? Math.max(0, phoneTravel - size.insertion) : 0;
    const fits = phoneAcross <= usableAcross && phone.thickness <= clearance &&
      (name === 'overhang' ? overhang < phoneTravel / 2 : phoneTravel <= size.insertion);
    active.phones.visible = showPhones.checked && fits;
    showCables.disabled = !active.phones.visible;
    active.cables.visible = active.phones.visible && showCables.checked;
    setTray(active, variant, size, variant.patterns[pattern][openArea.value]);
    fitLights(size);
    stackDemo.update(active, size, variant, name, phoneTravel, fits);
    const spacing = size.pitch + (explode.checked ? 13 : 0);
    active.trays.children.forEach((tray, layer) => { tray.position.y = layer * spacing; });
    active.pins.children.forEach((pin, index) => { pin.position.y = size.pitch + Math.floor(index / 4) * spacing; });
    for (const accessories of [active.phones, active.cables]) {
      accessories.children[1].position.y += spacing - (active.accessoryPitch ?? pitch);
    }
    active.accessoryPitch = spacing;
    openValue.value = active.mesh.percent + '%';
    openArea.setAttribute('aria-valuetext', openValue.value);
    const inside = direction === 'long' ? [usableAcross, size.insertion] : [size.insertion, usableAcross];
    const innerLabel = name === 'overhang' ? '承托范围' : '内部净尺寸';
    summary.textContent = '单层外尺寸 ' + external.map(fmt).join(' × ') + ' mm · ' + innerLabel + ' ' +
      [...inside, clearance].map(fmt).join(' × ') + ' mm';
    fitMessage.hidden = !showPhones.checked || (fits && name !== 'overhang');
    fitMessage.textContent = fits
      ? '示例手机外悬 ' + fmt(overhang) + ' mm'
      : '当前尺寸放不下示例手机（' + [phone.length, phone.width, phone.thickness].join(' × ') + ' mm）。';
    canvas.setAttribute('aria-label', variant.label +
      '，沿' + (direction === 'long' ? '长' : '短') + '边取机。' +
      (explode.checked ? '三层已展开，可见八个卡销。' : '三层已扣合，顶层镂空可见。'));
    root.dataset.variant = name;
    root.dataset.pattern = pattern;
    resize(fit);
  }

  controls.addEventListener('change', render);
  root.querySelectorAll('input[type=radio], input[type=checkbox]').forEach(input => {
    const geometryOnly = input.name === 'stack-pattern';
    input.addEventListener('change', () => update(!geometryOnly));
  });
  openArea.addEventListener('input', () => update(false));
  function applySize() {
    if (!sizeForm.reportValidity()) return;
    sizes.set(root.dataset.variant, sizeFields.map(field => field.valueAsNumber));
    update(true, true);
  }
  root.querySelector('[data-size-apply]').addEventListener('click', applySize);
  sizeForm.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing || !sizeFields.includes(event.target)) return;
    event.preventDefault();
    applySize();
  });
  sizeForm.addEventListener('invalid', event => {
    const field = event.target;
    const firstInvalid = sizeFields.find(input => !input.validity.valid);
    if (field !== firstInvalid) return;
    sizeError.textContent = '请输入 ' + field.min + '–' + field.max + ' mm 的' +
      { length:'长度', width:'宽度', height:'高度' }[field.name] + '，最多三位小数。';
    sizeError.hidden = false;
    field.setAttribute('aria-invalid', 'true');
    field.setAttribute('aria-describedby', sizeError.id);
  }, true);
  sizeForm.addEventListener('input', () => {
    sizeError.hidden = true;
    for (const field of sizeFields) {
      field.removeAttribute('aria-describedby');
      field.removeAttribute('aria-invalid');
    }
  });
  root.querySelector('[data-size-reset]').addEventListener('click', () => {
    sizes.delete(root.dataset.variant);
    update(true, true);
  });
  root.querySelector('[data-export]').hidden = !root.hasAttribute('data-standalone');
  save.addEventListener('click', () => {
    const name = ['phone-stack', root.dataset.variant, root.dataset.pattern, openArea.value, ...active.external];
    downloadMesh(active.mesh, name.join('-') + '.stl');
  });
  root.querySelector('[data-save-pin]').addEventListener('click', () => downloadMesh(pinMesh,
    `phone-stack-pin-gap${gap.value}-bite${bite.value}.stl`));
  for (const button of viewButtons) {
    button.addEventListener('click', () => {
      view = button.dataset.view;
      for (const option of viewButtons) {
        const selected = option === button;
        option.classList.toggle('btn-primary', selected);
        option.setAttribute('aria-pressed', String(selected));
      }
      resize(true);
    });
  }
  new ResizeObserver(() => resize()).observe(stage);
  update();
  status.hidden = true;
  root.dataset.ready = 'true';
} catch (error) {
  status.textContent = '三维预览加载失败。请确认浏览器已启用 WebGL 2。';
  console.error(error);
}
