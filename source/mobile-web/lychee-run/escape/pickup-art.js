(() => {
  'use strict';

  // Built once per kind, then batched by the renderer for repeated pickups.
  function make(T, type, edition = 12) {
    const model = new T.Group();
    const material = (color, roughness = .68) => new T.MeshStandardMaterial({ color, roughness });
    const sample = type === 'coin' && edition >= 13;
    const red = material(sample ? '#dc2939' : '#f23d56',sample ? .47 : .68);
    const pink = material('#ff6277');
    const green = material(sample ? '#478127' : '#61aa25',sample ? .53 : .68);
    const lime = material('#c5e867');
    const husk = material('#e87831', .52);
    const pearl = material('#fff0b1', .42);
    const rind = new T.IcosahedronGeometry(.201, 2);
    const scale = new T.IcosahedronGeometry(.043, 0);
    const sprig = new T.SphereGeometry(1, 10, 6);

    function mesh(parent, geometry, surface, position, size = [1, 1, 1], tilt = 0) {
      const piece = new T.Mesh(geometry, surface);
      piece.position.set(...position);
      piece.scale.set(...size);
      piece.rotation.z = tilt;
      parent.add(piece);
      return piece;
    }

    function fruit(parent, x, y, size = 1, skin = red, highlight = pink) {
      const piece = new T.Group();
      piece.position.set(x, y, 0);
      piece.scale.setScalar(size);
      parent.add(piece);
      const body = mesh(piece, rind, skin, [0, 0, 0], [.96, 1.03, .96]);
      if (sample) body.scale.multiplyScalar(1.045);
      const flecks = sample ? ['#d32c34','#ed4a4c','#c32538','#ff7970'].map(color=>material(color,.52)) : null;
      const goldenAngle = Math.PI * (3 - Math.sqrt(5));
      for (let i = 0; i < 46; i++) {
        const height = 1 - 2 * (i + .5) / 46;
        const radius = Math.sqrt(1 - height * height);
        const angle = i * goldenAngle;
        const normal = new T.Vector3(radius * Math.cos(angle), height, radius * Math.sin(angle));
        const position = normal.clone().multiplyScalar(.188);
        const color = flecks ? flecks[(i*7+Math.floor(i/5))%4] : i % 4 === 0 ? highlight : skin;
        const bump = mesh(piece, scale, color, position.toArray(), [1, .72, 1]);
        if (sample) bump.scale.multiplyScalar(.80);
        bump.quaternion.setFromUnitVectors(T.Object3D.DEFAULT_UP, normal);
      }
      mesh(piece, new T.CylinderGeometry(.012, .019, .083, 7), material(sample?'#754622':'#825479'), [.008, .206, 0], [1, 1, 1], -.24);
      mesh(piece, sprig, green, sample?[-.076,.236,.004]:[-.078, .226, .003],
        sample?[.123,.027,.063]:[.108, .025, .054], sample?.58:.34);
      return piece;
    }

    if (type === 'coin') {
      fruit(model, 0, 0);
    } else if (type === 'magnet') {
      fruit(model, -.083, -.015, .87, green, lime);
      fruit(model, .13, .026, .73, lime, green);
      const ring = mesh(model, new T.TorusGeometry(.322, .018, 7, 25), pearl, [0, .01, 0]);
      ring.rotation.set(.42, -.28, .2);
    } else if (type === 'shield') {
      const shell = mesh(model, new T.SphereGeometry(.272, 22, 12, 0, Math.PI * 2, 0, Math.PI * .64),
        husk, [0, .09, 0], [1, 1.08, .38]);
      shell.rotation.x = Math.PI * .46;
      shell.rotation.z = -.15;
      mesh(model, sprig, pearl, [0, .016, .031], [.195, .226, .096]);
      mesh(model, sprig, green, [.07, .265, 0], [.134, .024, .064], .52);
    }
    return model;
  }

  window.LycheePickupArt = { make };
})();
