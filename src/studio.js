// The same neutral material and light balance keep the parts recognisable
// against both page themes. Sizes and shadow distances are in millimetres.
function lightStudio(THREE, renderer, scene, { detail = false } = {}) {
  renderer.toneMapping = THREE.NeutralToneMapping;
  const key = new THREE.DirectionalLight(0xfffefd, 2.75);
  const rim = new THREE.DirectionalLight(0xf1f4ff, .7);
  rim.position.set(2, 2, -3);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xc6c8ce, 1.35), key, rim);
  if (detail) {
    key.position.set(-4, 7, 9);
    return;
  }

  // Only the tray scenes need shadows between parts. Keep the shadow map
  // centred on the stack when the user changes the tray dimensions.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = .16;
  key.shadow.bias = -.00015;
  key.shadow.radius = 3;
  key.shadow.intensity = .88;
  scene.add(key.target);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900),
    new THREE.ShadowMaterial({ opacity:.075, depthWrite:false }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -.1;
  ground.receiveShadow = true;
  scene.add(ground);

  // A soft contact shadow ties the four feet to the surface, including
  // when the top layers are lifted. It stays outside the printable mesh.
  const mask = document.createElement('canvas');
  mask.width = mask.height = 256;
  const ctx = mask.getContext('2d');
  ctx.shadowColor = 'black';
  ctx.shadowBlur = 26;
  // Draw the source off-canvas so only the blurred shadow remains.
  ctx.shadowOffsetX = mask.width;
  ctx.fillRect(46 - mask.width, 46, 164, 164);
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map:new THREE.CanvasTexture(mask), transparent:true,
      opacity:.23, depthWrite:false, toneMapped:false }));
  contact.rotation.x = -Math.PI / 2;
  scene.add(contact);

  return function fitLights({ across, depth, pitch }) {
    contact.scale.set(across * 1.55, depth * 1.55, 1);
    contact.position.set(0, -.05, -depth / 2);
    const radius = Math.hypot(across, depth, 3 * pitch + 40) / 2 + 8;
    key.target.position.set(0, 1.5 * pitch, -depth / 2);
    key.position.set(-125, 480, 305).add(key.target.position);
    Object.assign(key.shadow.camera, { left:-radius, right:radius, bottom:-radius, top:radius, far:850 });
    key.shadow.camera.updateProjectionMatrix();
  };
}
