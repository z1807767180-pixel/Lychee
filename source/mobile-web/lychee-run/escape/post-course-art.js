/* 外侧布景使用站场现有模型，按实际路段种子复用布置。 */
(() => {
  'use strict';

  const handoffStart = 101;
  const lookAhead = 116;
  const keepBehind = 12;
  const wallPropsBehind = 26;
  const parkingBays = [{ start: 32, length: 10.8 }, { start: 62, length: 11.8 }];

  const baseColors = {
    stone: '#e4cb9f',
    paving: '#efe0ba',
    teal: '#449c9f',
    tealLight: '#75c8be',
    roof: '#337eae',
    trim: '#68bcd6',
    timber: '#ce844b',
    post: '#efad68',
    dark: '#96603d',
    wall: '#ffdfa1',
    orange: '#eea253',
    trunk: '#a97149',
    leaf: '#8bc267',
    leafLight: '#a9d976',
    leafShade: '#64a95e',
    fruit: '#ed6255',
  };
  const stationYards = {
    arrival: [[-1, 13, 20], [1, 30, 16], [-1, 60, 16], [1, 87, 14]],
    loading: [[-1, 1.5, 17], [1, 24, 18], [-1, 47, 16]],
    sorting: [[-1, 4, 12], [1, 22, 20], [-1, 48, 16], [1, 67, 8]],
    dispatch: [[-1, 5, 13], [1, 28, 18], [-1, 53, 17]],
    siding: [[-1, 4, 18], [1, 28, 12], [-1, 50, 16]],
    orchard: [[-1, 7, 14], [1, 35, 13], [-1, 57, 13]],
    clearing: [[1, 4, 10], [-1, 24, 12], [1, 42, 11], [-1, 62, 10]],
  };
  const stationGroves = {
    arrival: [[-1, 31, 5.40], [1, 51, 5.95], [-1, 75, 5.35], [1, 97, 5.85]],
    loading: [[-1, 4.8, 5.40], [-1, 22.7, 5.95], [1, 49.3, 5.35], [-1, 64.6, 5.85]],
    sorting: [[1, 7.8, 5.40], [-1, 21.1, 5.95], [-1, 43.3, 5.35], [1, 61.6, 5.55]],
    dispatch: [[-1, 6.8, 5.40], [1, 24.1, 5.55], [1, 46.8, 5.35], [-1, 68.6, 5.65]],
    siding: [[1, 3.8, 5.40], [-1, 27.1, 5.95], [1, 44.3, 5.35], [-1, 70.6, 5.65]],
    orchard: [[-1, 12.2, 5.75], [1, 28.3, 5.60], [-1, 47.2, 5.30], [1, 64.5, 5.95]],
    clearing: [[1, 11.5, 6.10], [-1, 20.6, 5.90], [1, 39.2, 5.80], [-1, 66.5, 5.65]],
  };
  const operatingFrames = { arrival: [43], loading: [33], sorting: [8.5], dispatch: [50.6], siding: [14] };
  const workshopFronts = {
    arrival: [[-1, 24, 43, 4.64], [1, 66, 82, 4.14]],
    loading: [[1, 4.5, 24.0, 4.72], [-1, 35.0, 53.2, 4.38]],
    sorting: [[-1, 11.0, 31.7, 4.47], [1, 36.8, 53.2, 4.21]],
    dispatch: [[1, 24.4, 42.8, 4.69], [-1, 49.0, 63.6, 3.78]],
    siding: [[1, 15.8, 37.3, 3.74], [-1, 46.2, 63.2, 4.03]],
  };
  const closeStation = {
    arrival: { eaves: [[1, 3, 28], [-1, 37, 53], [1, 65, 82]], yards: [[-1, 21], [1, 46], [-1, 73], [1, 91]], gate: 53 },
    loading: { eaves: [[1, 3, 24], [-1, 33, 57]], yards: [[-1, 12], [1, 40], [-1, 65]], gate: 33 },
    sorting: { eaves: [[-1, 4, 23], [1, 28, 47], [-1, 50, 67]], yards: [[1, 11], [-1, 33], [1, 56]], gate: 48 },
    dispatch: { eaves: [[1, 6, 31], [-1, 57, 70]], yards: [[-1, 19], [1, 42], [-1, 66]], gate: 41 },
    siding: { eaves: [[1, 13, 32], [-1, 34, 54]], yards: [[-1, 17], [1, 43], [-1, 63]], gate: 52 },
    orchard: { eaves: [[1, 37, 47]], yards: [[-1, 14], [1, 33], [-1, 54], [1, 65]] },
    clearing: { eaves: [], yards: [[1, 12], [-1, 29], [1, 49], [-1, 65]] },
  };
  // The station line periodically opens one shoulder. The opposite side remains framed up to the next section.
  const lineShoulders = {
    loading: [[1, 0, 29], [-1, 18, 50], [1, 43, 76]],
    sorting: [[-1, 0, 24], [1, 15, 46], [-1, 37, 59], [1, 54, 76]],
    dispatch: [[1, 0, 19], [-1, 12, 40], [1, 30, 59], [-1, 52, 76]],
    siding: [[-1, 0, 37], [1, 24, 63], [-1, 57, 76]],
    orchard: [[-1, 0, 24], [1, 13, 39], [-1, 31, 59], [1, 52, 76]],
    clearing: [[1, 0, 25], [-1, 20, 49], [1, 42, 64], [-1, 58, 76]],
  };

  function roundedBoxGeometry(T) {
    const shape = new T.Shape();
    shape.moveTo(-.38, -.45);
    shape.lineTo(.38, -.45);
    shape.quadraticCurveTo(.45, -.45, .45, -.38);
    shape.lineTo(.45, .38);
    shape.quadraticCurveTo(.45, .45, .38, .45);
    shape.lineTo(-.38, .45);
    shape.quadraticCurveTo(-.45, .45, -.45, .38);
    shape.lineTo(-.45, -.38);
    shape.quadraticCurveTo(-.45, -.45, -.38, -.45);
    const geometry = new T.ExtrudeGeometry(shape, {
      depth: .90, curveSegments: 1, bevelThickness: .05, bevelSize: .05, bevelSegments: 1,
    });
    return geometry.translate(0, 0, -.45);
  }

  const recipes = {
    arrival: {
      decks: [[0, 38], [47, 66]],
      outerDecks: [[10, 54], [60, 75], [89, 103]],
      canopies: [[1, 37]],
      sheds: [[3, 8, 5.20], [14, 9, 5.45], [26, 7, 4.85], [52, 9, 4.65]],
      service: [[26, 11, 4.58], [44, 10, 4.47], [65.5, 8, 4.10]],
      stacks: [[5.8, 4], [6.6, 13], [5.6, 20], [6.2, 30], [5.93, 54], [-4.91, 16], [-5.81, 37], [-4.92, 54]],
      wagons: [[-5.37, 18, 5.9], [6.7, 57, 4.6]],
      trees: [[-9.0, 9, 5.82], [-11.6, 50, 5.65], [11.5, 78, 5.30]],
      landmarks: [[1, 68], [-1, 90]],
    },
    loading: {
      decks: [[1.5, 42]],
      canopies: [[2, 43]],
      sheds: [[4, 10, 5.55], [16, 11, 5.92], [29, 11, 5.38]],
      stacks: [[5.7, 3.8], [6.25, 12.9], [5.6, 19.2], [6.9, 25.3], [5.9, 36.6], [-6.1, 20.8]],
      wagons: [[-6.45, 12, 6.0], [6.8, 40.7, 4.65]],
      trees: [[-8.54, 6.9, 5.7], [-10.8, 62, 5.88]],
      portal: 55,
      landmarks: [[1, 62]],
    },
    sorting: {
      decks: [[3.5, 25.8], [42.6, 59]],
      canopies: [[4.2, 24.3]],
      sheds: [[7.3, 9, 4.99], [18.2, 7.5, 4.72], [46.4, 8.7, 5.21]],
      service: [[34, 11]],
      stacks: [[5.65, 6], [6.56, 12.75], [5.9, 20.7], [-6.3, 13.3], [6.26, 47.9], [5.8, 56.0]],
      wagons: [[-6.3, 29.5, 4.8]],
      trees: [[-10.3, 3.7, 5.55]],
      landmarks: [[-1, 60]],
    },
    dispatch: {
      decks: [[9.1, 31.2], [40.2, 63]],
      canopies: [[13.0, 27.8]],
      sheds: [[13, 9, 5.0], [21.0, 6.8, 4.65], [52, 8, 5.48]],
      service: [[37.8, 10]],
      stacks: [[5.6, 14.3], [6.3, 24], [6.2, 42.6], [6.5, 52.7], [-6.3, 37.5]],
      wagons: [[-6.4, 17.6, 5.3], [6.8, 43.0, 5.8]],
      trees: [[-11.3, 57, 5.8]],
      landmarks: [[1, 65]],
    },
    siding: {
      decks: [[1.5, 19.5], [46, 65]],
      outerDecks: [[2.8, 15.7], [35, 52]],
      canopies: [[3.8, 18.0], [48.2, 61.7]],
      sheds: [[8, 8.2, 4.82], [53.6, 8.8, 5.3]],
      service: [[41.2, 10.8, 4.38]],
      stacks: [[5.9, 6.9], [5.8, 16.9], [-5.65, 37.45], [6.4, 53.5], [5.84, 63.4]],
      wagons: [[-6.45, 10.8, 6.9], [6.8, 56.7, 6.2]],
      trees: [[-9.2, 22.9, 5.78]],
      landmarks: [[-1, 63.5]],
    },
    orchard: {
      decks: [[7.5, 21.6], [39.0, 49.0]],
      sheds: [[10.4, 7.8, 4.2], [39.7, 6.8, 4.4]],
      stacks: [[5.9, 11.4], [6.55, 16.5], [5.92, 43.6], [-6.57, 28.1]],
      wagons: [[-6.8, 18.7, 4.9]],
      trees: [[-8.25, 8.25, 5.15], [9.65, 52.35, 5.9]],
      landmarks: [[-1, 65]],
    },
    clearing: {
      decks: [[4.8, 12.5], [48, 60.0]],
      outerDecks: [[62, 70.8]],
      sheds: [[54.4, 7.3, 4.44]],
      service: [[66.1, 6.4, 3.85]],
      stacks: [[5.6, 8.7], [6.2, 52.4], [-5.5, 65.9]],
      wagons: [],
      trees: [[8.0, 18.2, 5.91], [-9.25, 25.8, 6.48], [-11.0, 46.5, 5.85]],
      landmarks: [[1, 62.8]],
    },
  };

  function role({ name, theme }) {
    if (name === 'express-weighing') return 'siding';
    if (name === 'orchard-breath') return 'clearing';
    if (theme && Object.hasOwn(recipes, theme)) return theme;
    switch (theme || name) {
      case 'loading-yield': return 'loading';
      case 'sorting-fork':
      case 'crate-slalom': return 'sorting';
      case 'passing-siding': return 'siding';
      case 'orchard-dispatch': return 'dispatch';
      default: return 'orchard';
    }
  }

  function revealWalls(chunk) {
    return (chunk?.objects ?? [])
      .filter(item => item.type === 'parked' && item.trainWall && item.end > item.start)
      .map(item => ({
        lane: item.lane ?? Math.sign(item.x),
        start: item.start,
        end: item.end,
        height: item.height,
      }))
      .filter(item => item.lane === -1 || item.lane === 1)
      .sort((first, second) => first.end - second.end);
  }

  function create({ THREE: T, scene, course, helpers, tileMaterial, presentationVersion: initialPresentation }) {
    const { box, form, contact, queueKit, batchKit, mergeColored, bake, placeStationModel, loadingEaves, loadingPortal } = helpers;
    const painted = initialPresentation >= 17;
    const stationSample = document.body.dataset.courseMode === 'station-sample';
    const colors = painted ? {...baseColors,
      roof:'#237d79', trim:'#8bd2bb', teal:'#247e78', tealLight:'#99d5b0',
      timber:'#b86939', post:'#eba45f', dark:'#774d40', wall:'#ffdfa0',
      stone:'#b69f7a', paving:'#e3c497', fruit:'#ce5144', leafShade:'#568152',
    } : baseColors;
    const start = course.OPENING_LENGTH;
    const span = course.CHUNK_LENGTH;
    const slots = Array.from({ length: 3 }, () => new Map());
    const templates = new Map();
    const active = new Map();
    const sidingPool = [];
    const parkingPool = [];
    let opening, lastSeed, lastFirst, lastLast, lastRules, lastPresentation, lastTuning, lastGoal;
    let bevel, arrivalGate;

    function round(parent, color, x, y, z, width, height, length, rx, ry, rz) {
      const piece = box(parent, color, x, y, z, width, height, length, rx, ry, rz);
      bevel ??= roundedBoxGeometry(T);
      piece.geometry = bevel;
    }

    function makeArrivalGate() {
      const gate = new T.Group();
      const panels = new T.Group();
      gate.name = 'station-sample-arrival-gate';
      const pillarOffset = 4.86;
      const roofHeight = 6.42;
      for (const side of [-1, 1]) {
        const x = side * pillarOffset;
        round(panels,'#aa9570',x,.30,.26,.92,.60,1.22);
        round(panels,'#d2a471',x,3.22,.26,.64,5.62,.82);
        round(panels,'#656e54',x,.77,.26,.68,.27,.87);
        round(panels,'#a8b58a',x,5.69,.26,.82,.38,1.05);
        box(panels,'#bd875b',x-side*.37,5.68,.26,1.08,.24,.41,0,0,side*.67);
        contact(gate,x,.024,.38,1.32,1.68);
      }
      round(panels,'#597e68',0,roofHeight,.38,10.92,.43,2.66);
      round(panels,'#6f8c6c',0,roofHeight+.17,.65,10.84,.35,1.33);
      round(panels,'#b3ba89',0,roofHeight-.12,-.98,10.81,.19,.22);
      round(panels,'#aa7f54',0,roofHeight-.44,-.28,10.40,.40,.76);
      round(panels,'#e2bc75',0,roofHeight-.34,-.88,2.75,.83,.29);
      round(panels,'#4d725e',0,roofHeight-.34,-1.05,2.53,.66,.16);
      // This is the in-world sorting-station emblem, fixed high above the three lanes.
      for (const [x, y, size] of [[-.23,-.06,.20],[.17,-.10,.18],[.02,.12,.16]])
        form(panels,'crown','#db6656',x,roofHeight-.36+y,-1.18,size,size,.08);
      form(panels,'crown','#b1bb72',.25,roofHeight-.11,-1.20,.18,.068,.057,0,0,.55);
      for (const x of [-.97,.97]) box(panels,'#d3ae74',x,roofHeight-.37,-1.15,.30,.053,.05);
      mergeColored(panels,gate,tileMaterial);
      scene.add(gate);
      return gate;
    }

    function arcade(parent, shade, side, from, to, posts, high = 4.65) {
      const center = (from + to) * .5;
      const length = to - from;
      round(parent, colors.roof, side * 6.18, high, center, 3.38, .37, length, 0, 0, side * .114);
      box(parent, colors.dark, side * 4.65, high - .22, center, .23, .23, length);
      round(parent, colors.trim, side * 4.56, high - .11, center, .30, .24, length);
      round(parent, colors.teal, side * 7.67, high + .30, center, .33, .27, length);
      for (const z of posts) {
        round(parent, colors.dark, side * 5.16, .33, z, .54, .38, .55);
        round(parent, colors.post, side * 5.16, (high + .12) * .5, z, .42, high - .23, .44);
        round(parent, colors.teal, side * 5.16, high - .66, z, .49, .25, .52);
        box(parent, colors.timber, side * 5.09, high - .57, z, 1.40, .20, .26, 0, 0, -side * .39);
      }
      contact(shade, side * 5.74, .372, center, 2.58, length + .72);
    }

    function canopyTree(parent, shade, x, z, height, base = .02, offset = 0) {
      const side = Math.sign(x);
      if(painted && shade.userData.orchardTrees) {
        // The shipping orchard asset has actual leaves and fruit clusters at this distance.
        queueKit(shade.userData.orchardTrees,'tree',x,base,z,height*.83,height,height*.82,side*(.31+offset*.27));
        contact(shade,x+.28,base+.016,z+.35,3.06,2.42);
        return;
      }
      form(parent, 'wheel', colors.trunk, x, base + height * .34, z, .32, height * .66, .37, 0, 0, -side * .12);
      form(parent, 'wheel', colors.trunk, x - side * .49, base + height * .57, z,
        .19, height * .41, .20, .21, 0, -side * .44);
      for (const [i, [dx, dy, dz, width]] of [[-.21, .76, -.10, .23], [.11, .88, -.10, .27],
        [.32, .75, .13, .22], [-.04, .71, .24, .22], [-.24, .92, .19, .19]].entries()) {
        const greens = [colors.leaf, colors.leafLight, colors.leafShade];
        form(parent, 'crown', greens[(i + offset) % greens.length], x + dx * height * side,
          base + dy * height, z + dz * height, width * height, height * .19, width * height);
      }
      for (const [dx, dy, dz] of [[-.31, .63, -.24], [-.17, .69, -.29], [-.28, .64, .17],
        [.055, .67, -.27], [.11, .64, .25], [-.18, .79, -.27]]) {
        const size = .033 * height;
        form(parent, 'rock', colors.fruit, x + side * dx * height, base + dy * height,
          z + dz * height, size, size * .96, size);
      }
      contact(shade, x + .28, base + .016, z + .35, 3.06, 2.42);
    }

    function packingPost(parent, shade, side, z, strong) {
      const x = side * (strong ? 7.35 : 6.78);
      const height = strong ? 5.7 : 4.18;
      round(parent, colors.dark, x, .27, z, 1.62, .49, 1.16);
      round(parent, colors.wall, x, height * .49, z, 1.62, height, 1.19);
      round(parent, colors.teal, x, height + .24, z, 1.94, .45, 1.46);
      round(parent, colors.orange, x, height * .68, z - .64, 1.23, .89, .14);
      form(parent, 'rock', colors.fruit, x, height * .68, z - .735, .26, .26, .14);
      form(parent, 'crown', colors.leafShade, x + .14, height * .74, z - .73, .15, .07, .09, 0, 0, .4);
      contact(shade, x, .03, z + .20, 2.28, 1.78);
    }

    function sortingYard(parent, shade, objects, side, z, depot) {
      const x = side * 6.25;
      const cap = depot ? colors.trim : colors.orange;
      round(parent, colors.stone, x, .27, z, 3.24, .53, 6.9);
      round(parent, colors.paving, x, .51, z, 3.22, .12, 6.78);
      round(parent, colors.teal, side * 7.58, 1.05, z, .38, 1.12, 6.6);
      round(parent, cap, side * 4.75, .44, z, .26, .22, 6.5);
      const stacks = stationSample ? [[-2, 1], [2.15, 1]] : [[-2, 2], [.18, 1], [2.15, 2]];
      for (const [offset, count] of stacks) {
        queueKit(objects, 'crate', x + side * .48, .57, z + offset, 1.20, .68, .96, side * .07);
        if (count > 1) queueKit(objects, 'crate', x + side * .41, 1.23, z + offset + .10, .96, .56, .74, -side * .10);
      }
      contact(shade, x, .029, z, 3.42, 7.3);
    }

    function orchardBank(parent, shade, side, z, width, rise = 1) {
      const x = side * 8.24;
      if(painted) {
        box(parent,'#aa926b',x,.38*rise,z,5.87,.76*rise,width);
        box(parent,'#849259',x+side*.38,.82*rise,z,5.12,.23*rise,width-.10);
        for(const offset of [-.42,-.16,.12,.39]){
          const at=z+width*offset;
          box(parent,'#a98252',side*5.49,1.08*rise,at,.15,1.08*rise,.17);
        }
        box(parent,'#c19a69',side*5.48,1.33*rise,z,.10,.13,width*.87);
        contact(shade,x,.029,z+.30,5.4,width+.62);
        return;
      }
      round(parent, colors.stone, x, .24 * rise, z, 6.6, .46 * rise, width);
      form(parent, 'crown', colors.leafShade, x, .58 * rise, z, 3.32, .59 * rise, width * .49);
      form(parent, 'crown', colors.leaf, x + side * .27, .73 * rise, z - .94, 2.66, .64 * rise, width * .38);
      contact(shade, x, .029, z + .30, 5.4, width + .62);
    }

    function dispatchPair(parent, shade, z) {
      for (const side of [-1, 1]) {
        const level = side > 0 ? 5.74 : 4.96;
        const x = side * 6.22;
        const offset = z + side * 2.34;
        round(parent, colors.stone, x, .23, offset, 2.44, .46, 4.58);
        round(parent, colors.wall, x, level * .5, offset, 2.20, level * .95, 3.83);
        round(parent, colors.roof, x, level, offset, 2.82, .30, 4.29);
        round(parent, colors.trim, x - side * 1.27, level - .07, offset, .22, .24, 4.24);
        round(parent, colors.timber, x, 1.81, offset - 1.93, 1.30, 2.82, .16);
        round(parent, colors.teal, x, level - .87, offset - 1.97, 1.28, .52, .18);
        contact(shade, x, .020, offset + .34, 2.44, 4.36);
      }
    }

    function nearEdge(parent, shade, side, from, to, high = .19) {
      const span = to - from;
      const z = (to + from) * .5;
      box(parent, colors.stone, side * 5.47, high * .5, z, 2.12, high, span);
      box(parent, colors.paving, side * 5.49, high + .026, z, 2.06, .053, span);
      box(parent, colors.teal, side * 4.52, high * .53, z, .22, .12, span);
      contact(shade, side * 4.72, .025, z, .66, span + .08);
    }

    function closeSet(parent, shade, stock, kind, from, to, walled, belowFlight) {
      const plan = closeStation[kind];
      const orchard = kind === 'orchard' || kind === 'clearing';
      for (const [side, begin, end] of plan.eaves) {
        if (walled && side < 0) continue;
        const lo = Math.max(from, begin);
        const hi = Math.min(to, end);
        if (hi - lo < .65) continue;
        const posts = [];
        for (let z = begin + 1.9; z < end; z += 5.7) if (z >= from && z < to) posts.push(z);
        if (!walled) nearEdge(parent, shade, side, lo, hi, .28);
        arcade(parent, shade, side, lo, hi, posts, orchard ? 3.96 : 4.42);
        if (walled) continue;
        // The inner side remains open towards the track and the bulk of the working depot is further back.
        box(parent, colors.wall, side * 7.69, 1.51, (lo + hi) * .5, .37, 2.74, hi - lo);
        box(parent, colors.teal, side * 7.48, .46, (lo + hi) * .5, .26, .64, hi - lo);
      }
      for (const [index, [side, z]] of plan.yards.entries()) {
        if (z < from || z >= to) continue;
        const short = index % 2 === 0;
        if (orchard) {
          orchardBank(parent, shade, side, z + .4, short ? 11.5 : 15.4, short ? 1.25 : 1.42);
          canopyTree(parent, shade, side * (short ? 7.25 : 8.25), z - .9, short ? 5.62 : 6.24, .02, index);
        } else {
          if (!walled) nearEdge(parent, shade, side, z - 3.7, z + 4.6);
          if (short) sortingYard(parent, shade, stock, side, z, kind !== 'sorting');
          else packingPost(parent, shade, side, z + 1.5, kind === 'dispatch');
        }
      }
      if (plan.gate >= from && plan.gate < to) {
        const highGate = !belowFlight && (!walled || kind === 'loading' || kind === 'sorting');
        if (painted && highGate) helpers.orchardGate(parent, plan.gate, .92, 16);
        else if (highGate) transferBridge(parent, shade, plan.gate, kind);
        else dispatchPair(parent, shade, plan.gate);
      }
    }

    function transferBridge(parent, shade, z, kind) {
      const timber = kind === 'sorting' || kind === 'arrival';
      const top = timber ? colors.roof : colors.teal;
      const x = timber ? .5 : -.55;
      // Payload and both supports sit beyond the running clearance, even with the flying basket.
      round(parent, top, x, 7.07, z, 14.28, .66, 2.63);
      round(parent, timber ? colors.trim : colors.tealLight, x, 7.26, z - 1.14, 14.52, .34, .56);
      round(parent, timber ? colors.post : colors.wall, x, 6.63, z - 1.03, 13.96, .31, .29);
      box(parent, colors.dark, x, 6.57, z + .80, 13.36, .23, .27);
      for (const side of [-1, 1]) {
        const post = x + side * 5.99;
        round(parent, colors.stone, post, .47, z, 1.01, .90, 1.07);
        round(parent, timber ? colors.post : colors.wall, post, 3.45, z, .68, 6.09, .74);
        round(parent, top, post, 5.76, z, .85, .41, .90);
        box(parent, colors.timber, post - side * .59, 6.03, z, 1.62, .20, .36, 0, 0, .49 * side);
        contact(shade, post, .031, z + .57, 2.09, 2.12);
      }
      const loadX = timber ? 5.22 : -5.14;
      round(parent, colors.orange, loadX, 6.78, z - 1.43, 1.81, .63, .48);
    }

    function workshop(parent, shade, side, begin, finish, height, kind, from, to) {
      const lo = Math.max(from, begin);
      const hi = Math.min(to, finish);
      if (hi - lo < .65) return;
      const z = (lo + hi) * .5;
      const length = hi - lo;
      const sort = kind === 'sorting' || kind === 'loading';
      const edge = side * (sort ? 4.97 : 5.36);
      const x = edge + side * 1.32;
      box(parent, colors.teal, x, .38, z, 2.60, .73, length);
      box(parent, colors.wall, x, height * .53, z, 2.58, height - .31, length);
      round(parent, sort ? colors.roof : colors.teal, x, height + .15, z, 3.03, .43, length + .04);
      box(parent, sort ? colors.trim : colors.tealLight, edge - side * .14, height + .13, z, .24, .24, length + .06);
      for (let door = begin + 2.65; door < finish - 1.2; door += 5.15) {
        if (door < from || door >= to) continue;
        round(parent, sort ? colors.timber : colors.roof, edge - side * .05, 1.51, door, .17, 2.56, 2.54);
        round(parent, colors.stone, edge - side * .14, 2.22, door, .14, .43, 1.87);
        box(parent, colors.dark, edge - side * .18, 1.15, door, .09, .12, .67);
      }
      if (begin >= from && begin < to) {
        const face = begin - .19;
        round(parent, sort ? colors.teal : colors.orange, x, height * .68, face, 1.66, .94, .29);
        form(parent, 'rock', colors.fruit, x, height * .68, face - .17, .30, .31, .14);
        form(parent, 'crown', colors.leafShade, x + .17, height * .74, face - .18,
          .18, .08, .09, 0, 0, .4);
      }
      contact(shade, edge, .041, z + .26, 1.68, length + .42);
    }

    function makeSidingBand(compact) {
      const band = new T.Group();
      const shade = new T.Group();
      const geometry = new T.Group();
      round(geometry, colors.stone, 5.63, .13, .5, 2.42, .27, 1);
      box(geometry, colors.paving, 5.64, .272, .5, 2.39, .045, 1);
      box(geometry, colors.teal, 4.53, .172, .5, .24, .19, 1);
      box(geometry, colors.trim, 4.52, .274, .5, .21, .024, 1);
      const bulkhead = compact ? 5.91 : 5.97;
      box(geometry, colors.teal, bulkhead, .46, .5, .37, .75, 1);
      box(geometry, colors.wall, bulkhead, compact ? 2.17 : 1.8, .5, .35, compact ? 2.9 : 2.2, 1);
      round(geometry, colors.roof, 6.48, compact ? 3.78 : 3.27, .5, 1.64, .37, 1);
      box(geometry, colors.trim, 5.71, compact ? 3.68 : 3.17, .5, .25, .22, 1);
      contact(shade, 5.08, .031, .5, 1.21, 1);
      mergeColored(geometry, band, tileMaterial);
      bake(shade, band);
      return band;
    }

    function markWorkingExit(parent, shade, z, firstExit) {
      const color = firstExit ? colors.orange : colors.tealLight;
      round(parent, colors.dark, 4.71, .31, z, .47, .46, .55);
      box(parent, colors.wall, 4.71, 1.83, z, .30, 3.40, .36);
      round(parent, colors.dark, 4.71, 3.36, z, .52, .92, .48);
      round(parent, color, 4.71, 3.50, z - .26, .45, .55, .05);
      box(parent, colors.trim, 4.71, 3.17, z - .26, .42, .09, .06);
      box(parent, color, 4.54, .148, z + 1.91, .27, .20, 3.6);
      contact(shade, 4.89, .027, z + .18, .72, .85);
    }

    function makeSidingTail(firstExit, compact, express) {
      const group = new T.Group();
      const shade = new T.Group();
      const geometry = new T.Group();
      const stock = new Map();
      const z = firstExit ? 3.05 : 4.2;
      const length = firstExit ? 8.25 : 11.15;
      if (compact) {
        nearEdge(geometry, shade, 1, -.2, firstExit ? 8.35 : 11.0, .21);
        if (firstExit) {
          arcade(geometry, shade, 1, 5.9, 13.7, [7.4, 12.2], 4.32);
        } else {
          orchardBank(geometry, shade, 1, 10.5, 11.4);
        }
      }
      round(geometry, colors.paving, 5.78, .109, z, 2.75, .221, length);
      round(geometry, firstExit ? colors.tealLight : colors.trim,
        4.57, .134, z - .21, .30, .21, length - .35);
      round(geometry, colors.wall, 5.44, .55, z + 2.14, .52, .98, .54);
      round(geometry, firstExit ? colors.orange : colors.teal, 5.44, 1.08, z + 2.14, .58, .20, .59);
      contact(shade, 5.01, .030, z + 2.27, 1.62, 1.6);
      if (firstExit) {
        canopyTree(geometry, shade, 7.62, z + 5.5, 5.35);
        queueKit(stock, 'crate', 6.40, .24, z + 2.95, 1.05, .64, .95, -.15);
      } else {
        arcade(geometry, shade, 1, z + 3.6, z + 10.6, [z + 4.65, z + 9.25], 4.3);
        queueKit(stock, 'crate', 6.48, .24, z + 6.8, 1.13, .68, .96, .14);
      }
      if (express) markWorkingExit(geometry, shade, 1.4, firstExit);
      mergeColored(geometry, group, tileMaterial);
      bake(shade, group);
      batchKit(stock, group);
      return group;
    }

    function assignSiding(slotIndex, walls, compact, express) {
      const version = slotIndex + slots.length * (express ? 2 : compact ? 1 : 0);
      const siding = sidingPool[version] ??= [];
      while (siding.length < walls.length) {
        const firstExit = siding.length % 2 === 0;
        const band = makeSidingBand(compact);
        const tail = makeSidingTail(firstExit, compact, express);
        band.name = 'working-platform-by-train-wall';
        tail.name = firstExit ? 'first-working-platform-exit' : 'second-working-platform-exit';
        band.visible = tail.visible = false;
        scene.add(band, tail);
        siding.push({ band, tail });
      }
      return walls.map((wall, index) => {
        const { band, tail } = siding[index];
        // The renderer negates the course's lane coordinate.
        band.scale.set(-wall.lane, 1, wall.end - wall.start);
        band.position.z = wall.start;
        tail.scale.x = -wall.lane;
        tail.position.z = wall.end;
        return { ...wall, band, tail };
      });
    }

    function updateSiding(dressings, distance) {
      for (const { start, end, band, tail } of dressings) {
        band.visible = start < distance + lookAhead && end > distance - keepBehind;
        tail.visible = end < distance + lookAhead && end > distance - wallPropsBehind;
      }
    }

    function makeParkingBay(length, side, continued) {
      const group = new T.Group();
      const hardware = new T.Group();
      const shade = new T.Group();
      const x = side * (continued ? 5.34 : 4.88);
      const center = length * .5;
      group.name = 'off-track-loading-wagon';
      round(hardware, colors.stone, x, .175, center, 1.91, .35, length + 2.4);
      box(hardware, '#9a896f', x, .347, center, 1.76, .048, length + 2.2);
      for (const offset of [-.48, .48]) {
        box(hardware, '#7d7767', x + offset, .389, center, .084, .065, length + 1.96);
      }
      box(hardware, colors.timber, x, .62, -.69, 1.26, .43, .24);
      box(hardware, colors.dark, x, .71, -.82, 1.32, .16, .065);
      contact(shade, x, .427, center, 1.73, length + .08);
      mergeColored(hardware, group, tileMaterial);
      bake(shade, group);
      if (continued && helpers.placeOrchardCar) {
        helpers.placeOrchardCar(group, false, Number(side < 0), x, .425, 0, 1.73, 2.39, length);
      } else placeStationModel(group, 'wagon', x, .425, 0, 1.73, 2.56, length);
      group.visible = false;
      scene.add(group);
      return group;
    }

    function assignParking(slotIndex, chunk, side, continued) {
      const pool = parkingPool[slotIndex] ??= new Map();
      return parkingBays.flatMap(({ start, length }, index) => {
        const begin = chunk.start + start;
        const end = begin + length;
        const corridorBlocked = lane => chunk.objects.some(item =>
          (item.type === 'parked' || item.type === 'ramp') && Math.sign(item.lane ?? item.x) === -lane
          && item.start < end + 3 && item.end > begin - 3);
        const preferred = index === 0 ? side : -side;
        const parkingSide = corridorBlocked(preferred) ? -preferred : preferred;
        if (corridorBlocked(parkingSide)) return [];
        const key = index * 2 + Number(parkingSide > 0) + (continued ? parkingBays.length * 2 : 0);
        if (!pool.has(key)) pool.set(key, makeParkingBay(length, parkingSide, continued));
        const group = pool.get(key);
        group.position.z = begin;
        return [{ start: begin, end, group, side: parkingSide }];
      });
    }

    function makeExitLanding(short, styled, compact, express) {
      const group = new T.Group();
      const geometry = new T.Group();
      const shade = new T.Group();
      const objects = new Map();
      const length = short ? 6.0 : 6.8;
      const offset = short ? 1.85 : 2.65;
      if (styled) {
        round(geometry, colors.stone, 5.56, .094, offset, 2.26, .19, length);
        round(geometry, colors.paving, 5.57, .177, offset, 2.23, .07, length);
        round(geometry, colors.teal, 4.52, .132, offset, .24, .15, length);
        if (compact) {
          nearEdge(geometry, shade, 1, short ? -7.8 : -6.9, short ? 10.6 : 17.3, .21);
          arcade(geometry, shade, 1, short ? -9.2 : -6.3, short ? -1.2 : -1.8, [-4.1, -2.3], 4.27);
          arcade(geometry, shade, 1, short ? 6.3 : 5.9, short ? 13.2 : 16.9, [7.3, 11.6], 4.52);
        } else {
          arcade(geometry, shade, 1, short ? -2.5 : .6, short ? 8.85 : 10.4,
            short ? [-1.2, 4.6, 7.7] : [1.2, 6.3, 9.0], short ? 4.45 : 4.68);
        }
        canopyTree(geometry, shade, 7.35, short ? 8.35 : 12.6, short ? 4.65 : 5.52);
        packingPost(geometry, shade, 1, short ? 11.1 : 15.6, !short);
      } else {
        box(geometry, '#b99c74', 4.58, .053, offset, 1.44, .14, length);
        box(geometry, '#e0bc90', 4.57, .126, offset, 1.43, .012, length);
        box(geometry, '#81654c', 3.92, .063, offset, .09, .16, length);
        box(geometry, '#527d99', 3.96, .131, offset, .11, .028, length);
      }
      const jamb = short ? 3.65 : 4.7;
      if (express) markWorkingExit(geometry, shade, short ? .95 : 1.65, short);
      if (!styled) {
        box(geometry, '#a86737', 4.45, 1.15, jamb, .25, 2.17, .25);
        box(geometry, '#2d689a', 4.45, 2.19, jamb, .29, .20, .28);
        box(geometry, '#c78d55', 4.45, .31, jamb, .36, .31, .34);
      }
      queueKit(objects, 'crate', 5.37, .16, jamb + .65, .95, .69, .90, -.13);
      contact(shade, 4.64, .141, jamb + .28, 1.52, 1.63);
      mergeColored(geometry, group, tileMaterial);
      if (shade.children.length) bake(shade, group);
      batchKit(objects, group);
      group.name = short ? 'arrival-side-opening' : 'arrival-yard-opening';
      scene.add(group);
      return group;
    }

    function makeRoofYard() {
      const group = new T.Group();
      const geometry = new T.Group();
      const shade = new T.Group();
      const objects = new Map();
      arcade(geometry, shade, 1, 1.1, 19.2, [2.4, 9.7, 16.9], 5.06);
      sortingYard(geometry, shade, objects, 1, 13.35, true);
      packingPost(geometry, shade, -1, 12.2, true);
      orchardBank(geometry, shade, -1, 28.2, 16);
      canopyTree(geometry, shade, -8.1, 28.95, 6.38);
      sortingYard(geometry, shade, objects, -1, 39.2, false);
      mergeColored(geometry, group, tileMaterial);
      if (shade.children.length) bake(shade, group);
      batchKit(objects, group);
      group.name = 'arrival-roof-loading-yard';
      scene.add(group);
      return group;
    }

    function updateOpening(distance, seed, rulesVersion, openingLayout, compact, courseTuning) {
      if (rulesVersion >= 8 && course.describeOpening) {
        if (!opening || opening.version !== rulesVersion || opening.compact !== compact) {
          if (opening) {
            opening.first.visible = opening.second.visible = false;
            if (opening.roof) opening.roof.visible = false;
          }
          const styled = rulesVersion >= 9;
          const express = rulesVersion >= 12;
          opening = {
            first: makeExitLanding(true, styled, compact, express), second: makeExitLanding(false, styled, compact, express),
            version: rulesVersion, compact,
          };
          if (styled) opening.roof = makeRoofYard();
        }
        if (!opening.descriptor || opening.seed !== seed || opening.courseTuning !== courseTuning) {
          opening.seed = seed;
          opening.courseTuning = courseTuning;
          opening.descriptor = openingLayout ?? course.describeOpening(seed, { edition: rulesVersion, presentationVersion:initialPresentation, courseTuning });
          const { earlyLane, firstExit, secondExit } = opening.descriptor;
          opening.first.position.z = firstExit;
          opening.second.position.z = secondExit;
          opening.first.scale.x = earlyLane === 1 ? -1 : 1;
          opening.second.scale.x = -opening.first.scale.x;
          const roof = opening.descriptor.roof;
          if (opening.roof && roof) {
            opening.roof.position.z = roof.ramp.start - 8;
            opening.roof.scale.x = -roof.lane;
          }
        }
      }
      if (!opening) return;
      const margin = rulesVersion >= 9 ? 17 : 0;
      opening.first.visible = rulesVersion >= 8 && distance < opening.first.position.z + keepBehind + 3 + margin;
      opening.second.visible = rulesVersion >= 8 && distance < opening.second.position.z + keepBehind + 5 + margin;
      if (opening.roof) {
        const roof = opening.descriptor.roof;
        opening.roof.visible = Boolean(roof) && rulesVersion >= 9
          && distance + lookAhead >= roof.ramp.start - 8
          && distance <= roof.wagons.at(-1).end + keepBehind;
      }
    }

    function paintedFront(pieces, stock, panels, kind, side, z) {
      const isMarket = kind === 'orchard' || kind === 'clearing' || kind === 'sorting';
      if (isMarket) {
        // The harvest stall faces the track, with an open center and an awning along the shoulder.
        const canvas = kind === 'clearing' ? '#bf7351' : '#688961';
        for (let bay = 0; bay < 7; bay++) {
          const dz = z + (bay - 3) * .90;
          box(pieces,bay%2 ? '#ebcf9e' : canvas,side*5.66,3.44,dz,3.09,.14,.91,0,0,side*.14);
          box(pieces,bay%2 ? '#ebcf9e' : canvas,side*4.15,3.08,dz,.13,.35,.91);
        }
        for (const dz of [-2.89,2.89]) {
          box(pieces,colors.timber,side*4.31,1.61,z+dz,.19,3.22,.20);
          box(pieces,colors.timber,side*6.99,1.83,z+dz,.19,3.66,.20);
        }
        helpers.loadingBaskets(pieces,stock,side,z-2.35,4,.98);
        return;
      }
      // An off-track freight depot uses the same livery as the traffic. Its recessed
      // doors and gable alternate with open unloading bays so the exits stay legible.
      const face = side * 4.81, back = side * 7.46;
      const height = kind === 'siding' ? 4.81 : 5.52;
      const tone = Number(side < 0), door = helpers.freightDoorMaterial(tone);
      const span = 8.2;
      box(pieces,colors.timber,(face+back)/2,height/2,z,Math.abs(back-face),height,span);
      if (door) {
        form(panels,'plane',door,face-side*.014,height*.49,z,span-.20,height-.32,1,0,-side*Math.PI/2);
        form(panels,'plane',door,(face+back)/2,height*.49,z-span/2-.014,Math.abs(back-face)-.10,height-.32,1,0,Math.PI);
      }
      const roof = tone ? '#956a48' : '#6a8960';
      for (const sign of [-1,1])
        box(pieces,roof,(face+back)*.5+sign*.75,height+.18,z,1.68,.22,span+.71,0,0,-sign*.28);
      for (const dz of [-span/2,0,span/2])
        box(pieces,colors.dark,face-side*.034,height*.5,z+dz,.12,height+.10,.13);
      box(pieces,colors.post,face-side*.087,height-.12,z,.17,.22,span+.34);
    }

    function fillStationFrontage(pieces, stock, panels, kind, from, to) {
      const orchard = kind === 'orchard' || kind === 'clearing';
      const kindIndex = Object.keys(recipes).indexOf(kind);
      const offsets = orchard ? [4, 16, 31, 44, 63, 72, 88, 102] : [6, 19, 34, 49, 58, 72, 91, 103];
      for (const [i, z] of offsets.entries()) {
        if (z < from || z >= to) continue;
        const index = i + kindIndex;
        const side = index % 2 ? 1 : -1;
        const trees = orchard ? i % 3 !== 1 : i % 3 === 1;
        const marketBay = painted && (i === 1 || i === 4 || i === 6);
        if (marketBay) paintedFront(pieces,stock,panels,kind,side,z);
        else helpers.orchardApron(pieces, stock, side, z, trees, index);
        if (trees) {
          // A staggered second row closes the gap between the orchard crown and painted hillside.
          const farX = -side * (painted ? 13.2 : 11.2);
          for (let j = 0; j < (painted ? 3 : 5); j++) {
            const h = 2.0 + (j + index) % 3 * .47;
            form(pieces, 'crown', [colors.leafShade, colors.leaf, '#81b66d'][j % 3],
              farX + Math.sin(j)*.65, h, z + (painted ? 2.7 : 1.65) * j, 1.65, 1.27, 2.06);
          }
        } else {
          // Sorting hall behind the open counter: warm walls, blue clerestory and a pitched tile roof.
          const h = 5.90 + index % 3 * .62;
          const x = side * 10.44;
          box(pieces, '#e2bc84', x, h * .50, z - .61, 3.30, h, 8.50);
          box(pieces, '#709889', x-side*1.68, h-.63, z-.61, .15, .85, 7.84);
          for (const beam of [-3.36,-1.22,.92,3.06])
            box(pieces, '#cba979', x-side*1.78, h-.63, z+beam, .13, .88, .22);
          for (const pitch of [-1,1])
            box(pieces, painted ? '#71916b' : '#49879c', x+pitch*.96, h+.27, z-.61, 2.06,.21,9.21,0,0,-pitch*.24);
        }
      }
    }

    function orchardCorridor(pieces, kind, from, to, continued) {
      const open = kind === 'orchard' || kind === 'clearing';
      // Raised orchard terraces and sorting halls flank the two outer rails. Alternate which
      // shoulder opens up; the end of each actual vehicle still determines the lane change.
      const bands = continued ? lineShoulders[kind] : open ? [[-1,1,22],[1,14,37],[-1,38,58],[1,53,75]]
        : [[1,0,28],[-1,12,34],[1,40,57],[-1,51,74]];
      for (const [side,begin,end] of bands) {
        const lo=Math.max(begin,from), hi=Math.min(end,to);
        if(hi<=lo)continue;
        const width=hi-lo, mid=(lo+hi)*.5;
        const apron=continued ? 4.4 : open ? 4.27 : 4.03;
        const panel=(color,x,y,z,w,h,l)=>box(pieces,color,side*x,y,z,w,h,l);
        // Low curb establishes the corridor in the foreground; an open bay still has a shoulder.
        panel('#b78f63',apron+.35,.34,mid,.67,.68,width);
        panel('#d5b685',apron+.34,.71,mid,.73,.095,width);
        const edge=side<0 ? '#638666' : '#b47754';
        if(open) {
          panel('#958858',5.64,1.05,mid,2.00,.91,width);
          panel('#779456',6.23,1.61,mid,2.00,.39,width);
          for(let z=begin+1.1;z<end;z+=3.30) {
            if(z<from||z>=to)continue;
            // Vineyard-style timber trellis, alternating fine leaves and hanging fruit, at the track edge.
            panel('#8b694b',5.18,2.03,z,.13,2.29,.15);
            panel('#a78b60',5.19,2.75,z+1.51,.095,.12,3.24);
            for(let leaf=0;leaf<5;leaf++) {
              const pos=z+leaf*.58, y=2.78+.31*Math.sin(pos);
              form(pieces,'leafBlade',leaf%2?'#628753':'#80a161',side*(5.19+.15*Math.cos(pos)),y,pos,.26,.52,.42,.32,pos,.55);
              if(leaf===1 || leaf===3)form(pieces,'crown','#c55b45',side*5.12,y-.24,pos,.12,.14,.13);
            }
          }
        } else {
          const h=(continued ? 5.1 : 5.7) + (side>0?.55:0) + (kind==='dispatch'?.80:0);
          // Slatted wall at the outside of the loading bay; posts and eaves are on the track side.
          panel('#c1a478',7.09,h/2,mid,.34,h,width);
          panel('#8da28a',6.88,h-.79,mid,.14,.71,width);
          panel(edge,5.82,h+.18,mid,3.27,.25,width);
          panel('#8f6748',continued?4.47:4.25,h-.14,mid,.22,.31,width);
          panel('#cba87a',continued?4.40:4.16,h-.08,mid,.11,.12,width);
          for(let z=begin+.44;z<end;z+=4.82) {
            if(z<from||z>=to)continue;
            panel('#bb905e',4.58,h*.5,z,.23,h,.29);
            panel(edge,4.58,1.12,z,.27,.58,.34);
            box(pieces,'#a57c51',side*4.98,h-.52,z,1.38,.16,.23,0,0,side*.50);
          }
        }
      }
    }

    function addBlock(section, kind, recipe, from, to, styled, walled, compact, belowFlight, continued) {
      const geometry = new T.Group();
      const shade = new T.Group();
      const models = new T.Group();
      const objects = new Map();
      const branch = new T.Group();
      if(painted) shade.userData.orchardTrees=objects;
      const fits = z => from <= z && z < to;
      const floorAt = (x, z) => {
        const decks = x > 0 ? recipe.decks : recipe.outerDecks;
        return decks?.some(([begin, finish]) => z >= begin && z <= finish) ? .351 : .034;
      };

      if (painted) orchardCorridor(geometry,kind,from,to,continued);
      // Open stretches alternate a fruit-loading platform and a covered exit.
      // All structural parts stay beyond the outer lane. The roof never signals a low beam.
      if (stationSample && continued && ['clearing','orchard','siding'].includes(kind)) {
        const side = kind === 'siding' ? -1 : 1;
        const begin = kind === 'clearing' ? 22 : 6;
        const finish = begin + (kind === 'siding' ? 23 : 31);
        const lo = Math.max(begin, from), hi = Math.min(finish, to);
        if (hi > lo + .8) {
          const posts = [begin + 1, begin + 10, finish - 1].filter(fits);
          arcade(geometry, shade, side, lo, hi, posts, 4.42);
          const mid = (lo + hi) / 2;
          box(geometry, colors.teal, side * 5.53, .57, mid, 3.08, 1.12, hi - lo);
          box(geometry, colors.paving, side * 5.53, 1.15, mid, 3.16, .13, hi - lo);
          for (const at of [begin + 3, begin + 7, finish - 6]) {
            if (fits(at)) queueKit(objects, 'crate', side * 4.67, 1.22, at, 1.34, .98, 1.42, 0);
          }
        }
      }
      if (compact) closeSet(geometry, shade, objects, kind, from, to, walled, belowFlight);
      else if (styled) {
        const open = kind === 'clearing' || kind === 'orchard';
        for (const [side, begin, finish, height] of walled ? [] : (workshopFronts[kind] ?? [])) {
          workshop(geometry, shade, side, begin, finish, height, kind, from, to);
        }
        for (const z of walled ? [] : (operatingFrames[kind] ?? [])) {
          if (fits(z)) transferBridge(geometry, shade, z, kind);
        }
        for (const [side, begin, length] of stationYards[kind]) {
          const lo = Math.max(from, begin);
          const hi = Math.min(to, begin + length);
          if (hi - lo < .30) continue;
          const center = (hi + lo) * .5;
          box(geometry, colors.stone, side * 6.58, .084, center, 4.12, .18, hi - lo);
          box(geometry, colors.paving, side * 6.58, .181, center, 4.03, .045, hi - lo);
          box(geometry, colors.teal, side * 4.50, .132, center, .18, .19, hi - lo);
          box(geometry, colors.tealLight, side * 4.50, .231, center, .18, .024, hi - lo);
          contact(shade, side * 4.89, .029, center, .94, hi - lo);
          const midpoint = begin + length * .57;
          if (!fits(midpoint)) continue;
          if (open) orchardBank(geometry, shade, side, midpoint, length * .88);
          else sortingYard(geometry, shade, objects, side, midpoint, kind === 'loading' || kind === 'dispatch');
        }
        if (open) {
          for (const [side, z, height] of [[1, 18.7, 5.74], [-1, 32.3, 6.16], [1, 58.5, 6.07]]) {
            if (fits(z)) canopyTree(geometry, shade, side * 7.09, z, height, .02, 2);
          }
        } else if (!walled && (kind === 'sorting' || kind === 'loading')) {
          for (const [side, begin, end] of [[-1, 5.5, 15.1], [1, 35.8, 47.3], [-1, 54.2, 63.8]]) {
            const lo = Math.max(from, begin);
            const hi = Math.min(to, end);
            if (hi - lo < 1.1) continue;
            arcade(geometry, shade, side, lo, hi,
              [begin + 1.9, end - 1.7].filter(fits), side === 1 ? 4.3 : 4.55);
          }
        }
        for (const [index, [side, z, height]] of stationGroves[kind].entries()) {
          if (!fits(z)) continue;
          const x = side * (index % 2 ? 8.04 : 7.48);
          canopyTree(geometry, shade, x, z, height, Math.max(.02, floorAt(x, z)), index);
        }
        const markers = open ? [[1, 41.5, true]] : [[-1, 33.4, true], [1, 70.6, false]];
        for (const [side, z, strong] of markers) {
          if (fits(z)) packingPost(geometry, shade, side, z, strong);
        }
      }

      if (initialPresentation >= 15) fillStationFrontage(geometry, objects, models, kind, from, to);

      for (const side of [1, -1]) {
        const ranges = side > 0 ? recipe.decks : recipe.outerDecks ?? [];
        for (const [begin, finish] of ranges) {
          const lo = Math.max(from, begin), hi = Math.min(to, finish);
          if (lo >= hi) continue;
          const z = (hi + lo) / 2;
          const length = hi - lo;
          const x = side * (styled ? 6.51 : 6.17);
          const breadth = styled ? 4.12 : 4.52;
          const edge = side * (styled ? 4.51 : 3.95);
          box(geometry, styled ? colors.stone : '#b18f68', x, .145, z, breadth, .32, length);
          box(geometry, styled ? colors.paving : '#ccb798', x, .31, z, breadth - .02, .08, length);
          box(geometry, styled ? colors.teal : '#316da2', edge, .202, z, .16, .26, length);
          if (styled) box(geometry, colors.tealLight, edge, .336, z, .16, .024, length);
          contact(shade, side * (styled ? 4.64 : 3.86), .033, z, 1.48, length + .45);
        }
      }

      for (const [begin, finish] of compact ? [] : (recipe.canopies ?? [])) {
        const lo = Math.max(from, begin), hi = Math.min(to, finish);
        if (hi - lo < .8) continue;
        const posts = [];
        for (let z = begin + 1.4; z < finish; z += 5.6) if (fits(z)) posts.push(z);
        if (styled) arcade(geometry, shade, 1, lo, hi, posts, kind === 'loading' ? 4.28 : 4.68);
        else {
          loadingEaves?.(geometry, lo, hi, posts);
          contact(shade, 4.40, .369, (lo + hi) * .5 + .81, 2.75, hi - lo + 1.15);
        }
      }
      if (!compact && fits(recipe.portal)) loadingPortal?.(geometry, recipe.portal);

      for (const [z, length, height] of recipe.sheds) {
        if (!fits(z)) continue;
        const floor = floorAt(1, z);
        const shedX = styled ? 6.90 : 4.02;
        placeStationModel(models, 'shed', shedX, floor, z, length, styled ? height * .88 : height, 4.45, Math.PI / 2).userData.paintRoof = painted;
        if (styled) round(geometry, colors.wall, 8.92, floor + height * .305, z, .27, height * .61, length * .95);
        else queueKit(objects, 'wall', 8.65, floor, z, length * .94, height * .62, .38, Math.PI / 2);
        contact(shade, 6.3, floor + .016, z + .65, 3.47, length * .96);
        contact(shade, 4.23, floor + .016, z - length * .34, .76, .89);
        contact(shade, 4.23, floor + .016, z + length * .33, .76, .89);
      }

      for (const [z, length, height = 4.58] of recipe.service ?? []) {
        if (!fits(z)) continue;
        const base = floorAt(-1, z);
        if (base < .3) {
          box(geometry, styled ? colors.stone : '#a99577', -6.5, .137, z, 3.93, .31, length + 1.2);
          box(geometry, styled ? colors.teal : '#997f62', -4.61, .226, z, .17, .19, length + 1.2);
        }
        const floor = Math.max(base, .292);
        placeStationModel(models, 'shed', -4.52, floor, z, length, height, 3.71, -Math.PI / 2).userData.paintRoof = painted;
        if (styled) round(geometry, colors.wall, -8.08, floor + height * .30, z, .29, height * .60, length * .94);
        else queueKit(objects, 'wall', -7.95, floor, z, length * .92, height * .60, .37, -Math.PI / 2);
        contact(shade, -6.35, floor + .013, z + 1.36, 2.67, length - .47);
      }

      for (const [index, [x, z]] of recipe.stacks.entries()) {
        if (!fits(z) || (stationSample && index % 2)) continue;
        const base = floorAt(x, z);
        const breadth = index % 3 === 1 ? .95 : 1.16;
        queueKit(objects, 'crate', x, base, z, breadth, .84, breadth * .87, -.16 * Math.sign(x));
        if (index % 3 === 0) {
          queueKit(objects, 'crate', x + .27 * Math.sign(x), base + .81, z + .17, .86, .64, .78, .20 * Math.sign(x));
        }
        contact(shade, x + .13, base + .016, z + .13, breadth * 1.60, breadth * 1.54);
      }

      for (const [x, z, length] of recipe.wagons) {
        if (!fits(z)) continue;
        const floor = floorAt(x, z);
        const mid = z + length * .5;
        box(geometry, '#8b8377', x, floor + .025, mid, 2.38, .055, length + 1.6);
        for (const d of [-.54, .54]) box(geometry, '#8b8580', x + d, floor + .069, mid, .059, .042, length + 1.3);
        placeStationModel(models, 'wagon', x, floor + .083, z, 1.86, 1.43, length);
        queueKit(objects, 'crate', x + .09, floor + 1.50, z + length * .64, .82, .64, .76, -.12);
        contact(shade, x, floor + .067, mid, 2.36, length + .40);
      }

      for (const [x, z, height] of recipe.trees) {
        if (!fits(z)) continue;
        queueKit(objects, 'tree', x, .004, z, height * .86, height, height * .76, x < 0 ? .54 : -.37);
        contact(shade, x + .41, .031, z + .36, 2.72, 2.36);
      }

      for (const [side, z] of recipe.landmarks) {
        if (!fits(z)) continue;
        const x = side * (styled ? 11.85 : 15.65);
        box(geometry, styled ? colors.stone : '#aba992', x, .100, z, 6.72, .22, 11.7);
        const shedX = x - 2.0;
        placeStationModel(models, 'shed', shedX, .214, z, 10.6, 5.96, 5.16, Math.PI / 2).userData.paintRoof = painted;
        queueKit(objects, 'wall', x + 2.66, .213, z, 9.95, 3.64, .42, Math.PI / 2);
        queueKit(objects, 'wall', x + .50, .213, z + 4.55, 5.48, 3.56, .41);
        if (styled) {
          round(geometry, colors.wall, x, 2.06, z - 4.4, 3.17, 3.36, .35);
          round(geometry, colors.teal, x, 4.04, z - 4.42, 3.58, .38, .79);
          round(geometry, colors.orange, x, 2.83, z - 4.64, 1.47, .64, .16);
        }
        contact(shade, x, .236, z + .70, 6.1, 10.8);
      }

      mergeColored(geometry, branch, tileMaterial);
      if (models.children.length) {
        if (painted) for (const shed of models.children.filter(item => item.userData.paintRoof)) helpers.paintedShed(shed);
        bake(models,branch);
      }
      if (shade.children.length) bake(shade, branch);
      batchKit(objects, branch);
      section.add(branch);
      return { branch, from: from - 3, to: to + 8 };
    }

    function terminalApproach(section, length) {
      const branch = new T.Group();
      const structure = new T.Group();
      const shade = new T.Group();
      const stock = new Map();
      for (const side of [-1, 1]) {
        const start = side < 0 ? .7 : 5.6;
        nearEdge(structure, shade, side, start, length + 3.2, .26);
        arcade(structure, shade, side, start, length + 2.8,
          [start + 1.1, length - 8, length - 3].filter(at => at > start && at < length), 4.64);
        const x = side * 6.26;
        box(structure, colors.wall, side * 7.70, 1.34, (start + length) * .5, .36, 2.47, length - start);
        queueKit(stock, 'crate', x, .32, length - 4.8, 1.18, .78, 1.02, side * .10);
        contact(shade,x,.334,length-4.8,1.53,1.25);
      }
      mergeColored(structure, branch, tileMaterial);
      bake(shade, branch);
      batchKit(stock, branch);
      section.add(branch);
      return { branch, from: -3, to: length + 8 };
    }

    function template(kind, slot, styled, walled, compact, belowFlight, continued, terminalLength) {
      const key = terminalLength > 0 ? `terminal-${terminalLength}`
        : `${continued ? 'line-' : ''}${compact ? 'close-' : ''}${belowFlight ? 'aerial-' : ''}${walled ? 'siding-' : styled ? 'painted-' : ''}${kind}`;
      if (slot.has(key)) return slot.get(key);
      if (!templates.has(key)) {
        const master = new T.Group();
        const recipe = recipes[kind];
        const length = kind === 'arrival' ? start - handoffStart : span;
        const ranges = [];
        master.name = `post-course-${kind}`;
        if (terminalLength > 0) ranges.push(terminalApproach(master, terminalLength));
        else for (let from = 0; from < length; from += 28) {
          ranges.push(addBlock(master, kind, recipe, from, Math.min(length, from + 28), styled, walled, compact, belowFlight, continued));
        }
        templates.set(key, { master, recipe, ranges });
      }
      const { master, recipe, ranges } = templates.get(key);
      const section = master.clone(true);
      const blocks = ranges.map(({from, to}, index) => ({ from, to, branch: section.children[index] }));
      section.visible = false;
      scene.add(section);
      const value = { section, recipe, blocks, styled, walled, compact, continued, terminal: terminalLength > 0 };
      slot.set(key, value);
      return value;
    }

    function indexAt(distance) {
      return distance < handoffStart ? -2 : Math.floor(Math.max(-1, (distance - start) / span));
    }

    function update({ distance, seed, rulesVersion, openingLayout, courseTuning, flightRemaining, goal, presentationVersion = initialPresentation ?? rulesVersion }) {
      if (stationSample && Number.isFinite(goal) && goal > 0 && distance > goal - 68) {
        arrivalGate ??= makeArrivalGate();
        arrivalGate.position.z = goal;
        arrivalGate.visible = true;
      } else if (arrivalGate) {
        arrivalGate.visible = false;
      }
      const compact = presentationVersion >= 11;
      const express = presentationVersion >= 12;
      const routeRules = presentationVersion >= 14 ? rulesVersion : express ? 12 : compact ? 10
        : presentationVersion >= 8 ? presentationVersion : rulesVersion;
      const longStation = stationSample && goal > start && course.stationSectionAt;
      updateOpening(distance, seed, routeRules, openingLayout, compact, courseTuning);
      const first = Math.max(-1, indexAt(distance - (routeRules >= 10 ? wallPropsBehind : keepBehind)));
      const last = indexAt(longStation ? Math.min(distance + lookAhead, goal - .001) : distance + lookAhead);
      if (seed !== lastSeed || first !== lastFirst || last !== lastLast || routeRules !== lastRules
        || presentationVersion !== lastPresentation || courseTuning !== lastTuning || goal !== lastGoal) {
        for (const entry of active.values()) {
          entry.section.visible = false;
          entry.dressings?.forEach(({ band, tail }) => { band.visible = tail.visible = false; });
          entry.parking?.forEach(({ group }) => { group.visible = false; });
        }
        active.clear();
        for (let index = first; index <= last; index++) {
          const chunk = index < 0 ? null : longStation ? course.stationSectionAt(start + index * span)
            : course.describeChunk(seed, index, undefined, { rulesVersion: routeRules, presentationVersion, courseTuning });
          const transfer = longStation && index < 0 ? course.stationSectionAt(start - 1) : null;
          const kind = chunk ? role(chunk) : 'arrival';
          const slotIndex = (index + slots.length) % slots.length;
          const slot = slots[slotIndex];
          const walls = routeRules >= 10 ? revealWalls(chunk || transfer) : [];
          const belowFlight = compact && Boolean(chunk && (chunk.flight || chunk.splice?.flight
            || chunk.splice?.incomingFlights?.length
            || chunk.objects.some(item => item.type === 'ramp' || item.roofChain)));
          const terminalLength = longStation && chunk?.end === goal ? chunk.end - chunk.start : 0;
          const entry = template(kind, slot, routeRules >= 9, Boolean(chunk && walls.length), compact, belowFlight,
            Boolean(longStation && chunk && lineShoulders[kind]), terminalLength);
          const railWall = chunk?.objects?.find(item => item.type === 'parked' && item.lane);
          entry.base = chunk?.start ?? handoffStart;
          entry.side = compact && chunk?.safeLane ? -chunk.safeLane
            : chunk?.themeSide === -1 || chunk?.themeSide === 1 ? chunk.themeSide
            : railWall ? -railWall.lane : chunk?.safeLane ? -chunk.safeLane : 1;
          entry.name = chunk?.name ?? transfer?.name ?? 'station-arrival';
          entry.theme = chunk?.theme ?? transfer?.theme ?? kind;
          entry.kind = kind;
          entry.walls = walls;
          entry.dressings = walls.length ? assignSiding(slotIndex, walls, compact, express) : undefined;
          entry.parking = painted && chunk && !entry.terminal ? assignParking(slotIndex, chunk, entry.side, Boolean(longStation)) : undefined;
          entry.section.scale.x = entry.side;
          entry.section.position.z = entry.base;
          entry.section.visible = true;
          active.set(index, entry);
        }
        lastSeed = seed;
        lastFirst = first;
        lastLast = last;
        lastRules = routeRules;
        lastTuning = courseTuning;
        lastPresentation = presentationVersion;
        lastGoal = goal;
      }

      // The near sides frame the next opening. Far side props quickly fade into the orchard backdrop.
      const visibleAhead = painted ? flightRemaining>0 ? 86 : 71 : lookAhead;
      for (const entry of active.values()) {
        const local = distance - entry.base;
        if (entry.dressings) updateSiding(entry.dressings, distance);
        for (const { start, end, group } of entry.parking ?? []) {
          group.visible = start < distance + 53 && end > distance - keepBehind;
        }
        for (const part of entry.blocks) {
          part.branch.visible = part.to >= local - keepBehind && part.from <= local + visibleAhead;
        }
      }
    }

    function allowsTree(x, worldZ) {
      const entry = active.get(indexAt(worldZ));
      if (!entry) return true;
      const localZ = worldZ - entry.base;
      const side = x * entry.side;
      if (entry.terminal && Math.abs(x) < 8.5) return false;
      if (entry.continued && entry.kind !== 'orchard' && entry.kind !== 'clearing' && Math.abs(x) < 8.5
        && lineShoulders[entry.kind].some(([facing, begin, end]) => facing === Math.sign(side)
          && localZ > begin - 1.1 && localZ < end + 1.1)) return false;
      if (Math.abs(x) < 9.2 && entry.walls.some(wall =>
        -wall.lane === Math.sign(x) && worldZ > wall.start - 1.5 && worldZ < wall.end + 7.0)) return false;
      if (entry.compact && Math.abs(x) < 9.2 && closeStation[entry.kind].eaves.some(([facing, begin, finish]) =>
        facing === Math.sign(side) && localZ > begin - 1.5 && localZ < finish + 1.5)) return false;
      if (!entry.compact && !entry.walled && entry.styled && Math.abs(side) < 9.5 && workshopFronts[entry.kind]?.some(([facing, begin, finish]) =>
        facing === Math.sign(side) && localZ >= begin - 1.7 && localZ <= finish + 1.7)) return false;
      if (!entry.compact && entry.styled && Math.abs(side) < 10.4 && stationGroves[entry.kind].some(([facing, z]) =>
        facing === Math.sign(side) && Math.abs(localZ - z) < 4.4)) return false;
      if (side > 3.8 && side < 10.2) {
        return !entry.recipe.sheds.some(([at, length]) => Math.abs(localZ - at) < length * .5 + 2.4)
          && !entry.recipe.canopies?.some(([begin, finish]) => localZ > begin - 2.5 && localZ < finish + 2.5);
      }
      if (side < -4.2 && side > -10.8) {
        return !entry.recipe.service?.some(([at, length]) => Math.abs(localZ - at) < length * .5 + 2.4);
      }
      return true;
    }

    function getMetrics() {
      const result = Array.from(active, ([index, { name, theme, kind, side, base, blocks, walls, compact, parking, continued, terminal }]) => ({
        index, name, theme, kind, side, base, visibleBlocks: blocks.filter(part => part.branch.visible).length,
        ...(walls.length ? { walls } : {}),
        ...(parking?.length ? { parking: parking.map(({ start, end, side, group }) => ({ start, end, side, visible: group.visible })) } : {}),
        ...(compact ? { snugLayout: true } : {}),
        ...(continued ? { lineSide: true } : {}),
        ...(terminal ? { terminal: true } : {}),
      }));
      if (opening?.first.visible || opening?.second.visible) {
        const { theme, earlyLane, firstExit, secondExit } = opening.descriptor;
        result.unshift({ index: -2, name: 'double-train-arrival', theme, earlyLane, firstExit, secondExit,
          visibleBlocks: Number(opening.first.visible) + Number(opening.second.visible) });
      }
      if (opening?.roof?.visible) {
        const { roof } = opening.descriptor;
        result.unshift({ index: -3, name: 'roof-loading-yard', theme: 'loading', side: -roof.lane, start: roof.ramp.start });
      }
      if (arrivalGate?.visible) result.push({ name: arrivalGate.name, start: arrivalGate.position.z });
      return result;
    }

    function getPoolMetrics() {
      return { templates: templates.size, placements: slots.reduce((total, slot) => total + slot.size, 0),
        active: active.size, parking: parkingPool.reduce((total, slot) => total + slot.size, 0) };
    }

    function getSightlineGroups() {
      const groups = [];
      if (opening?.compact) groups.push(opening.first, opening.second, opening.roof);
      for (const entry of active.values()) {
        if (!entry.compact) continue;
        groups.push(...entry.blocks.map(part => part.branch));
        for (const { band, tail } of entry.dressings ?? []) groups.push(band, tail);
        for (const { group } of entry.parking ?? []) groups.push(group);
      }
      return groups.filter(group => group?.visible);
    }

    function getGeometryBounds() {
      const bounds = new T.Box3();
      return getSightlineGroups().map(group => {
        bounds.setFromObject(group);
        return { name: group.name || group.parent?.name, min: bounds.min.toArray(), max: bounds.max.toArray() };
      });
    }

    return { update, allowsTree, getMetrics, getPoolMetrics, getSightlineGroups, getGeometryBounds };
  }

  window.LycheeV7PostCourseArt = { create };
})();
