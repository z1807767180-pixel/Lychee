(function (root) {
  'use strict';

  const kits = new WeakMap();

  function buildKit(T) {
    function pigment(color, roughness, metalness = 0) {
      return new T.MeshStandardMaterial({ color, roughness, metalness });
    }

    const lacquer = pigment(0xcc302d, .52);
    const redEdge = pigment(0xf45439, .48);
    const shadowRed = pigment(0x852521, .68);
    const fruitRed = pigment(0xe23836, .76);
    const gold = pigment(0xf7b94e, .43, .22);
    const gilt = pigment(0xffd577, .50, .10);
    const wood = pigment(0xe3a751, .74);
    const darkWood = pigment(0x9a562d, .86);
    const wicker = pigment(0xecac56, .81);
    const strap = pigment(0x723d2a, .85);
    const rubber = pigment(0x48332f, .88);
    const jade = pigment(0x1c887e, .63);
    const mint = pigment(0x7ec8a2, .68);
    const leafGreen = pigment(0x68a31d, .64);
    const leafShade = pigment(0x3a7d2a, .68);
    leafGreen.side = leafShade.side = T.DoubleSide;

    const finish = {
      painted: new T.MeshStandardMaterial({ vertexColors: true, roughness: .68 }),
      metal: new T.MeshStandardMaterial({ vertexColors: true, roughness: .45, metalness: .16 }),
      leaf: new T.MeshStandardMaterial({ vertexColors: true, roughness: .65, side: T.DoubleSide }),
    };

    const box = new T.BoxGeometry(1, 1, 1);
    const drum = new T.CylinderGeometry(.5, .5, 1, 14);
    const sphere = new T.SphereGeometry(.5, 10, 7);
    const kernelBump = new T.IcosahedronGeometry(.5, 0);
    const ring = new T.TorusGeometry(.5, .09, 6, 18);
    const quarter = Math.PI / 2;

    function group(parent, name, x = 0, y = 0, z = 0) {
      const node = new T.Group();
      node.name = name;
      node.position.set(x, y, z);
      if (parent) parent.add(node);
      return node;
    }

    function solid(parent, geometry, material, position, scale = [1, 1, 1]) {
      const item = new T.Mesh(geometry, material);
      item.position.fromArray(position);
      item.scale.fromArray(scale);
      parent.add(item);
      return item;
    }

    function boxAt(parent, material, x, y, z, width, height, depth) {
      return solid(parent, box, material, [x, y, z], [width, height, depth]);
    }

    function shapeAlong(parent, first, last, width, material) {
      const start = new T.Vector3(...first);
      const end = new T.Vector3(...last);
      const direction = end.clone().sub(start);
      const item = solid(parent, drum, material, start.lerp(end, .5).toArray(), [width, direction.length(), width]);
      item.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize());
      return item;
    }

    function tube(parent, points, radius, material, segments = points.length * 2) {
      const curve = new T.CatmullRomCurve3(points.map(point => new T.Vector3(...point)));
      return solid(parent, new T.TubeGeometry(curve, segments, radius, 5, false), material, [0, 0, 0]);
    }

    function leaf(parent, material, length, width, yaw, x = 0, y = 0, z = 0) {
      const base = solid(parent, new T.BufferGeometry(), material, [x, y, z], [width, width, length]);
      const vertices = [0, 0, 0, -.40, .07, .38, -.26, .08, .75, 0, -.07, 1,
        .38, .03, .73, .48, .02, .33, .05, .19, .54];
      base.geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
      base.geometry.setIndex([0, 1, 6, 1, 2, 6, 2, 3, 6, 3, 4, 6, 4, 5, 6, 5, 0, 6]);
      base.geometry.computeVertexNormals();
      base.rotation.y = yaw;
      return base;
    }

    function fruit(parent, x, y, z, diameter, detailed = false) {
      solid(parent, sphere, fruitRed, [x, y, z], [diameter, diameter * .92, diameter]);
      if (!detailed) return;
      // Raised staggered scales are broad enough to survive the game camera.
      for (const [height, count] of [[-.30, 7], [-.10, 10], [.11, 10], [.30, 7]]) {
        const radius = diameter * Math.sqrt(.22 - height * height);
        for (let index = 0; index < count; index++) {
          const angle = (index + height) * Math.PI * 2 / count;
          const size = diameter * .23;
          solid(parent, kernelBump, index % 3 ? fruitRed : redEdge,
            [x + Math.sin(angle) * radius, y + diameter * height, z + Math.cos(angle) * radius], [size, size, size]);
        }
      }
    }

    function roundedPlate(parent, material, x, y, z, width, length, thickness, cap = 0) {
      const shape = new T.Shape();
      const w = width / 2;
      const l = length / 2;
      const radius = Math.min(w, l) * .43;
      const front = cap >= 0 ? radius : 0;
      const back = cap <= 0 ? radius : 0;
      shape.moveTo(-w + front, -l);
      shape.lineTo(w - front, -l);
      if (front) shape.quadraticCurveTo(w, -l, w, -l + front);
      shape.lineTo(w, l - back);
      if (back) shape.quadraticCurveTo(w, l, w - back, l);
      shape.lineTo(-w + back, l);
      if (back) shape.quadraticCurveTo(-w, l, -w, l - back);
      shape.lineTo(-w, -l + front);
      if (front) shape.quadraticCurveTo(-w, -l, -w + front, -l);
      const geometry = new T.ExtrudeGeometry(shape, {
        depth: thickness, bevelEnabled: true, bevelSegments: 2, bevelSize: .010, bevelThickness: .009, curveSegments: 5,
      });
      return solid(parent, geometry, material, [x, y, z]).rotateX(-quarter);
    }

    // Combine static meshes within each movable part. Clones share these buffers and their materials.
    function bake(model) {
      const parts = new Map();
      for (const child of model.children) {
        if (child.isGroup) {
          bake(child);
        } else {
          child.updateMatrix();
          const geometry = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
          geometry.applyMatrix4(child.matrix);
          const color = child.material.color;
          const material = child.material.side === T.DoubleSide ? finish.leaf
            : child.material.metalness > 0 ? finish.metal : finish.painted;
          const layers = parts.get(material) ?? [];
          layers.push({ geometry, color });
          parts.set(material, layers);
        }
      }
      model.remove(...model.children.filter(child => child.isMesh));
      for (const [material, layers] of parts) {
        const count = layers.reduce((total, { geometry }) => total + geometry.attributes.position.array.length, 0);
        const positions = new Float32Array(count);
        const normals = new Float32Array(count);
        const colors = new Float32Array(count);
        let offset = 0;
        for (const { geometry, color } of layers) {
          positions.set(geometry.attributes.position.array, offset);
          normals.set(geometry.attributes.normal.array, offset);
          const end = offset + geometry.attributes.position.array.length;
          for (; offset < end; offset += 3) color.toArray(colors, offset);
          geometry.dispose();
        }
        const geometry = new T.BufferGeometry();
        geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
        geometry.setAttribute('normal', new T.BufferAttribute(normals, 3));
        geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
        geometry.computeBoundingSphere();
        model.add(new T.Mesh(geometry, material));
      }
      return model;
    }

    function board() {
      const model = group(null, 'FruitwoodBoard');
      for (const [name, direction] of [['Front', 1], ['Rear', -1]]) {
        const half = group(model, direction > 0 ? 'frontDeck' : 'rearDeck', 0, 0, direction * .33);
        roundedPlate(half, shadowRed, 0, .200, 0, .53, .66, .047, direction);
        roundedPlate(half, lacquer, 0, .238, 0, .54, .66, .057, direction);
        roundedPlate(half, wood, 0, .296, -.012 * direction, .437, .626, .010, direction);
        for (const x of [-.154, -.052, .052, .154]) {
          boxAt(half, darkWood, x, .310, 0, .009, .003, .50);
        }
        for (const x of [-.23, .23]) {
          boxAt(half, gilt, x, .265, direction * .018, .043, .025, .336);
          solid(half, sphere, gold, [x, .285, direction * .24], [.06, .04, .06]);
        }
        const axle = group(half, `${name.toLowerCase()}Axle`, 0, .105, direction * .052);
        shapeAlong(axle, [-.26, 0, 0], [.26, 0, 0], .064, gold);
        for (const [side, x] of [['Left', -.246], ['Right', .246]]) {
          const wheel = group(axle, `wheel${name}${side}`, x, 0, 0);
          solid(wheel, drum, rubber, [0, 0, 0], [.21, .104, .21]).rotateZ(quarter);
          solid(wheel, drum, redEdge, [Math.sign(x) * .026, 0, 0], [.186, .078, .186]).rotateZ(quarter);
          solid(wheel, drum, gilt, [Math.sign(x) * .068, 0, 0], [.119, .017, .119]).rotateZ(quarter);
          boxAt(wheel, shadowRed, Math.sign(x) * .078, 0, 0, .01, .039, .039).rotateX(.78);
        }
      }

      const cargo = group(model.getObjectByName('rearDeck'), 'cargo', 0, .305, -.13);
      for (const z of [-.137, .104]) boxAt(cargo, shadowRed, 0, .054, z, .40, .103, .048);
      for (const x of [-.178, .178]) boxAt(cargo, lacquer, x, .055, -.016, .053, .105, .242);
      for (const x of [-.18, .18]) for (const z of [-.135, .12]) {
        boxAt(cargo, redEdge, x, .053, z, .065, .11, .061);
        boxAt(cargo, gilt, x, .121, z, .066, .028, .067);
      }
      fruit(cargo, -.11, .103, 0, .147);
      fruit(cargo, .023, .126, -.042, .161);
      fruit(cargo, .12, .106, .025, .145);
      leaf(cargo, leafGreen, .18, .093, -1.35, .022, .192, -.030).rotation.x = -.25;
      return model;
    }

    function spring() {
      const model = group(null, 'FruitStoneSpring');
      solid(model, sphere, shadowRed, [0, .053, 0], [.353, .106, .35]);
      fruit(model, 0, .148, 0, .316, true);
      solid(model, drum, gold, [0, .252, 0], [.278, .060, .278]);
      solid(model, drum, gilt, [0, .280, 0], [.247, .031, .247]);

      const coil = group(model, 'coil', 0, .265, 0);
      const turns = 4.7;
      const points = Array.from({ length: 38 }, (_, index) => {
        const fraction = index / 37;
        const angle = fraction * turns * Math.PI * 2;
        return [.137 * Math.sin(angle), .411 * fraction, .137 * Math.cos(angle)];
      });
      tube(coil, points, .033, gold, 84);
      solid(coil, drum, darkWood, [0, .193, 0], [.079, .387, .079]);

      const top = group(model, 'springTop', 0, .68, 0);
      solid(top, drum, gilt, [0, .006, 0], [.30, .063, .30]);
      shapeAlong(top, [0, .022, 0], [0, .434, 0], .131, lacquer);
      solid(top, drum, shadowRed, [0, .27, 0], [.149, .035, .149]);
      solid(top, sphere, gold, [0, .457, 0], [.166, .102, .164]);
      solid(top, drum, gilt, [0, .444, 0], [.179, .039, .176]);
      for (const side of [-1, 1]) {
        shapeAlong(top, [0, .110, 0], [side * .259, .137, 0], .086, gold);
        roundedPlate(top, gold, side * .264, .120, 0, .214, .247, .050);
        roundedPlate(top, jade, side * .264, .168, 0, .176, .207, .018);
        for (const z of [-.059, 0, .059]) boxAt(top, mint, side * .264, .193, z, .138, .006, .014);
      }
      shapeAlong(top, [0, .338, -.008], [.126, .410, -.009], .04, shadowRed);
      leaf(top, leafGreen, .225, .129, quarter, .102, .396, -.009).rotation.z = -.43;
      return model;
    }

    function flight() {
      const model = group(null, 'TwinLeafFlightBasket');
      const basket = group(model, 'basket');
      const basketBody = new T.CylinderGeometry(.316, .222, .363, 16, 1);
      solid(basket, basketBody, darkWood, [0, .274, 0], [1, 1, .73]);
      for (const x of [-.136, .136]) {
        roundedPlate(basket, darkWood, x, .010, 0, .127, .347, .088);
      }
      for (let index = 0; index < 12; index++) {
        const angle = index * Math.PI / 6;
        const foot = [.231 * Math.sin(angle), .096, .167 * Math.cos(angle)];
        const crown = [.319 * Math.sin(angle + .33), .448, .230 * Math.cos(angle + .33)];
        shapeAlong(basket, foot, crown, .031, index % 2 ? wood : wicker);
        const crossing = [.319 * Math.sin(angle - .26), .445, .23 * Math.cos(angle - .26)];
        shapeAlong(basket, foot, crossing, .022, wood);
      }
      for (const [y, radius] of [[.11, .23], [.18, .258], [.25, .276], [.32, .295], [.39, .317], [.451, .326]]) {
        solid(basket, ring, y > .42 ? wicker : wood, [0, y, 0], [radius * 2, radius * 1.48, y > .42 ? .31 : .155]).rotateX(-quarter);
      }
      for (const [x, y, z, size] of [[-.156, .442, -.032, .20], [.009, .463, -.11, .205], [.163, .445, -.046, .18], [.075, .448, .099, .18]]) {
        fruit(basket, x, y, z, size);
      }
      leaf(basket, leafGreen, .19, .12, .45, -.028, .542, -.086).rotation.x = -.5;
      leaf(basket, leafShade, .18, .12, -1.43, -.035, .528, -.102).rotation.x = -.38;
      boxAt(basket, lacquer, 0, .284, -.219, .234, .183, .068).rotateX(-.13);
      boxAt(basket, gilt, 0, .317, -.260, .188, .025, .012);
      solid(basket, ring, mint, [0, .226, -.263], [.087, .092, .087]);
      solid(basket, sphere, redEdge, [0, .164, -.266], [.077, .077, .057]);
      for (const side of [-1, 1]) {
        tube(basket, [[side * .135, .448, .173], [side * .205, .37, .268], [side * .191, .181, .285], [side * .116, .100, .171]], .031, strap, 14);
        boxAt(basket, gold, side * .194, .205, .310, .086, .063, .021).rotateZ(side * .16);
        const arm = group(model, side < 0 ? 'leftArm' : 'rightArm', side * .268, .296, 0);
        const joint = [side * .116, .196, 0];
        const head = [side * .229, .422, 0];
        shapeAlong(arm, [0, 0, 0], joint, .112, lacquer);
        shapeAlong(arm, joint, head, .080, gilt);
        solid(arm, sphere, gold, joint, [.104, .105, .117]);
        solid(arm, drum, lacquer, [head[0], head[1] - .026, 0], [.148, .071, .148]);
        solid(arm, drum, gold, head, [.177, .086, .177]);
        const rotor = group(arm, side < 0 ? 'leftRotor' : 'rightRotor', head[0], head[1] + .078, 0);
        solid(rotor, drum, gold, [0, 0, 0], [.113, .052, .113]);
        solid(rotor, sphere, gilt, [0, .038, 0], [.12, .081, .12]);
        for (let index = 0; index < 3; index++) {
          const yaw = index * Math.PI * 2 / 3 + side * .29;
          leaf(rotor, index % 2 ? leafShade : leafGreen, .285, .139, yaw);
          shapeAlong(rotor, [0, .011, 0], [.168 * Math.sin(yaw), .025, .168 * Math.cos(yaw)], .014, mint);
        }
      }
      return model;
    }

    return {
      board: bake(board()),
      spring: bake(spring()),
      flight: bake(flight()),
    };
  }

  root.LycheeRunnerPowerupArt = Object.freeze({
    make(T, type) {
      if (!['board', 'spring', 'flight'].includes(type)) return null;
      if (!kits.has(T)) kits.set(T, buildKit(T));
      return kits.get(T)[type].clone(true);
    },
  });
})(typeof window === 'object' ? window : globalThis);
