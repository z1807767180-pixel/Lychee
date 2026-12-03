(function () {
  'use strict';

  const scriptRoot = new URL('../', document.currentScript.src);
  const editionRoot = new URL('.', document.currentScript.src);
  const artRoot = new URL('art/', scriptRoot);
  const nearTreeUrl = new URL('compare/assets/station-lychee-tree-near.glb', scriptRoot);
  const NEAR_TREE_DEPTH = 23;
  const NEAR_TREE_BUDGET = 3;
  let library;

  function loadThree() {
    if (window.THREE && window.THREE.REVISION === '160') return Promise.resolve(window.THREE);
    if (!library) {
      library = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = new URL('vendor/three-r160.min.js', scriptRoot).href;
        script.onload = () => {
          if (window.THREE && window.THREE.REVISION === '160') resolve(window.THREE);
          else reject(new Error('3D 渲染组件版本有误。'));
        };
        script.onerror = () => reject(new Error('3D 渲染组件加载失败。'));
        document.head.appendChild(script);
      }).catch((error) => {
        library = undefined;
        throw error;
      });
    }
    return library;
  }

  const palette = {
    gravel: '#b59a7c', grit: '#7e7760', clay: '#bc7654', mortar: '#96684e',
    sandstone: '#d1a683', cream: '#ffe4a7', beam: '#704c40', tile: '#355c59',
    darkTile: '#27484d', slate: '#314c52', ink: '#233743', glass: '#295b61',
    steel: '#675e56', rail: '#d9c6a9', timber: '#8b6350', timberLight: '#ae7f58',
    orchard: '#81975c', moss: '#6a834c', leaf: '#56774a', jade: '#427c70',
    paleLeaf: '#9baa57', fruit: '#db6d4d', softFruit: '#e38a60', warning: '#d05242',
    loadingTimber: '#a46723', loadingIron: '#2a4872', loadingTrim: '#174db8',
    gold: '#ee9b42', glint: '#ffd784', darkGold: '#ad532e', mint: '#a1dfb8'
  };
  const tramPaletteNames = ['sun', 'mint', 'berry', 'mango'];
  const tramSwatches = {
    // Each row keeps one art role. Columns follow tramPaletteNames.
    floor: ['#7e89f8','#9cddc8','#d4a5e9','#ffd180'],
    foundation: ['#a6b6ee','#b4e1d4','#e6c0e9','#ffe1a1'],
    shoulder: ['#9ac0ea','#83bfc1','#b9a2e1','#f5b897'],
    curb: ['#697fce','#5599a7','#9a77c5','#d58668'],
    curbLip: ['#abbaf2','#b4e4d9','#e8bced','#ffe4a2'],
    stripe: ['#ffd982','#ffe2ad','#fff0ba','#fff1b0'],
    slabSupport: ['#7584dc','#82c4b5','#bd94d6','#ebae68'],
    railWeb: ['#465993','#3e7488','#705a98','#686a96'],
    shelter: ['#1c98d3','#218eac','#6975c5','#eeb045'],
    shelterAlt: ['#f1a02c','#eb877f','#419fd7','#386ad2'],
    roofEdge: ['#6accf0','#70cddd','#ad9ff0','#ffe4a1'],
    roofEdgeAlt: ['#ffd46f','#ffbbbb','#91d6fb','#a1bafa'],
    stationWall: ['#8acdf0','#a4e3e2','#d2b3ed','#ffdfa0'],
    stationWallAlt: ['#ffcf72','#ffc0ab','#a2d9f4','#b3c9fa'],
    column: ['#288ac8','#388faa','#8370c4','#e39838'],
    columnAlt: ['#e7892e','#e2787e','#3997c5','#507bd8'],
    roofTrim: ['#2c58a9','#236e94','#6554a8','#a96745'],
    roofTrimAlt: ['#dc772f','#cc666d','#3b78b1','#2a55b7'],
    sky: ['#69b5ef','#67c1ef','#86b6ee','#6cb9f5'],
    horizon: ['#b4d8f7','#beeaf1','#e7cef2','#ffe9bd'],
    fog: ['#b4cff5','#c5e7e8','#dbc9ec','#f7ddb4'],
    fartherWarm: ['#e8bd9a','#e7bba9','#e9b9d7','#fad5ab'],
    fartherCool: ['#a8c5ed','#a0d4d9','#aebfe9','#b9cff0'],
    fartherRoof: ['#87b2df','#76b1c3','#a6a5dd','#9eb5e1'],
    fartherFar: ['#c3bce8','#bbdfcf','#d0b3e5','#efceae'],
    car: ['#058d9f','#147faa','#8a50c6','#2c62dd'],
    carAlt: ['#f48224','#ef7580','#2f9fd3','#48a76a'],
    carDark: ['#236278','#286180','#613c93','#33519f'],
    carDarkAlt: ['#a64d25','#ac4e67','#2e719e','#40794f'],
    carLight: ['#50bdc6','#54bdd5','#ac7bdd','#7298ed'],
    carLightAlt: ['#f6a04d','#fa9b9e','#68c3e8','#85ce8c'],
    bonnet: ['#61c2c7','#65c7da','#b686e5','#7c9eea'],
    bonnetAlt: ['#faae50','#ff9f9d','#61b8e3','#7dca83'],
    carRoof: ['#306eac','#306c9a','#694caa','#335caa'],
    carRoofAlt: ['#645f9d','#a85d7e','#4c86b8','#52775b'],
    deck: ['#9bafea','#a5d9c8','#d8b2eb','#ffd496'],
    deckLight: ['#acb8ed','#b6e7d4','#e6c2ef','#ffe1ac'],
    deckSide: ['#8a9cda','#8dc6bc','#c29edc','#eeb47d'],
  };
  const tramStationRoles = {
    '#4b805d':['#238fd0','shelter'], '#597e68':['#235f9a','roofTrim'], '#6f8c6c':['#50b6e3','roofEdge'],
    '#9db38b':['#8ad4ec','roofEdge'], '#507c69':['#267fac','column'], '#a6ba8d':['#90cde6','roofEdge'],
    '#a37649':['#e6902c','columnAlt'], '#ca965d':['#ed9c37','shelterAlt'], '#78533b':['#725c90','roofTrimAlt'],
    '#e4c591':['#efbc65','stationWallAlt'], '#b69f7a':['#9a9cde','curb'], '#e3c497':['#aeb6f0','curbLip'],
    '#c1a478':['#f0bf65','stationWallAlt'], '#8da28a':['#9bd8ed','stationWall'], '#638666':['#228fce','shelter'],
    '#b47754':['#e88c28','shelterAlt'], '#8f6748':['#557bbb','roofTrim'], '#cba87a':['#ffd980','stripe'],
    '#bb905e':['#e99933','columnAlt'], '#a57c51':['#d68035','roofTrimAlt'], '#b78f63':['#8790d6','curb'],
    '#d5b685':['#b9c3f1','curbLip'], '#958858':['#81a5d9','fartherCool'], '#779456':['#7ac2b6','fartherFar'],
  };

  const laneXs = [-2.5, 0, 2.5];
  // V11 distances use the reference framing expressed in its 2.3-unit lane spacing.
  const stationCameraScale = laneXs[2] / 2.3;
  const stationCameraHeight = 4 * stationCameraScale;
  const stationCameraFollow = 7.6 * stationCameraScale;
  const stationCameraLead = 13 * stationCameraScale;
  const stationCameraAimHeight = 1.55 * stationCameraScale;
  const loadingHall = { from: 12.8, to: 62, leftBays: [16.6, 24.2, 31.7, 40.3, 48.7, 54.4] };
  const entryTree = { x: -5.33, z: 22.9, height: 8.0, width: 6.26, length: 4.72 };
  const offscreenTree = { x: -6.31, z: 1.1, height: 6.73 };
  const orchardOffsets = [[17, 29.3], [7.2, 28.9], [12.1, 19.8], [4.4, 16.3, 31.5], [9.6, 25.8], [12.4, 23.7]];
  const stationPaint = { shed: 'shed', engine: 'engine', wagon: 'wagon', tree: 'tree', treeNear: 'tree', crate: 'crate' };
  const STATION_STEP_METRES = 1.46;
  const STATION_FRUIT_SCALE = .72;
  const RAIL_TIE_PHASE = [.09214,.25562,.41810,.57995,.74151,.90118];
  const stationKit = {
    tree: ['station-lychee-tree.glb', 10000], wall: ['station-plaster-wall.glb', 2800],
    crate: ['station-fruit-crate.glb', 3400], shoulder: ['station-stone-shoulder.glb', 2000],
    rail: ['station-rail-module.glb', 2600], hurdle: ['station-hurdle.glb', 2600],
    beam: ['station-hanging-beam.glb', 4300], coin: ['station-coin.glb', 2000],
    shield: ['station-shield-token.glb', 2600], attendant: ['station-attendant.glb', 16000],
  };
  const defaultStationKit = Object.keys(stationKit);
  const kitRequests = () => {
    const selected = new URLSearchParams(window.location.search).get('station-kit');
    return new Set(selected === null ? defaultStationKit : selected.split(','));
  };
  const TAU = Math.PI * 2;
  const isVehicle = (type) => type === 'parked' || type === 'moving';
  const capped = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));
  function eased(value) {
    const t = capped(value, 0, 1);
    return t * t * (3 - 2 * t);
  }

  async function create(canvas, endless = false, { edition = 8, presentationVersion = edition } = {}) {
    const T = endless ? await import('three') : await loadThree();
    const useStationArt = endless && document.body.dataset.stationArt === 'true';
    const warmTrack = useStationArt && edition >= 9;
    const expressDimensions = useStationArt && edition >= 12;
    const dressedStation = useStationArt && presentationVersion >= 15;
    const paintedStation = useStationArt && presentationVersion >= 17;
    const courseMode = document.body.dataset.courseMode;
    const marketCourse = courseMode === 'market-five' || courseMode === 'market-thirty';
    const chapterStation = paintedStation && (marketCourse || courseMode === 'station-sample');
    const visualOptions = new URLSearchParams(window.location.search);
    const sceneStyle = visualOptions.get('scene') || (marketCourse ? 'market' : null);
    const tramScene = chapterStation && sceneStyle === 'tram';
    const marketScene = chapterStation && sceneStyle === 'market';
    const customScene = tramScene || marketScene;
    const tramPaletteIndex = Math.max(0, tramPaletteNames.indexOf(visualOptions.get('palette')));
    const tramColor = role => tramSwatches[role][tramPaletteIndex];
    const fruitVisualScale = chapterStation ? .92 : paintedStation ? .80 : STATION_FRUIT_SCALE;
    const requestedKit = useStationArt ? kitRequests() : new Set();
    if (marketScene) {
      requestedKit.delete('rail');
      requestedKit.delete('shoulder');
    }
    const loadTexture = (filename, root=scriptRoot) => new T.TextureLoader()
      .loadAsync(new URL(`assets/${filename}`, root)).catch(() => null);
    const orchardPainting = 'station-orchard-distance.webp';
    const oldPainting = 'fruit-station-sky.webp';
    const environment = useStationArt && scriptRoot.protocol !== 'file:' ? Promise.all([
      customScene ? null : loadTexture(orchardPainting).then(async (orchard) => ({ orchard, fallback: orchard ? null : await loadTexture(oldPainting) })),
      customScene ? null : loadTexture('station-worn-stone.webp'),
      customScene ? null : new T.TextureLoader().loadAsync(new URL('crown-shadow.png', artRoot)).catch(() => null),
      paintedStation && !customScene ? Promise.all(['teal','orange'].map(tone=>loadTexture('painted-freight-'+tone+'.webp',editionRoot))) : null,
      paintedStation && !customScene ? loadTexture('painted-station-bed.webp',editionRoot) : null,
    ]) : null;
    const [modelPack, geometryTools, environmentArt] = await Promise.all([
      endless ? loadModels() : null,
      endless ? import(new URL('vendor/utils/BufferGeometryUtils.js', scriptRoot).href) : null,
      environment,
    ]);
    const [distancePainting, stoneTexture, crownMask, freightLivery, paintedBallast] = environmentArt || [];
    let renderer;
    try {
      renderer = new T.WebGLRenderer({ canvas, alpha: false, antialias: customScene || !endless, powerPreference: 'default' });
    } catch {
      throw new Error('此浏览器暂时无法开启 WebGL。');
    }
    const context = renderer.getContext();
    const antialias = context.getContextAttributes()?.antialias ?? false;
    const antialiasSamples = context.getParameter(context.SAMPLES);
    const debugRenderer = context.getExtension('WEBGL_debug_renderer_info');
    const backend = debugRenderer ? context.getParameter(debugRenderer.UNMASKED_RENDERER_WEBGL) : '';

    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.setClearColor(marketScene ? '#a2d7ef' : tramScene ? tramPaletteIndex ? tramColor('horizon') : '#9cd5f9' : '#52baf4');
    const scene = new T.Scene();
    scene.fog = new T.Fog(marketScene ? '#c9dfdc' : tramScene ? tramColor('fog') : useStationArt ? '#aebfa7' : '#d4d5ab',
      marketScene ? 37 : tramScene ? 38 : paintedStation ? 34 : useStationArt ? (edition >= 10 ? 51 : 64) : 40,
      marketScene ? 77 : tramScene ? 81 : paintedStation ? 75 : endless ? (edition >= 10 ? 108 : 114) : 142);
    const baseFov = useStationArt ? 49.8 : 53;
    const camera = new T.PerspectiveCamera(baseFov, 9 / 16, 0.18, 240);
    const stationFocus = { value: new T.Vector2() };
    const fill = new T.HemisphereLight(useStationArt ? '#e4f3ff' : '#fff3cf', useStationArt ? '#ebdbc8' : '#637c65', useStationArt ? 2.05 : 1.65);
    const sun = new T.DirectionalLight(useStationArt ? '#fff1dd' : '#ffdf9d', useStationArt ? 2.47 : 2.1);
    sun.position.set(useStationArt ? -31 : -28, useStationArt ? 19 : 32, useStationArt ? -24 : -45);
    scene.add(fill, sun);

    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();
    const batches = [];
    const stock = new Map();
    const scenery = new T.Group();
    const active = new Map();
    const obstaclePool = new Map();
    const approachingPaint = new Map();
    const freightDecks = new Map();
    let deckFinish, freightTrimFinish;
    const doorPaint = [];
    const rollingStock = new Map(), rollingGear = new Map();
    const shedGlaze = new Map();
    let obstaclePaint;
    const routeTiles = [];
    const stationSections = [];
    const stationSheds = [];
    const roadsideTrees = [];
    const railSections = [];
    let postCourse, marketArrival;
    const tileSpan = 36;
    let routeTileIndex;
    const dummy = new T.Object3D();
    const kitPlacement = new T.Object3D();
    const lookout = new T.Vector3();
    const shadowAnchors = Array.from({ length: 3 }, () => new T.Vector4(0, 0, 1, 0));
    const contactTexture = makeContactTexture();
    const orchardTexture = distancePainting?.orchard;
    const distanceUniforms = orchardTexture ? {
      painting: { value: orchardTexture }, horizon: { value: .72 }, width: { value: .70 },
      lateral: { value: 0 }, canvasSize: { value: new T.Vector2(1, 1) }, paintedDay: { value: paintedStation ? 1 : 0 },
    } : null;
    const distanceSampling = `uniform sampler2D painting; uniform float horizon, width, lateral, paintedDay;
      vec3 orchardAt(vec2 point) {
        vec2 view=vec2(.5+(point.x-.5)*width+lateral,clamp(.38+(point.y-horizon)*2.17,0.,1.));
        vec3 orchard=texture2D(painting,view).rgb;
        float luminance=dot(orchard,vec3(.26,.62,.12));
        vec3 distant=mix(vec3(luminance),orchard,${warmTrack ? '1.10' : '1.53'})
          *vec3(${warmTrack ? '.96,1.08,1.12' : '.83,1.22,1.25'});
        ${warmTrack ? 'distant = mix(distant,vec3(.35,.47,.51),.18);' : ''}
        float skySurface=smoothstep(.51,.75,view.y)*smoothstep(.018,.108,orchard.b-orchard.r);
        vec3 blue=mix(vec3(${warmTrack ? '.11,.46,.84' : '.018,.44,.92'}),
          vec3(${warmTrack ? '.055,.32,.72' : '.008,.195,.87'}),smoothstep(.57,.98,view.y));
        float cloud=smoothstep(.53,.84,luminance);
        vec3 landscape=mix(mix(distant,blue,skySurface*.94),pow(orchard,vec3(.77)),cloud*.83);
        vec3 daylight=mix(landscape*vec3(1.10,1.09,1.02)+vec3(.025,.032,.021),
          mix(vec3(.40,.69,.85),vec3(.26,.59,.80),smoothstep(.57,.97,view.y)),skySurface*.89*(1.-cloud));
        vec3 paintedDistance=mix(landscape,daylight,paintedDay);
        ${chapterStation ? 'paintedDistance = mix(paintedDistance, vec3(.42,.55,.55), .33*(1.-skySurface*.77));' : ''}
        return clamp(paintedDistance,0.,1.);
      }`;

    async function loadModels() {
      const { GLTFLoader } = await import(new URL('vendor/loaders/GLTFLoader.js', scriptRoot).href);
      const loader = new GLTFLoader();
      const files = { hero: 'lychee-runner-play.glb' };
      if (useStationArt) Object.assign(files, {
        engine: 'station-arrival-engine.glb', wagon: 'station-roof-wagon.glb', shed: 'station-loading-shed.glb',
        ramp: 'station-loading-ramp.glb',
      });
      const load = filename => loader.loadAsync(new URL(`assets/${filename}`, scriptRoot).href);
      const textures = new Map();
      async function painted(name, model) {
        const paint = stationPaint[name];
        if (!paint) return model;
        if (!textures.has(paint)) {
          textures.set(paint, new T.TextureLoader().loadAsync(new URL(`assets/express-${paint}.webp`, editionRoot).href)
            .catch(error => { console.warn(`果运站 ${name} 保留原底色`, error.message); return null; }));
        }
        const nextMap = await textures.get(paint);
        if (!nextMap) return model;
        const changed = new Set();
        model.scene.traverse(mesh => {
          const material = mesh.material;
          if (!mesh.isMesh || !material?.map || changed.has(material)) return;
          const original = material.map;
          nextMap.flipY = original.flipY;
          nextMap.colorSpace = original.colorSpace;
          nextMap.wrapS = original.wrapS;
          nextMap.wrapT = original.wrapT;
          nextMap.minFilter = original.minFilter;
          nextMap.magFilter = original.magFilter;
          nextMap.generateMipmaps = original.generateMipmaps;
          nextMap.anisotropy = original.anisotropy;
          nextMap.channel = original.channel;
          material.map = nextMap;
          if (warmTrack && (name === 'engine' || name === 'wagon')) {
            material.roughness = Math.max(.72, material.roughness);
            material.metalness *= .54;
            const teal = new T.Color('#2a8fae').toArray().join(',');
            material.onBeforeCompile = shader => {
              shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
                #include <map_fragment>
                vec3 paint = diffuseColor.rgb;
                float value = dot(paint,vec3(.25,.62,.13));
                float bluePanel = smoothstep(.026,.20,paint.b-paint.r) * smoothstep(.01,.13,value);
                float lightPanel = smoothstep(.43,.66,value) * (1.0-bluePanel);
                diffuseColor.rgb = mix(paint,vec3(${teal}) * (.71 + value*.83),bluePanel*.38);
                diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.81,.71,.53) * (.74+value*.42),lightPanel*.14);
              `);
            };
          }
          changed.add(material);
          original.dispose();
        });
        nextMap.needsUpdate = true;
        return model;
      }
      const humanAsset = courseMode === 'market-thirty' ? 'orchard-human-courier-hands-v2.glb'
        : marketCourse ? 'orchard-human-courier-hands.glb' : 'orchard-human-courier.glb';
      const heroAsset = edition >= 13 ? humanAsset : 'lychee-runner-play.glb';
      const main = Object.entries(files).map(async ([name, filename]) => {
        const model = name === 'hero'
          ? await loader.loadAsync(new URL('assets/' + heroAsset, editionRoot).href)
          : await load(filename);
        return [name, await painted(name, model)];
      });
      const options = Object.entries(stationKit).filter(([name]) => requestedKit.has(name))
        .map(async ([name, [filename, budget]]) => {
          try {
            const model = prepareKitPart(name, await painted(name, await load(filename)), budget);
            return [`kit:${name}`, model];
          } catch (error) {
            console.warn(`果运站 ${name} 使用现有外观`, error.message);
            return [`kit:${name}`, null];
          }
        });
      if (useStationArt && window.LycheePowerupArt) {
        await window.LycheePowerupArt.ready;
        if (edition >= 13) {
          options.push(loader.loadAsync(new URL('assets/orchard-lychee.glb',editionRoot).href)
            .then(model=>['fruit',model]));
        }
        for (const [name,filename] of Object.entries(window.LycheePowerupArt.required)) {
          options.push(loader.loadAsync(new URL('assets/'+filename,editionRoot).href).then(model => [name,model]));
        }
        for (const [name,filename] of [['wind','wind-intake.glb'],['pauldron','shell-pauldron.glb']]) {
          options.push(loader.loadAsync(new URL('assets/'+filename,editionRoot).href)
            .then(model => [name,model]).catch(error => {
              console.warn('果运道具使用基础外观',filename,error.message);
              return [name,null];
            }));
        }
      }
      if (!marketScene && requestedKit.has('tree')) {
        options.push(loader.loadAsync(nearTreeUrl.href)
          .then(async model => ['kit:treeNear', prepareKitPart('treeNear', await painted('treeNear', model), 30000)])
          .catch(error => {
            console.warn('近景荔枝树沿用标准模型', error.message);
            return ['kit:treeNear', null];
          }));
      }
      return Object.fromEntries((await Promise.all([...main, ...options])).filter(([, model]) => model));
    }

    function prepareKitPart(name, model, budget) {
      const { scene: root } = model;
      root.updateMatrixWorld(true);
      const pieces = [];
      let faces = 0;
      let skinned = false;
      root.traverse(node => {
        if (!node.isMesh) return;
        const { geometry, material } = node;
        faces += (geometry.index?.count || geometry.attributes.position.count) / 3;
        skinned ||= node.isSkinnedMesh;
        pieces.push({ geometry, material, matrix: node.matrixWorld.clone() });
      });
      const bounds = new T.Box3().setFromObject(root, true);
      const { min, max } = bounds;
      const finite = [...min.toArray(), ...max.toArray()].every(Number.isFinite);
      if (!finite || !faces || faces > budget || pieces.length > 2) {
        throw new Error(`网格预算 ${faces}/${budget} 三角面，${pieces.length} 个绘制部件`);
      }
      if (name === 'attendant') {
        const run = model.animations.find(clip => /(^|[ _])(run|jog)([ _]|$)/i.test(clip.name));
        if (!skinned || !run) throw new Error('缺少站姿网格或跑步动画');
        return { ...model, run, bounds };
      }
      const toeRoom = name === 'beam' || name === 'hurdle' ? .067 : .04;
      const unit = Math.abs(min.x + .5) <= .04 && Math.abs(max.x - .5) <= .04
        && Math.abs(min.y) <= .035 && Math.abs(max.y - 1) <= .05 && Math.abs(min.z) <= toeRoom && Math.abs(max.z - 1) <= toeRoom;
      if (skinned || !unit) throw new Error('静态网格归一边界不合');
      const part = { ...model, pieces, bounds };
      if (name === 'beam') part.underside = measureBeamClearance(root);
      if (name === 'hurdle' && edition >= 10) {
        for (const material of new Set(pieces.map(piece=>piece.material))) {
          if (!material.isMeshStandardMaterial) continue;
          material.roughness=Math.max(.78,material.roughness);
          material.metalness*=.52;
          material.onBeforeCompile=shader=>{
            shader.vertexShader=shader.vertexShader
              .replace('#include <common>','#include <common>\nvarying float obstacleHeight;')
              .replace('#include <begin_vertex>',`
                #include <begin_vertex>
                obstacleHeight=(modelMatrix*vec4(transformed,1.)).y;
              `);
            shader.fragmentShader=shader.fragmentShader
              .replace('#include <common>','#include <common>\nvarying float obstacleHeight;')
              .replace('#include <map_fragment>',`
                #include <map_fragment>
                float warningPaint=smoothstep(.07,.22,diffuseColor.r-diffuseColor.b);
                float ivoryMark=smoothstep(.49,.72,diffuseColor.b);
                diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.46,.078,.037),warningPaint*(1.-ivoryMark)*.72);
                float foot=1.-smoothstep(.105,.23,obstacleHeight);
                diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.105,.072,.078),foot*.75);
              `);
          };
        }
      }
      if (name === 'rail') {
        part.gauge = measureRailGauge(root);
        for (const material of new Set(pieces.map(piece => piece.material))) {
          if (!material.isMeshStandardMaterial) continue;
          material.color.set('#dce9f7');
          material.roughness *= .86;
        }
      }
      if (name === 'coin' || name === 'shield') {
        for (const material of new Set(pieces.map(piece => piece.material))) {
          if (!material.isMeshStandardMaterial) continue;
          const coin = name === 'coin';
          material.metalness *= coin ? .64 : .80;
          material.emissiveMap = material.map;
          material.emissive.set(coin ? '#fff0b6' : '#bdffe4');
          material.emissiveIntensity = coin ? .50 : .25;
        }
      }
      if (name === 'tree' || name === 'treeNear') {
        for (const material of new Set(pieces.map(piece => piece.material))) {
          if (!material.isMeshStandardMaterial) continue;
          material.metalness = 0;
          material.color.multiplyScalar(1.10);
          material.emissiveMap = material.map;
          material.emissive.set('#fff1d3');
          material.emissiveIntensity = .057;
          material.onBeforeCompile = shader => {
            shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
              vec3 leafSource = diffuseColor.rgb;
              float greenLeaf = smoothstep(.005,.05,leafSource.g-leafSource.b) * (1.0-smoothstep(.008,.10,leafSource.r-leafSource.g));
              diffuseColor.rgb = mix(leafSource,leafSource*vec3(.69,1.23,.96)+vec3(.000,.011,.006),greenLeaf);
            `);
          };
        }
      }
      return part;
    }

    function kitPart(name) { return modelPack?.[`kit:${name}`]; }

    function makeVerticalProbe(root, direction) {
      const origin = new T.Vector3();
      const ray = new T.Raycaster(origin, new T.Vector3(0, direction, 0));
      return (x, z) => {
        ray.ray.origin.set(x, direction > 0 ? -.08 : 1.08, z);
        return ray.intersectObject(root, true)[0]?.point.y;
      };
    }

    function measureBeamClearance(root) {
      const below = makeVerticalProbe(root, 1);
      const edges = [-.23, 0, .23].map(x => Math.min(...[.12, .31, .50, .69, .88]
        .map(z => below(x, z)).filter(Number.isFinite)));
      const underside = Math.min(...edges);
      if (underside < .34 || underside > .76 || Math.max(...edges) - underside > .075) {
        throw new Error('中央横梁底沿或两侧通行净空不一致');
      }
      return underside;
    }

    function measureRailGauge(root) {
      const above = makeVerticalProbe(root, -1);
      const profiles = [.012, .48, .988].map(z => {
        const sample = Array.from({ length: 99 }, (_, index) => {
          const x = (index - 49) / 100;
          return [x, above(x, z) || 0];
        });
        return [-1, 1].map(side => {
          const outer = sample.filter(([x]) => x * side > .25 && x * side < .47);
          const peak = Math.max(...outer.map(([, y]) => y));
          const cap = outer.filter(([, y]) => y >= peak - .037);
          const center = cap.reduce((sum, [x]) => sum + x, 0) / cap.length;
          if (peak < .73 || cap.at(-1)[0] - cap[0][0] > .079) throw new Error('钢轨端面缺失或端部没有窄顶');
          return { center, peak };
        });
      });
      const [left, right] = profiles[1];
      const span = right.center - left.center;
      if (span < .60 || span > .87 || profiles.some(profile => profile.some((rail, index) =>
        Math.abs(rail.center - profiles[1][index].center) > .022 || Math.abs(rail.peak - profiles[1][index].peak) > .10))) {
        throw new Error('三处截面的轨距或顶面不连续');
      }
      return { span, offset: (left.center + right.center) * .5, top: (left.peak + right.peak) * .5 };
    }

    function queueKit(slots, name, x, y, z, width, height, length, yaw = 0) {
      if (!kitPart(name)) return false;
      kitPlacement.position.set(x - Math.sin(yaw) * length * .5, y, z - Math.cos(yaw) * length * .5);
      kitPlacement.scale.set(width, height, length);
      kitPlacement.rotation.set(0, yaw, 0);
      kitPlacement.updateMatrix();
      if (!slots.has(name)) slots.set(name, []);
      slots.get(name).push(kitPlacement.matrix.clone());
      return true;
    }

    function batchKit(slots, parent) {
      const matrix = new T.Matrix4();
      for (const [name, transforms] of slots) {
        for (const piece of kitPart(name).pieces) {
          const instances = new T.InstancedMesh(piece.geometry, piece.material, transforms.length);
          for (const [index, transform] of transforms.entries()) {
            instances.setMatrixAt(index, matrix.multiplyMatrices(transform, piece.matrix));
          }
          instances.computeBoundingSphere();
          parent.add(instances);
          batches.push(instances);
        }
      }
    }

    function tracked(set, item) {
      set.add(item);
      return item;
    }

    function trackImported(root) {
      root.traverse((node) => {
        if (!node.isMesh) return;
        tracked(geometries, node.geometry);
        for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
          tracked(materials, material);
          for (const property of Object.values(material)) if (property?.isTexture) tracked(textures, property);
        }
      });
    }

    function placeStationModel(parent, model, x, y, z, width, height, length, yaw = 0) {
      if (paintedStation && (model === 'engine' || model === 'wagon'))
        return placeOrchardCar(parent,model==='engine',Number(x<0),x,y,z,width,height,length,yaw);
      const instance = modelPack[model].scene.clone(true);
      instance.position.set(x, y, z);
      instance.scale.set(width, height, length);
      instance.rotation.y = yaw;
      parent.add(instance);
      return instance;
    }

    if (modelPack) for (const model of Object.values(modelPack)) trackImported(model.scene);
    const flightFruitContrast = { value: 0 };
    if (paintedStation) {
      const treeFinish = new Set(['tree', 'treeNear'].flatMap(name =>
        (kitPart(name)?.pieces ?? []).map(piece => piece.material)));
      for (const material of treeFinish) {
        const baseCompile = material.onBeforeCompile;
        material.onBeforeCompile = function (shader, device) {
          baseCompile.call(this, shader, device);
          shader.uniforms.flightFruitContrast = flightFruitContrast;
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform float flightFruitContrast;')
            .replace('#include <color_fragment>', `#include <color_fragment>
              vec3 orchardColor = diffuseColor.rgb;
              float orchardRed = smoothstep(.025,.22,orchardColor.r-orchardColor.g);
              float orchardLight = dot(orchardColor,vec3(.299,.587,.114));
              diffuseColor.rgb = mix(orchardColor,vec3(orchardLight)*vec3(.87,.94,.74),
                orchardRed * max(flightFruitContrast * .77,${chapterStation ? '.48' : '0.'}));`);
        };
        material.customProgramCacheKey = () => 'orchard-decorative-fruit-flight';
      }
    }
    if (useStationArt) {
      const railPart = kitPart('rail');
      if (railPart) for (const material of new Set(railPart.pieces.map(piece => piece.material))) {
        if (!material.isMeshStandardMaterial) continue;
        if (warmTrack) {
          material.color.set('#faf0d9');
          material.roughness = Math.max(.84, material.roughness);
          material.metalness *= .52;
          material.normalScale.multiplyScalar(.40);
          const amber = new T.Color('#a36d50').toArray().join(',');
          const steel = new T.Color('#a1a39d').toArray().join(',');
          material.onBeforeCompile = shader => {
            shader.vertexShader = shader.vertexShader
              .replace('#include <common>', '#include <common>\nvarying float railHeight;')
              .replace('#include <begin_vertex>', `
                #include <begin_vertex>
                vec4 railPoint = vec4(transformed,1.0);
                #ifdef USE_INSTANCING
                  railPoint = instanceMatrix * railPoint;
                #endif
                railHeight = (modelMatrix * railPoint).y;
              `);
            shader.fragmentShader = shader.fragmentShader
              .replace('#include <common>', '#include <common>\nvarying float railHeight;')
              .replace('#include <map_fragment>', `
                #include <map_fragment>
                float railHead = smoothstep(.11,.142,railHeight);
                float woodMix = smoothstep(.012,.14,diffuseColor.r-diffuseColor.b) * (1.0-railHead);
                diffuseColor.rgb = mix(diffuseColor.rgb,vec3(${amber}),woodMix*.69);
                diffuseColor.rgb = mix(diffuseColor.rgb,vec3(${steel}),railHead*.56);
            `);
          };
        }
        addFruitStationShade(material, .88);
        const railAnisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
        for (const map of new Set([material.map, material.normalMap, material.roughnessMap, material.metalnessMap])) {
          if (!map) continue;
          map.anisotropy = railAnisotropy;
          map.needsUpdate = true;
        }
      }
      canvas.dataset.stationArt = 'engine,wagon,shed,ramp';
      canvas.dataset.stationKit = Object.keys(stationKit).filter(kitPart).join(',');
    }

    function mat(color, mode = 'lit') {
      const resolved = palette[color] || color;
      const key = `${mode}/${resolved}`;
      if (!stock.has(key)) {
        const base = { color: resolved };
        const value = mode === 'lit' ? new T.MeshLambertMaterial(base) : new T.MeshBasicMaterial(base);
        stock.set(key, tracked(materials, value));
      }
      return stock.get(key);
    }

    function shape(type) {
      const key = `shape/${type}`;
      if (!stock.has(key)) {
        const definitions = {
          box: () => new T.BoxGeometry(),
          ball: () => new T.SphereGeometry(1, 11, 7),
          rock: () => new T.IcosahedronGeometry(1, 0),
          crown: () => new T.IcosahedronGeometry(1, 1),
          wheel: () => new T.CylinderGeometry(1, 1, 1, 10),
          bough: () => new T.CylinderGeometry(.51, 1, 1, 8),
          coin: () => new T.CylinderGeometry(1, 1, 1, 18),
          ring: () => new T.TorusGeometry(1, .12, 5, 20),
          plane: () => new T.PlaneGeometry(),
          chevron: () => makeChevronGeometry(),
          medal: makeMedalGeometry,
          ramp: makeRampGeometry,
          star: makeStarGeometry,
          leafBlade: makeLeafBlade
        };
        stock.set(key, tracked(geometries, definitions[type]()));
      }
      return stock.get(key);
    }

    function form(parent, kind, color, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, mode) {
      const mesh = new T.Mesh(shape(kind), color.isMaterial ? color : mat(color, mode));
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, sz);
      mesh.rotation.set(rx, ry, rz);
      parent.add(mesh);
      return mesh;
    }

    function box(parent, color, x, y, z, width, height, length, rx, ry, rz) {
      return form(parent, 'box', color, x, y, z, width, height, length, rx, ry, rz);
    }

    function seed(index) {
      const wave = Math.sin(index * 115.31 + 12.79) * 13758.779;
      return wave - Math.floor(wave);
    }

    function makeLeafBlade() {
      const geometry = new T.BufferGeometry();
      const points = [];
      const index = [];
      for (const [row, width] of [.035, .74, 1, .93, .53, .015].entries()) {
        const t = row / 5;
        const fall = -.32 * t * t;
        points.push(-width * .5, fall - width * .10, t, 0, fall + width * .16, t, width * .5, fall - width * .10, t);
        if (!row) continue;
        const from = (row - 1) * 3;
        index.push(from, from + 3, from + 1, from + 1, from + 3, from + 4,
          from + 1, from + 4, from + 2, from + 2, from + 4, from + 5);
      }
      geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
      geometry.setIndex([...index, ...index.slice().reverse()]);
      // Keep front and underside normals independent where the curled leaf crosses the light.
      const surface = geometry.toNonIndexed();
      surface.computeVertexNormals();
      geometry.dispose();
      return surface;
    }

    function makeRampGeometry() {
      const geometry = new T.BufferGeometry();
      // Unit wedge. The walkable slope goes from y=0 at z=0 to y=1 at z=1.
      geometry.setAttribute('position', new T.Float32BufferAttribute([
        -.5, 0, 0, -.5, 1, 1, .5, 0, 0,
        .5, 0, 0, -.5, 1, 1, .5, 1, 1,
        -.5, 0, 0, -.5, 0, 1, -.5, 1, 1,
        .5, 0, 0, .5, 1, 1, .5, 0, 1,
        -.5, 0, 1, .5, 1, 1, -.5, 1, 1,
        -.5, 0, 1, .5, 0, 1, .5, 1, 1
      ], 3));
      geometry.computeVertexNormals();
      return geometry;
    }

    function makeChevronGeometry() {
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.Float32BufferAttribute([
        -.5, 0, -.1, 0, 0, .5, -.3, 0, -.35,
        -.3, 0, -.35, 0, 0, .5, 0, 0, .13,
        0, 0, .13, 0, 0, .5, .5, 0, -.1,
        0, 0, .13, .5, 0, -.1, .3, 0, -.35,
      ], 3));
      geometry.computeVertexNormals();
      return geometry;
    }

    function makeMedalGeometry() {
      const profile = new T.Shape();
      profile.moveTo(-.68, .66);
      profile.lineTo(.68, .66);
      profile.lineTo(.63, -.10);
      profile.quadraticCurveTo(.57, -.54, 0, -.85);
      profile.quadraticCurveTo(-.57, -.54, -.63, -.10);
      profile.closePath();
      return new T.ExtrudeGeometry(profile, {
        depth: .18, bevelEnabled: true, bevelSegments: 1, bevelSize: .09, bevelThickness: .08, curveSegments: 4
      });
    }

    function makeStarGeometry() {
      const star = new T.Shape();
      for (let vertex = 0; vertex <= 10; vertex += 1) {
        const radius = vertex % 2 ? .42 : 1;
        const angle = Math.PI / 2 + vertex * Math.PI / 5;
        const x = radius * Math.cos(angle);
        const y = radius * Math.sin(angle);
        if (vertex === 0) star.moveTo(x, y);
        else star.lineTo(x, y);
      }
      return new T.ShapeGeometry(star);
    }

    function makeContactTexture() {
      const art = document.createElement('canvas');
      art.width = 64;
      art.height = 64;
      const ctx = art.getContext('2d');
      const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      const color = marketScene ? '60,72,125' : tramScene ? '35,53,119' : useStationArt ? '49,38,34' : '26,31,24';
      glow.addColorStop(0, `rgba(${color},${useStationArt ? .54 : .52})`);
      glow.addColorStop(useStationArt ? .45 : .5, `rgba(${color},${useStationArt ? .28 : .24})`);
      glow.addColorStop(1, `rgba(${color},0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 64, 64);
      const texture = tracked(textures, new T.CanvasTexture(art));
      if (useStationArt) texture.colorSpace = T.SRGBColorSpace;
      return texture;
    }

    function yardMaterial() {
      if (warmTrack) return landscapeMaterial({ color: '#d4af7d' });
      if (stoneTexture) return configureYardSurface(stoneTexture, true);
      const art = document.createElement('canvas');
      const size = 256;
      art.width = art.height = size;
      const ctx = art.getContext('2d');
      ctx.fillStyle = '#81705b';
      ctx.fillRect(0, 0, size, size);
      const stones = ['#ac9778', '#b4a080', '#a39174', '#bdac8d', '#a99172', '#a0886b'];
      const cell = 32;
      for (let row = 0; row < 8; row += 1) {
        for (let column = -1; column <= 8; column += 1) {
          const x = column * cell + (row % 2 ? 16 : 0);
          const y = row * cell;
          const index = row * 8 + (column + 8) % 8;
          ctx.fillStyle = stones[Math.floor(seed(index + 109) * stones.length)];
          ctx.beginPath();
          ctx.roundRect(x + .8, y + .8, 30.4, 30.4, 3 + seed(index) * 3);
          ctx.fill();
          ctx.fillStyle = 'rgba(241,219,170,.17)';
          ctx.fillRect(x + 3, y + 1, 25, 1);
          ctx.fillStyle = 'rgba(59,42,30,.17)';
          ctx.fillRect(x + 2, y + 29, 28, 2);
        }
      }
      for (let index = 0; index < 1700; index += 1) {
        ctx.fillStyle = index % 3 ? 'rgba(48,38,35,.09)' : 'rgba(254,231,187,.22)';
        ctx.fillRect(seed(index * 3 + 1) * size, seed(index * 3 + 2) * size, .65 + seed(index * 3 + 3) * 1.9, 1);
      }
      return configureYardSurface(new T.CanvasTexture(art));
    }

    function configureYardSurface(texture, photographed = false) {
      tracked(textures, texture);
      texture.colorSpace = T.SRGBColorSpace;
      texture.wrapS = texture.wrapT = photographed ? T.MirroredRepeatWrapping : T.RepeatWrapping;
      texture.repeat.set(2.1, 8); // Eight repeats per 36 m section land on mirrored texture boundaries.
      texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      return landscapeMaterial({ map: texture, color: '#fff0e4' });
    }

    function railShadowMaterial(includeTies) {
      const art = document.createElement('canvas');
      art.width = 256;
      art.height = 128;
      const ctx = art.getContext('2d');
      const pixelsPerMeter = art.width / 8.68;
      for (const lane of laneXs) {
        const center = art.width * .5 + lane * pixelsPerMeter;
        for (const offset of [-.59, .59]) {
          const rail = center + (offset + .065) * pixelsPerMeter;
          const shade = ctx.createLinearGradient(rail - 3, 0, rail + 7, 0);
          shade.addColorStop(0, 'rgba(58,34,22,0)');
          shade.addColorStop(.36, 'rgba(58,34,22,.34)');
          shade.addColorStop(1, 'rgba(58,34,22,0)');
          ctx.fillStyle = shade;
          ctx.fillRect(rail - 3, 0, 10, art.height);
        }
        for (let tie = 0; includeTies && tie < 5; tie += 1) {
          const line = (tie + .5) * art.height / 5 + 2;
          const shade = ctx.createLinearGradient(0, line - 5, 0, line + 10);
          shade.addColorStop(0, 'rgba(58,34,22,0)');
          shade.addColorStop(.38, 'rgba(58,34,22,.30)');
          shade.addColorStop(1, 'rgba(58,34,22,0)');
          ctx.fillStyle = shade;
          ctx.fillRect(center - 27, line - 5, 59, 15);
        }
      }
      const map = tracked(textures, new T.CanvasTexture(art));
      map.colorSpace = T.SRGBColorSpace;
      map.wrapT = T.RepeatWrapping;
      map.repeat.y = 10;
      return tracked(materials, new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
    }

    function landscapeMaterial(options) {
      const material = tracked(materials, new T.MeshLambertMaterial(options));
      if (distanceUniforms) material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, distanceUniforms);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n${distanceSampling}\nuniform vec2 canvasSize;`)
          .replace('#include <fog_fragment>', `
            float orchardFog=smoothstep(fogNear,fogFar,vFogDepth);
            vec3 orchardColor=linearToOutputTexel(vec4(orchardAt(gl_FragCoord.xy/canvasSize),1.)).rgb;
            gl_FragColor.rgb=mix(gl_FragColor.rgb,orchardColor,orchardFog);
          `);
      };
      addFruitStationShade(material, 1.13, true);
      return material;
    }

    function tramSlabMaterial() {
      const material = tracked(materials, new T.MeshLambertMaterial({ color:tramColor('floor') }));
      material.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec2 slabWorld;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nslabWorld=(modelMatrix*vec4(transformed,1.)).xz;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec2 slabWorld;')
          .replace('#include <color_fragment>', `#include <color_fragment>
            vec2 grid=slabWorld/vec2(1.66,1.44);
            grid.x+=mod(floor(grid.y),2.)*.5;
            vec2 p=fract(grid), tile=floor(grid);
            vec2 edge=min(p,1.-p);
            vec2 pixel=fwidth(slabWorld/vec2(1.66,1.44));
            float seams=max((1.-smoothstep(.004,.010+pixel.x,edge.x)),(1.-smoothstep(.004,.010+pixel.y,edge.y)));
            float farFade=1.-smoothstep(.05,.15,max(pixel.x,pixel.y));
            float block=(fract(sin(dot(tile,vec2(25.61,73.15)))*31216.153)-.5)*.034;
            float grain=sin(slabWorld.x*1.51+slabWorld.y*.95)*cos(slabWorld.y*.48-slabWorld.x)*.009;
            diffuseColor.rgb*=1.+grain+block*farFade;
            float verge=smoothstep(3.10,4.24,abs(slabWorld.x));
            diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.80,.84,1.04),verge*.62);
            diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.68,.77,.97),seams*farFade*.55);`);
      };
      material.customProgramCacheKey = () => 'tram-slabs-world';
      return material;
    }

    function marketPavement() {
      const material = tracked(materials, new T.MeshLambertMaterial({ color:'#ecd6ae' }));
      material.onBeforeCompile = shader => {
        shader.uniforms.marketBrick = { value:new T.Color('#d89c78') };
        shader.uniforms.marketShade = { value:new T.Color('#779ec8') };
        shader.uniforms.marketDivider = { value:new T.Color('#3e8b88') };
        shader.uniforms.marketDividerEdge = { value:new T.Color('#89b7ad') };
        shader.uniforms.marketLaneBoundaries = { value:new T.Vector2(
          (laneXs[0] + laneXs[1]) / 2, (laneXs[1] + laneXs[2]) / 2
        ) };
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec2 courtWorld;')
          .replace('#include <project_vertex>', '#include <project_vertex>\ncourtWorld=(modelMatrix*vec4(transformed,1.)).xz;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>
            varying vec2 courtWorld;
            uniform vec3 marketBrick, marketShade, marketDivider, marketDividerEdge;
            uniform vec2 marketLaneBoundaries;
            vec2 courseSlab(vec2 point, vec2 dimensions) {
              vec2 grid=point/dimensions;
              grid.x+=mod(floor(grid.y),2.)*.5;
              vec2 p=fract(grid);
              vec2 edge=min(p,1.-p);
              vec2 resolution=fwidth(point/dimensions);
              vec2 seam=1.-smoothstep(vec2(.004),vec2(.014)+resolution,edge);
              float farFade=1.-smoothstep(.047,.16,max(resolution.x,resolution.y));
              float wash=fract(sin(dot(floor(grid),vec2(18.42,41.53)))*25295.41);
              return vec2(max(seam.x,seam.y)*farFade,(wash-.5)*farFade);
            }`)
          .replace('#include <color_fragment>', `#include <color_fragment>
            float apron=smoothstep(3.75,4.20,abs(courtWorld.x));
            vec2 stone=courseSlab(courtWorld,vec2(1.63,1.25));
            vec2 brick=courseSlab(courtWorld+vec2(.03,.09),vec2(.55,.31));
            vec2 pattern=mix(stone,brick,apron);
            float paint=sin(courtWorld.x*1.62+courtWorld.y*.88)*sin(courtWorld.y*.72-courtWorld.x*.43);
            diffuseColor.rgb=mix(diffuseColor.rgb,marketBrick,apron*.74);
            diffuseColor.rgb*=1.+pattern.y*.105+paint*.026;
            diffuseColor.rgb*=1.-pattern.x*.18;
            vec2 breeze=vec2(courtWorld.x-courtWorld.y*.36,courtWorld.y+courtWorld.x*.24);
            float edgeLight=smoothstep(.50,4.15,abs(courtWorld.x));
            float quarters=sin(breeze.y*.40+cos(breeze.x*.36))+sin(breeze.x*.96+breeze.y*.37)*.41;
            float covered=smoothstep(.07,.99,quarters)*edgeLight;
            diffuseColor.rgb=mix(diffuseColor.rgb,marketShade,covered*.61);
            vec2 laneOffset=abs(vec2(courtWorld.x)-marketLaneBoundaries);
            float dividerDistance=min(laneOffset.x,laneOffset.y);
            float dividerAA=clamp(fwidth(courtWorld.x)*.55,.004,.23);
            float dividerCore=1.-smoothstep(.132-dividerAA,.132+dividerAA,dividerDistance);
            float dividerRim=1.-smoothstep(.200-dividerAA,.200+dividerAA,dividerDistance);
            vec2 inset=courseSlab(vec2(.13,courtWorld.y),vec2(.43,1.17));
            vec3 ceramic=marketDivider*(1.+inset.y*.12-inset.x*.055);
            ceramic=mix(ceramic,marketShade,covered*.14);
            diffuseColor.rgb=mix(diffuseColor.rgb,marketDividerEdge,dividerRim*.82);
            diffuseColor.rgb=mix(diffuseColor.rgb,ceramic,dividerCore*.95);`);
      };
      material.customProgramCacheKey = () => 'market-masonry-world';
      return material;
    }

    function distantRailMaterial() {
      const material = landscapeMaterial({ vertexColors: true });
      const compile = material.onBeforeCompile;
      const cacheKey = material.customProgramCacheKey();
      const ballast = new T.Color('#c6a475');
      material.onBeforeCompile = shader => {
        compile.call(material, shader);
        shader.uniforms.stationFocus = stationFocus;
        shader.uniforms.distantBallast = { value: ballast };
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying float railWorldZ;')
          .replace('#include <begin_vertex>', `
            #include <begin_vertex>
            railWorldZ = (modelMatrix * vec4(transformed, 1.0)).z;
          `);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>
            uniform vec2 stationFocus;
            uniform vec3 distantBallast;
            varying float railWorldZ;
          `)
          .replace('#include <opaque_fragment>', `
            float depthFade = stationFocus.x * smoothstep(44.0, 73.0, railWorldZ - stationFocus.y);
            outgoingLight = mix(outgoingLight, distantBallast, .52 * depthFade);
            #include <opaque_fragment>
          `);
      };
      material.customProgramCacheKey = () => `${cacheKey}/rail-depth`;
      return material;
    }

    function addFruitStationShade(material, strength, paving = false) {
      if (!crownMask) return;
      const compile = material.onBeforeCompile;
      material.onBeforeCompile = shader => {
        compile.call(material, shader);
        shader.uniforms.fruitShadow = { value: crownMask };
        shader.uniforms.fruitShadowAnchors = { value: shadowAnchors };
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec2 fruitGround;')
          .replace('#include <project_vertex>', `
            vec4 fruitPoint = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              fruitPoint = instanceMatrix * fruitPoint;
            #endif
            fruitGround = (modelMatrix * fruitPoint).xz;
            #include <project_vertex>
          `);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>
            uniform sampler2D fruitShadow;
            uniform vec4 fruitShadowAnchors[3];
            varying vec2 fruitGround;
          `)
          .replace('#include <color_fragment>', `#include <color_fragment>
            float fruitShade = 0.0;
            for (int i=0; i<3; i++) {
              vec4 anchor = fruitShadowAnchors[i];
              vec2 uv = ((fruitGround - anchor.xy) / anchor.z + vec2(.56,.43)) / vec2(2.72,2.08);
              if (anchor.w > 0.0 && uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0)
                fruitShade = max(fruitShade, texture2D(fruitShadow,vec2(uv.x,1.0-uv.y)).a * anchor.w);
            }
            float loadingBay = smoothstep(14.0,22.0,fruitGround.y) * (1.0-smoothstep(54.0,65.0,fruitGround.y));
            float coveredLoading = smoothstep(3.0,6.0,fruitGround.y) * (1.0-smoothstep(57.0,62.0,fruitGround.y));
            float rightStock = smoothstep(5.0,8.0,fruitGround.y) * (1.0-smoothstep(57.0,62.0,fruitGround.y));
            float leftEaves = smoothstep(1.78,4.10,fruitGround.x) * max(loadingBay, coveredLoading);
            float rightEaves = smoothstep(1.98,4.18,-fruitGround.x) * rightStock;
            float castDepth = fruitGround.y - fruitGround.x * .36;
            float doorway = 1.0-smoothstep(.32,1.28,min(abs(castDepth-35.46),abs(castDepth-61.36)));
            float roofShade = leftEaves*.25 + rightEaves*.18 + doorway*.19;
            vec2 diagonal = vec2(dot(fruitGround,vec2(.79,.61)),dot(fruitGround,vec2(-.61,.79)));
            float leafBreaks = sin(diagonal.x*3.97+sin(diagonal.y*4.81)) * sin(diagonal.y*3.16-diagonal.x*1.13);
            float canopy = fruitShade * mix(.57,1.0,smoothstep(-.54,.64,leafBreaks));
            float shadeMix = min(.44, max(canopy*1.40,roofShade) * ${strength.toFixed(3)});
            ${paintedStation ? `
              float row=floor((fruitGround.y+11.0)/17.7);
              float lean=mod(row,3.)<1.?-1.:1.;
              vec2 canopyPoint=vec2(lean*fruitGround.x,mod(fruitGround.y+11.,17.7)-8.85);
              vec2 leafUV=vec2((canopyPoint.x+canopyPoint.y*.23+3.)/9.2+.18,(canopyPoint.y-canopyPoint.x*.24)/14.4+.48);
              float drawnShadow=0.;
              if (all(greaterThan(leafUV,vec2(0.))) && all(lessThan(leafUV,vec2(1.))))
                drawnShadow=texture2D(fruitShadow,leafUV).a;
              float bayLight=smoothstep(-13.,-4.,fruitGround.y);
              shadeMix = max(shadeMix,bayLight*drawnShadow*(.31+.18*smoothstep(-.6,.4,leafBreaks)));
            ` : ''}
            float coolShade = smoothstep(.035,.37,shadeMix);
            float stationLight = ${paintedStation ? '1.0' : '1.0-smoothstep(76.0,116.0,fruitGround.y)'};
            vec3 sunlit = mix(vec3(1.03,1.02,.99),vec3(1.15,1.079,.99),stationLight);
            diffuseColor.rgb *= mix(sunlit,vec3(.55,.73,1.23),coolShade*.92) * (1.0-shadeMix*.56);
            ${paving ? `
              vec2 blockPoint = fruitGround / vec2(.88,.69);
              float blockRow = floor(blockPoint.y);
              blockPoint.x += .5 * mod(blockRow,2.0);
              vec2 blockNumber = floor(blockPoint);
              vec2 blockUv = fract(blockPoint);
              float seamNoise = sin(fruitGround.x*24.1+fruitGround.y*16.3)*${warmTrack ? '.003' : '.008'};
              float blockEdge = min(min(blockUv.x,1.0-blockUv.x),min(blockUv.y,1.0-blockUv.y));
              float blockResolution = max(fwidth(blockPoint.x), fwidth(blockPoint.y));
              float blockBorder = (1.0-smoothstep(.013,.025+blockResolution,blockEdge+seamNoise))
                * (1.0-smoothstep(.085,.24,blockResolution));
              float blockTone = fract(sin(dot(blockNumber,vec2(15.71,83.25)))*3857.75);
              diffuseColor.rgb = mix(diffuseColor.rgb,sqrt(max(diffuseColor.rgb,vec3(0.)))*vec3(1.09,1.01,1.02),.47*stationLight);
              diffuseColor.rgb *= (1.035 + ${warmTrack ? '.065' : '.12'}*blockTone) * (1.0-${warmTrack ? '.19' : '.33'}*blockBorder);
              diffuseColor.rgb *= vec3(1.094,1.025,1.02);
            ` : ''}
          `)
          .replace('#include <opaque_fragment>', `
            float shadedLuma=dot(outgoingLight,vec3(.30,.59,.11));
            outgoingLight=mix(outgoingLight,shadedLuma*vec3(.70,.91,1.31),clamp(coolShade*.43,0.0,.43));
            #include <opaque_fragment>
          `);
      };
      material.customProgramCacheKey = () => `fruit-station-shade/${material.type}/${strength}/${paving}/${warmTrack}`;
    }

    const shadowMaterial = tracked(materials, new T.MeshBasicMaterial({
      map: contactTexture, color: '#ffffff', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1
    }));

    function contact(parent, x, y, z, width, length) {
      return form(parent, 'plane', shadowMaterial, x, y, z, width, length, 1, -Math.PI / 2);
    }

    function treeShadowMaterial() {
      if (crownMask) {
        crownMask.colorSpace = T.SRGBColorSpace;
        tracked(textures, crownMask);
        return tracked(materials, new T.MeshBasicMaterial({
          map: crownMask, transparent: true, depthWrite: false, opacity: .80
        }));
      }
      const art = document.createElement('canvas');
      art.width = art.height = 96;
      const ctx = art.getContext('2d');
      for (let index = 0; index < 26; index += 1) {
        const phase = seed(index * 3 + 17) * TAU;
        const radius = Math.sqrt(seed(index * 5 + 25)) * 29;
        const x = 48 + Math.cos(phase) * radius;
        const y = 48 + Math.sin(phase) * radius;
        const size = 6 + seed(52 + index * 13) * 13;
        const shade = ctx.createRadialGradient(x, y, 0, x, y, size);
        shade.addColorStop(0, 'rgba(69,53,52,.22)');
        shade.addColorStop(.45, 'rgba(69,53,52,.13)');
        shade.addColorStop(1, 'rgba(69,53,52,0)');
        ctx.fillStyle = shade;
        ctx.fillRect(x - size, y - size, size * 2, size * 2);
      }
      const map = tracked(textures, new T.CanvasTexture(art));
      map.colorSpace = T.SRGBColorSpace;
      return tracked(materials, new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
    }

    function bake(source, destination) {
      // Repeated props share one draw call for each geometry and material in a batch.
      source.updateMatrixWorld(true);
      const sets = new Map();
      source.traverse((node) => {
        if (!node.isMesh) return;
        const key = `${node.geometry.id}/${node.material.id}`;
        if (!sets.has(key)) sets.set(key, { geometry: node.geometry, material: node.material, nodes: [] });
        sets.get(key).nodes.push(node);
      });
      for (const { geometry, material, nodes } of sets.values()) {
        const output = new T.InstancedMesh(geometry, material, nodes.length);
        for (let index = 0; index < nodes.length; index += 1) output.setMatrixAt(index, nodes[index].matrixWorld);
        output.computeBoundingSphere();
        destination.add(output);
        batches.push(output);
      }
      return destination;
    }

    function disposeBatches(target) {
      target.traverse((node) => {
        if (!node.isInstancedMesh) return;
        const location = batches.indexOf(node);
        if (location !== -1) batches.splice(location, 1);
        node.dispose();
      });
    }

    function buildSky() {
      const atmosphere = tracked(geometries, new T.SphereGeometry(175, 22, 12));
      const skyMaterial = tracked(materials, new T.ShaderMaterial({
        side: T.BackSide,
        depthWrite: false,
        vertexShader: `varying vec3 vDirection;
          void main() { vDirection=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `varying vec3 vDirection;
          void main() {
            vec3 ray=normalize(vDirection);
            float level=smoothstep(-0.04,0.7,ray.y);
            vec3 rgb=mix(vec3(0.87,0.80,0.61),vec3(0.28,0.62,0.67),level);
            float glare=max(dot(ray,normalize(vec3(-0.44,0.45,0.77))),0.0);
            rgb=mix(rgb,vec3(0.98,0.83,0.55),pow(glare,17.0)*0.54);
            rgb=mix(rgb,vec3(1.0,0.96,0.76),smoothstep(0.997,0.999,glare));
            gl_FragColor=vec4(rgb,1.0);
          }`
      }));
      const backdrop = new T.Mesh(atmosphere, skyMaterial);
      backdrop.frustumCulled = false;
      backdrop.renderOrder = -100;
      scene.add(backdrop);
      return backdrop;
    }

    function createHills() {
      const hills = new T.Group();
      const layers = [
        { z: 160, y: 11, height: 16, color: '#97b0a1' },
        { z: 137, y: 8, height: 13, color: '#6f9c8a' },
        { z: 118, y: 5, height: 10, color: '#648b70' }
      ];
      for (let index = 0; index < layers.length; index += 1) {
        const layer = layers[index];
        const profile = new T.Shape();
        profile.moveTo(-90, -12);
        for (let step = 0; step < 39; step += 1) {
          const x = -90 + step * 5;
          const silhouette = Math.pow(Math.abs(Math.sin(step * .45 + index * .78)), .76);
          const middle = Math.min(1, Math.abs(x) / 24);
          const variation = Math.sin(step * 1.53 + index) * 1.5 + seed(step + index * 83) * 1.35;
          profile.lineTo(x, (layer.y + silhouette * layer.height + variation) * (.38 + middle * .62));
        }
        profile.lineTo(100, -12);
        profile.closePath();
        const background = tracked(materials, new T.MeshBasicMaterial({ color: layer.color, side: T.DoubleSide, fog: false }));
        const mesh = new T.Mesh(tracked(geometries, new T.ShapeGeometry(profile)), background);
        mesh.position.z = layer.z;
        hills.add(mesh);
      }
      scene.add(hills);
      return hills;
    }

    function orchardTree(parent, x, z, size, variation, orchardCanopy = false) {
      const bend = (seed(variation + 3) - .5) * .28;
      form(parent, 'wheel', 'beam', x, .83 * size, z, .18 * size, 1.75 * size, .16 * size, 0, 0, bend);
      if (orchardCanopy) {
        const up = new T.Vector3(0, 1, 0);
        for (const [dx, dy, dz] of [[.62, .86, -.31], [-.48, .81, .20], [.03, 1.03, .57]]) {
          const branch = new T.Vector3(dx, dy, dz).multiplyScalar(size);
          const joint = form(parent, 'wheel', '#755746', x + branch.x * .5,
            1.22 * size + branch.y * .5, z + branch.z * .5, .101 * size, branch.length(), .094 * size);
          joint.quaternion.setFromUnitVectors(up, branch.normalize());
        }
      }
      const elements = [
        [-.50, 1.8, -.05, .82, 'moss'], [.51, 1.95, -.15, .76, 'leaf'],
        [-.14, 2.38, .17, .87, 'paleLeaf'], [.31, 2.31, -.26, .92, 'orchard'],
        [.05, 1.79, .5, .78, 'leaf']
      ];
      for (const [dx, dy, dz, radii, color] of elements) {
        const squash = orchardCanopy ? .56 + seed(variation + dy * 17) * .23 : .93;
        const canopyRadius = radii * size;
        form(parent, orchardCanopy ? 'crown' : 'rock', color, x + dx * size, dy * size, z + dz * size,
          canopyRadius, canopyRadius * squash, canopyRadius, .25, variation * .49, .2);
      }
      for (let index = 0; index < 9; index += 1) {
        const angle = index * 2.4 + variation;
        const radius = .56 + seed(variation + index) * .52;
        const y = (1.74 + seed(variation * 2 + index) * .56) * size;
        const r = .075 * size;
        form(parent, 'rock', index % 3 ? 'fruit' : 'softFruit', x + Math.cos(angle) * radius * size,
          y, z + Math.sin(angle) * radius * size, r, r, r);
      }
      if (orchardCanopy) {
        for (const [dx, dy, dz] of [[.86, 1.82, -.39], [.74, 1.65, -.47], [.94, 1.69, -.29], [.35, 1.62, -.78]]) {
          form(parent, 'ball', '#b64d35', x + dx * size, dy * size, z + dz * size,
            .10 * size, .112 * size, .106 * size);
        }
      }
    }

    function makeShedBay(parent, side, z, variant) {
      const x = side * 5.68;
      const outside = side * 8.05;
      box(parent, 'sandstone', side * 6.65, .16, z, 3.55, .33, 7.97);
      box(parent, 'clay', outside, 1.6, z - .2, .58, 3.22, 7.77);
      box(parent, 'mortar', outside - side * .31, .45, z, .09, .33, 7.95);
      box(parent, 'mortar', outside - side * .32, 2.11, z, .06, .08, 7.95);
      for (let index = 0; index < 3; index += 1) {
        const windowZ = z - 2.3 + index * 2.2;
        if ((index + variant) % 3 === 1) continue;
        box(parent, 'beam', outside - side * .34, 1.77, windowZ, .13, 1.38, 1.45);
        box(parent, 'glass', outside - side * .42, 1.78, windowZ, .06, 1.12, 1.18);
        box(parent, 'timberLight', outside - side * .46, 1.81, windowZ, .05, .08, 1.34);
        box(parent, 'timberLight', outside - side * .46, 1.83, windowZ, .06, 1.22, .07);
      }
      box(parent, 'beam', x, 1.84, z - 3.76, .23, 3.7, .25);
      box(parent, 'timberLight', x, .36, z - 3.76, .37, .67, .38);
      box(parent, 'tile', (outside + x) / 2, 3.71, z, 3.02, .15, 8.02, 0, 0, .09 * side);
      box(parent, 'darkTile', x - side * .27, 3.61, z, .13, .24, 8.06);
      for (let index = 0; index < 7; index += 1) {
        box(parent, 'darkTile', (outside + x) / 2, 3.79, z - 3.45 + index * 1.12, 3.06, .085, .09, 0, 0, .09 * side);
      }
      if ((variant + (side > 0 ? 2 : 0)) % 3 !== 2) makeCrate(parent, x + side * .69, z + 1.25, .81, variant);
      if ((variant + side) % 3 === 0) {
        box(parent, 'beam', x + side * .23, 2.93, z - 3.75, .57, .12, .16);
        box(parent, 'cream', x + side * .52, 2.64, z - 3.76, .24, .42, .24);
        box(parent, 'darkTile', x + side * .52, 2.46, z - 3.76, .28, .08, .28);
      }
    }

    function makeCrate(parent, x, z, scale, variation, elevation = 0) {
      const y = .36 * scale + elevation;
      box(parent, 'timber', x, y, z, 1.23 * scale, .68 * scale, .9 * scale);
      for (const dx of [-.6, .6]) {
        box(parent, 'timberLight', x + dx * scale, y, z, .095, .73 * scale, .98 * scale);
      }
      box(parent, 'sandstone', x, y, z - .462 * scale, 1.2 * scale, .07 * scale, .04);
      for (let index = 0; index < 8; index += 1) {
        const fx = x + (seed(index + variation * 52) - .5) * .98 * scale;
        const fz = z + (seed(index + variation + 99) - .5) * .69 * scale;
        form(parent, 'rock', index % 2 ? 'fruit' : 'softFruit', fx, .72 * scale + elevation, fz, .11 * scale, .105 * scale, .11 * scale);
      }
    }

    function stationSign(parent, z, mounted = false) {
      const surface = document.createElement('canvas');
      surface.width = 512;
      surface.height = 128;
      const ctx = surface.getContext('2d');
      ctx.fillStyle = '#344f49';
      ctx.fillRect(0, 0, 512, 128);
      ctx.strokeStyle = '#e9bd78';
      ctx.lineWidth = 5;
      ctx.strokeRect(10, 10, 492, 108);
      ctx.font = '600 62px "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff1c4';
      ctx.fillText('荔枝果运站', 256, 66);
      const texture = tracked(textures, new T.CanvasTexture(surface));
      texture.colorSpace = T.SRGBColorSpace;
      const signMaterial = tracked(materials, new T.MeshBasicMaterial({ map: texture }));
      if (!mounted) {
        box(parent, 'beam', 0, 5.12, z, 9.7, .20, .24);
        for (const side of [-1, 1]) {
          box(parent, 'tile', side * 4.75, 2.5, z, .19, 5.2, .2);
          box(parent, 'sandstone', side * 4.75, .59, z, .34, 1.18, .32);
        }
      }
      form(parent, 'plane', signMaterial, 0, mounted ? 4.70 : 4.81, z - .126, mounted ? 2.33 : 3.53,
        mounted ? .57 : .87, 1, 0, Math.PI);
    }

    function buildScenery() {
      const construction = new T.Group();
      box(construction, 'orchard', 0, -.23, 116, 180, .42, 284);
      box(construction, 'gravel', 0, -.13, 118, 8.68, .25, 272);
      for (const sx of [-1, 1]) {
        box(construction, 'sandstone', sx * 4.4, -.017, 125, .27, .08, 266);
        box(construction, '#a19963', sx * 5.02, -.08, 123, .85, .09, 268);
      }
      for (const x of laneXs) {
        box(construction, '#a18a72', x, -.009, 115, 1.65, .04, 278);
        for (const offset of [-.59, .59]) {
          box(construction, 'steel', x + offset, .077, 115, .095, .13, 278);
          box(construction, 'rail', x + offset, .14, 115, .052, .026, 278);
        }
        for (let z = -19; z < 254; z += .65) {
          box(construction, Math.round(z * 10) % 4 === 1 ? 'timberLight' : 'timber', x, .035, z, 1.77, .105, .21);
        }
      }
      for (let index = 0; index < 180; index += 1) {
        const side = index % 2 ? 1 : -1;
        const x = side * (3.58 + seed(index + 100) * .58);
        const z = seed(index + 79) * 268 - 14;
        form(construction, 'rock', index % 2 ? '#b8ac8b' : 'grit', x, .014, z, .07, .023, .112, 0, index * .2);
      }
      for (let bay = 0; bay < 7; bay += 1) {
        const z = -2 + bay * 8;
        makeShedBay(construction, -1, z, bay);
        if (bay < 4 || bay > 5) makeShedBay(construction, 1, z, bay + 1);
      }
      stationSign(construction, 13.8);
      for (let row = 0; row < 36; row += 1) {
        const z = 53 + row * 5.45;
        const side = row % 2 ? 1 : -1;
        const size = .79 + seed(row * 3 + 7) * .58;
        orchardTree(construction, side * (6.8 + seed(row) * 2.1), z, size, row + 4);
        if (row % 2 === 0) orchardTree(construction, -side * (10 + seed(row * 2) * 2.5), z + 1, size * 1.13, row + 77);
        if (row % 4 === 2) makeCrate(construction, side * 5.43, z + 1.55, size * .93, row * 3);
      }
      for (let fenceZ = 64; fenceZ < 239; fenceZ += 3) {
        for (const side of [-1, 1]) {
          const x = side * 5.1;
          box(construction, 'timberLight', x, .45, fenceZ, .13, .93, .13);
          box(construction, 'timber', x, .63, fenceZ + 1.45, .09, .10, 2.93);
          box(construction, 'timberLight', x, .38, fenceZ + 1.45, .08, .08, 2.93);
        }
      }
      bake(construction, scenery);
      scene.add(scenery);
    }

    function mergeColored(source, destination, material) {
      source.updateMatrixWorld(true);
      const coloredParts = [];
      source.traverse((node) => {
        if (!node.isMesh) return;
        const geometry = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
        geometry.deleteAttribute('uv');
        geometry.applyMatrix4(node.matrixWorld);
        if (!geometry.hasAttribute('color')) {
          const color = new Float32Array(geometry.attributes.position.count * 3);
          for (let cursor = 0; cursor < color.length; cursor += 3) node.material.color.toArray(color, cursor);
          geometry.setAttribute('color', new T.BufferAttribute(color, 3));
        }
        coloredParts.push(geometry);
      });
      if (!coloredParts.length) return;
      const combined = geometryTools.mergeGeometries(coloredParts);
      for (const geometry of coloredParts) geometry.dispose();
      destination.add(new T.Mesh(tracked(geometries, combined), material));
    }

    function orchardGate(pieces,z,high,slices=28) {
      const half=6.74,depth=2.12,eave=6.14+high,rise=1.42;
      const cap=x=>eave+1.58*(1-(x/half)**2)+.32*(Math.abs(x)/half)**7;
      const beam=(color,x1,y1,z1,x2,y2,z2,w,h)=>{
        const delta=new T.Vector3(x2-x1,y2-y1,z2-z1);
        const piece=box(pieces,color,(x1+x2)/2,(y1+y2)/2,(z1+z2)/2,w,h,delta.length()+.046);
        piece.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),delta.normalize());
      };
      const span=half*2/slices;
      for(let i=0;i<slices;i++){
        const x=-half+i*span, nx=x+span, cx=(x+nx)/2;
        for (const sign of [-1,1]){
          const e=z+sign*depth;
          beam('#167658',cx,cap(cx)+rise,z,cx,cap(cx),e,span+.035,.21);
          beam(['#43865d','#3b805b','#589068','#447d55'][i%4],x,cap(x)+rise+.11,z,x,cap(x)+.10,e,.115,.13);
          form(pieces,'wheel','#5b9166',x,cap(x)+.079,e,.113,.122,.113,Math.PI/2);
          beam('#7e4830',x,cap(x)-.16,e,nx,cap(nx)-.16,e,.18,.24);
          beam('#cea773',x,cap(x)-.036,e,nx,cap(nx)-.036,e,.17,.083);
          if(i%3===0)beam('#8b542f',cx,cap(cx)+rise-.18,z,cx,cap(cx)-.20,e,.15,.20);
        }
        beam('#78a276',x,cap(x)+rise+.17,z,nx,cap(nx)+rise+.17,z,.25,.23);
      }
      for(const s of [-1,1]){
        const x=s*5.26;
        for(const dz of [-1.48,1.48]){
          box(pieces,'#aa7745',x,cap(x)*.5,z+dz,.37,cap(x),.39);
          box(pieces,'#6a5744',x,.42,z+dz,.54,.84,.56);
          box(pieces,'#637d66',x,cap(x)-.81,z+dz,.45,.24,.47);
          beam('#9e623e',x,cap(x)-1.40,z+dz,x-s*1.38,cap(x-s*1.38)-.33,z+dz,.21,.23);
        }
        beam('#80523b',x,cap(x)-.50,z-1.80,x,cap(x)-.50,z+1.80,.27,.30);
      }
    }

    function loadingPortal(pieces, z, extraClearance = 0) {
      if(paintedStation && (z===36.7 || z===64.7)){
        orchardGate(pieces,z,extraClearance-.5);
        return;
      }
      const x = -.72, width = 12.4;
      const eave = 6.02 + extraClearance, roofRun = 2.18, roofRise = 1.19;
      const roofLength = Math.hypot(roofRun, roofRise);
      const pitch = Math.atan2(roofRise, roofRun);
      for (const side of [-1, 1]) {
        const roofZ = z + side * roofRun / 2;
        box(pieces, '#1959bd', x, eave + roofRise / 2, roofZ, width, .29, roofLength, side * pitch);
        for (let tile = 0; tile < 26; tile++) {
          const tileX = x - width / 2 + (tile + .5) * width / 26;
          const blue = ['#1376ee', '#0969e3', '#165ec9'][tile % 3];
          form(pieces, 'wheel', blue, tileX, eave + roofRise / 2 + .13, roofZ,
            .16, roofLength, .14, Math.PI / 2 + side * pitch);
          form(pieces, 'wheel', '#2478d6', tileX, eave, z + side * roofRun,
            .20, .16, .18, Math.PI / 2);
        }
      }
      box(pieces, '#1d66bf', x, eave + roofRise + .13, z, width + .20, .16, .29);
      box(pieces, '#e08c34', x, eave - .26, z - roofRun + .13, width - .10, .24, .26);
      box(pieces, '#a85723', x, 5.49 + extraClearance, z, width - .30, .27, .39);
      for (const side of [-1, 1]) {
        const post = side > 0 ? 5.40 : -6.76;
        box(pieces, '#c77732', post, 3.02 + extraClearance / 2, z, .43, 5.79 + extraClearance, .43);
        box(pieces, '#2467bb', post, 5.39 + extraClearance, z, .51, .23, .51);
        box(pieces, '#b97332', post - side * .67, 5.19 + extraClearance, z - .08, 2.12, .24, .30, 0, 0, side * .45);
      }
    }

    function loadingEaves(pieces, start, finish, supportPositions) {
      const orchard=paintedStation;
      const eaveX = 3.51, roofY = 5.75;
      const run = 5.1, rise = 2.52, pitch = Math.atan2(rise, run);
      const center = (start + finish) / 2;
      const tileCount = Math.round((finish - start) / .52);
      box(pieces, orchard?'#327554':'#1457bc', eaveX + run / 2, roofY + rise / 2, center,
        Math.hypot(run, rise), .28, finish - start, 0, 0, pitch);
      box(pieces, '#9d511e', eaveX + .11, roofY - .31, center, .29, .35, finish - start);
      box(pieces, '#df8b27', eaveX + .03, roofY - .25, center, .15, .19, finish - start);
      for (let tile = 0; tile < tileCount; tile++) {
        const z = start + (tile + .5) * (finish - start) / tileCount;
        const blue = (orchard?['#589266','#3b815c','#649b70']:['#2a80f5', '#1761d3', '#1b70eb'])[tile % 3];
        form(pieces, 'wheel', blue, eaveX + run / 2, roofY + rise / 2 + .15, z,
          .19, Math.hypot(run, rise), .19, 0, 0, -Math.PI / 2 + pitch);
        form(pieces, 'wheel', blue, eaveX - .03, roofY + .04, z, .21, .18, .21, 0, 0, Math.PI / 2);
      }
      for (const z of supportPositions) {
        box(pieces, '#bc6725', 5.65, 2.94, z, .36, 5.48, .36);
        box(pieces, '#255cb0', 5.65, 4.21, z, .44, .22, .43);
        box(pieces, '#ce792c', 4.81, 5.26, z, 2.01, .22, .29, 0, 0, -.45);
      }
      const lampZ = (start + finish) / 2 + 1.4;
      box(pieces, '#945a2c', 4.10, 5.37, lampZ, .035, .58, .035);
      form(pieces, 'wheel', '#df9e35', 4.10, 5.04, lampZ, .31, .12, .31);
      form(pieces, 'ball', '#ffe3a6', 4.10, 4.96, lampZ, .19, .11, .19);
    }

    function raisedLoadingBay(pieces, shade, props, from, to, height, crateSlots) {
      const inside = 3.31, outside = 7.31;
      const x = (inside + outside) / 2;
      const center = (from + to) / 2, length = to - from;
      box(pieces, '#c5976c', x, height / 2, center, outside - inside, height, length);
      box(pieces, '#d3ba91', x, height - .28, center, outside - inside + .035, .39, length);
      const sage=paintedStation;
      box(pieces, sage?'#537564':'#255db0', inside, height - .12, center, .22, .29, length);
      box(pieces, sage?'#99ad88':'#3f87cd', inside - .03, height + .027, center, .29, .074, length);
      box(pieces, '#c0874f', x, height + .031, center, outside - inside - .18, .061, length);
      const stones = Math.round(length / .90);
      for (let step = 0; step < stones; step++) {
        const width = length / stones;
        box(pieces, ['#d3b68f', '#c9a67b', '#c5a077'][step % 3], inside - .027, height * .35,
          from + (step + .5) * width, .07, height * .65, width - .029);
      }
      for (let index = 0; index < crateSlots.length; index++) {
        const z = crateSlots[index];
        const offset = index % 2 ? 1.63 : 1.16;
        if (index === 0) queueKit(props, 'crate', inside + offset, height + .071, z, 1.22, .81, 1.08, -.13);
        else makeCrate(pieces, inside + offset, z, .96, Math.round(z), height + .071);
        makeCrate(pieces, inside + offset + 1.07, z + .43, .77, Math.round(z + 4), height + .071);
      }
      contact(shade, inside + .16, .026, center, 1.68, length + .48);
    }

    function dockRacks(pieces, from, to) {
      const count = 5, width = (to - from) / count, x = 4.41;
      for (let rack = 0; rack < count; rack++) {
        const z = from + (rack + .5) * width;
        const shelfLength = width - (rack % 2 === 0 ? .39 : .55), base = 1.98;
        box(pieces, '#855d3f', x + .47, base + .74, z, .14, 1.45, shelfLength);
        box(pieces, '#2261a5', x, base + .11, z, 1.45, .20, shelfLength);
        box(pieces, '#b4793b', x, base + .77, z, 1.40, .13, shelfLength);
        for (const end of [-1, 1]) {
          box(pieces, '#b57739', x - .59, base + .77, z + end * shelfLength * .46, .16, 1.56, .14);
        }
        for (const [slot, offset] of [-.60, .56].entries()) {
          makeCrate(pieces, x + .08, z + offset, .91, rack * 7 + slot, base + .205);
          if (rack !== 2 || slot === 1) {
            makeCrate(pieces, x + .19, z + offset, .77, rack * 7 + slot + 22, base + .84);
          }
        }
        box(pieces, '#307cc1', x - .61, base + 1.60, z, .19, .145, shelfLength + .02);
      }
    }

    function cargoVan(pieces, shade, from, to, height, wallColor, section) {
      if (paintedStation && section) {
        placeOrchardCar(section,false,1,-4.89,.27,from,2.72,height-.27,to-from);
        contact(shade,-4.89,.268,(from+to)/2,3.05,to-from+.40);
        return;
      }
      const x = -4.89, center = (from + to) / 2, length = to - from;
      const halfWidth = 1.42, bodyBottom = .83, upper = height - .26;
      box(pieces, '#3b5062', x, .60, center, halfWidth * 2, .34, length + .24);
      box(pieces, wallColor, x, (upper + bodyBottom) / 2, center, halfWidth * 2 - .14, upper - bodyBottom, length);
      box(pieces, '#255483', x, upper + .06, center, halfWidth * 2 + .18, .21, length + .20);
      box(pieces, '#3e79a6', x, upper + .21, center, 1.92, .23, length + .16);
      for (const side of [-1, 1]) {
        const sideX = x + side * (halfWidth - .047);
        box(pieces, '#d39a57', sideX, .96, center, .068, .10, length);
        box(pieces, '#dba65f', sideX, upper - .15, center, .068, .11, length);
        box(pieces, '#356e9f', x + side * 1.09, upper + .158, center, .76, .102, length + .17, 0, 0, -side * .30);
        for (let panel = 0; panel < 3; panel++) {
          const panelZ = from + (panel + .5) * length / 3;
          const panelHeight = upper - 1.24;
          box(pieces, '#63462e', sideX + side * .023, 1.16 + panelHeight / 2, panelZ, .068, panelHeight, length * .235);
          for (let slat = 0; slat < 5; slat++) {
            box(pieces, slat % 2 ? '#ac6130' : '#cf894a', sideX + side * .06,
              1.22 + (slat + .5) * panelHeight / 5, panelZ, .048, panelHeight / 5 - .034, length * .222);
          }
          box(pieces, '#244f80', sideX + side * .072, 1.13 + panelHeight / 2,
            panelZ + length * .151, .109, panelHeight + .27, .14);
          if (panel === 1) {
            box(pieces, '#f9ca77', sideX + side * .093, 1.92, panelZ, .052, .31, .50);
            box(pieces, '#2c6095', sideX + side * .124, 1.92, panelZ, .040, .071, .29);
          }
        }
        for (const at of [from + .98, to - .98]) {
          form(pieces, 'wheel', '#373e41', x + side * 1.09, .48, at, .33, .24, .33, 0, 0, Math.PI / 2);
        }
      }
      for (const end of [from, to]) {
        box(pieces, '#274b64', x, .71, end, 2.78, .27, .18);
        box(pieces, '#535050', x, .55, end, .43, .22, .46);
        box(pieces, '#ab7846', x, (upper + bodyBottom) / 2, end, .16, upper - .65, .089);
      }
      contact(shade, x, .268, center, 3.05, length + .40);
    }

    function fruitSortingShed(pieces, shade, props, from, to) {
      const x = -4.79, center = (from + to) / 2, length = to - from;
      box(pieces, '#c8a981', x, .34, center, 2.38, .54, length);
      box(pieces, '#356eae', -3.64, .56, center, .18, .207, length + .06);
      box(pieces, '#d6b48b', -5.88, 1.95, center, .18, 3.35, length);
      box(pieces, '#1a5fa2', -4.88, 3.65, center, 2.64, .20, length + .17, 0, 0, .125);
      box(pieces, '#649dcc', -3.58, 3.80, center, .16, .15, length + .22);
      for (const z of [from + .25, center, to - .25]) {
        box(pieces, '#b47637', -3.74, 2.08, z, .26, 2.98, .26);
        box(pieces, '#4f7ba2', -3.74, .97, z, .29, .19, .28);
      }
      for (const at of [from + 1.35, to - 1.28]) {
        queueKit(props, 'crate', -4.36, .62, at, 1.22, .79, 1.13, .05);
        makeCrate(pieces, -4.56, at + .20, .81, Math.round(at), 1.42);
      }
      contact(shade, -3.86, .026, center, 1.48, length);
    }

    function forecourtCanopy(pieces) {
      const { x, z } = entryTree;
      function branch(points, rootRadius, tipRadius) {
        const curve = new T.CatmullRomCurve3(points.map(([dx, y, dz]) => new T.Vector3(x + dx, y, z + dz)));
        const segments = 20, ring = 10, vertices = ring + 1;
        const geometry = tracked(geometries, new T.TubeGeometry(curve, segments, rootRadius, ring));
        const position = geometry.getAttribute('position');
        const point = new T.Vector3();
        const tone = new T.Color();
        const colors = new Float32Array(position.count * 3);
        for (let row = 0; row <= segments; row++) {
          const amount = row / segments;
          const center = curve.getPointAt(amount);
          const radius = 1 - amount * (1 - tipRadius / rootRadius);
          for (let side = 0; side < vertices; side++) {
            const index = row * vertices + side;
            const grain = Math.sin((side % ring) * 2.2 + amount * 1.8);
            point.fromBufferAttribute(position, index).sub(center).multiplyScalar(radius * (1 + grain * .14)).add(center);
            position.setXYZ(index, point.x, point.y, point.z);
            tone.set('#9b572c').multiplyScalar(.79 + grain * .20 + seed(index + 91) * .12).toArray(colors, index * 3);
          }
        }
        geometry.setAttribute('color', new T.BufferAttribute(colors, 3));
        geometry.computeVertexNormals();
        pieces.add(new T.Mesh(geometry, mat('#ffffff')));
      }
      branch([[-.46, .19, .59], [-.64, 1.63, .30], [-.54, 3.15, -.64], [-.9, 4.9, -1.48],
        [.12, 6.06, -3.35], [2.56, 7.63, -4.40], [5.13, 8.44, -4.67], [8.1, 8.81, -5.43]], .68, .043);
      branch([[-.72, 4.35, -1.22], [-1.13, 5.62, -.58], [-1.48, 7.13, -.92], [-1.1, 8.31, -2.22]], .35, .047);
      branch([[.76, 6.32, -3.66], [1.96, 7.31, -2.39], [3.23, 8.00, -.34], [4.57, 9.16, .78]], .29, .035);
      branch([[3.62, 7.98, -4.59], [5.06, 8.39, -5.84], [6.35, 8.55, -6.43], [7.05, 8.40, -7.1]], .17, .026);
      branch([[-.49, .33, .53], [.18, .30, .59], [.49, .12, 1.08]], .20, .032);
      branch([[-.61, .34, .58], [-.81, .22, -.76], [-.51, .11, -1.25]], .24, .030);
      branch([[-.69, .27, .41], [-1.48, .21, .18], [-1.64, .12, -.52]], .23, .032);

      for (const [index, [dx, y, dz, size]] of [
        [-2.04, 7.45, .10, 1.41], [-1.24, 7.86, -1.01, 1.41], [-.10, 7.02, -2.23, 1.25],
        [1.18, 7.51, -4.06, 1.24], [2.41, 7.86, -3.04, 1.36], [3.36, 8.45, -1.50, 1.37],
        [3.85, 8.36, -5.16, 1.49], [5.12, 8.58, -5.62, 1.47], [6.10, 8.44, -6.19, 1.43],
        [7.44, 8.74, -5.55, 1.43], [8.13, 8.94, -5.15, 1.41], [6.75, 9.47, -4.24, 1.57],
        [1.99, 9.01, -3.50, 1.48], [-.72, 8.29, -4.74, 1.42], [5.27, 8.64, -.48, 1.42],
      ].entries()) {
        for (let leaf = 0; leaf < 14; leaf++) {
          const value = index * 91 + leaf * 13;
          const angle = leaf * 2.4 + index * .32;
          const length = (.66 + seed(value + 2) * .58) * size;
          form(pieces, 'leafBlade', ['#176b36', '#298a40', '#468c30', '#0e7741'][leaf % 4],
            x + dx + Math.cos(angle) * size * (.1 + seed(value + 4) * .67),
            y + (seed(value + 8) - .5) * .66, z + dz + Math.sin(angle) * size * .56,
            length * .30, length, length, .45 + seed(value + 11) * 1.0, angle, (seed(value + 19) - .5) * 1.11);
        }
        if (index % 4 === 2) continue;
        const clusterY = y - .68 - (index % 2) * .14;
        box(pieces, '#805228', x + dx, (clusterY + y) / 2, z + dz - .2, .030, y - clusterY, .027);
        for (const [fruit, [ox, oy, oz]] of [[-.21, 0, .04], [.17, -.035, -.06], [.04, -.23, -.075], [-.10, -.39, .12]].entries()) {
          const radius = .14 + size * .053 + fruit * .012;
          const fruitX = x + dx + ox, fruitY = clusterY + oy, fruitZ = z + dz + oz - .22;
          const tone = fruit % 2 ? '#eb3b0d' : '#e6270c';
          form(pieces, 'crown', tone, fruitX, fruitY, fruitZ, radius, radius * 1.08, radius, .16, fruit * .41);
          for (let bump = 0; bump < 16; bump++) {
            const y = (bump + .5) / 8 - 1;
            const ring = Math.sqrt(1 - y * y);
            const angle = bump * 2.399963 + fruit * 1.31;
            const tip = radius * (.16 + seed(index * 12 + fruit * 7 + bump) * .045);
            form(pieces, 'rock', bump % 4 ? '#f44713' : '#ef6920',
              fruitX + Math.sin(angle) * ring * radius * .96, fruitY + y * radius * 1.04, fruitZ + Math.cos(angle) * ring * radius * .96,
              tip, tip, tip, .4, angle);
          }
        }
      }
    }

    function overhangingBough(pieces, side, z, variant, treeHeight) {
      // Extend from the crown of the placed orchard tree. Only thin, high tips reach across the shoulder.
      const v = (x,y,dz) => new T.Vector3(side*x,y,z+dz);
      const up = new T.Vector3(0,1,0);
      const limb = (from,to,girth,tone) => {
        const length = from.distanceTo(to);
        const center = from.clone().lerp(to,.5);
        const wood = form(pieces,'bough',tone,center.x,center.y,center.z,girth,length+.06,girth*.79);
        wood.quaternion.setFromUnitVectors(up,to.clone().sub(from).normalize());
      };
      const fork = v(4.66,treeHeight+.26,.05);
      const base=v(6.78,treeHeight*.54,1.1);
      limb(base,fork,.25,'#956944');
      for (const [i,dy] of [[0,.52],[1,.76]]) {
        const joint=base.clone().lerp(fork,dy);
        const tip=joint.clone().add(new T.Vector3(-side*(.82+i*.38),.38+i*.23,i?1.58:-1.43));
        limb(joint,tip,.10,'#906e45');
        for (let leaf=0;leaf<24;leaf++) {
          const angle = leaf*2.40+variant;
          const length = .69 + seed(variant*73+i*17+leaf)*.78;
          form(pieces,'leafBlade',['#3f9148','#5c9f47','#75ac43'][leaf%3],
            tip.x+Math.cos(angle)*.83,tip.y+(seed(leaf+9)-.5)*.43,tip.z+Math.sin(angle)*.76,
            length*.27,length,length,.68+seed(leaf+3)*.88,angle,.31*Math.sin(angle));
        }
      }
      for (const [shoot,[x,h,dz]] of [[1.62,2.43,-3.81],[2.32,2.97,1.74],[3.21,1.94,4.38]].entries()) {
        const elbow = v((4.66+x)*.52, treeHeight+h*.75, dz*.35);
        const end = v(x,treeHeight+h,dz);
        limb(fork,elbow,.18,'#99704c');
        limb(elbow,end,.095,'#9f774e');
        for (let spray=0;spray<3;spray++) {
          const joint = elbow.clone().lerp(end,spray*.49);
          const tip = joint.clone().add(new T.Vector3(side*(spray%2?.48:-.35),-.22,(spray-1)*.94+.31));
          limb(joint,tip,.040,'#968144');
          for (let j=0;j<13;j++) {
            const n=variant*271+shoot*83+spray*27+j;
            const angle=j*2.40+shoot*.72;
            const reach=.32+seed(n+5)*.72;
            const length= .69+seed(n+12)*.66;
            form(pieces,'leafBlade',['#428943','#307e45','#7aad47','#5f9c40'][j%4],
              tip.x+Math.cos(angle)*reach,tip.y+(seed(n+9)-.5)*.62,tip.z+Math.sin(angle)*reach,
              length*.26,length,length,.5+seed(n+17)*.96,angle,(seed(n+26)-.5)*.77);
          }
          if (spray===1 && shoot!==1) {
            const d=new T.Vector3(tip.x,tip.y-.41,tip.z);
            limb(tip,d,.030,'#878744');
            for (const [j,[dx,dy,dz]] of [[-.12,-.09,0],[.13,.01,-.07],[.07,-.24,.11]].entries())
              form(pieces,'crown', ['#c7493b','#d94c38','#e36949'][j],
                d.x+dx,d.y+dy,d.z+dz,.145,.163,.141);
          }
        }
      }
    }

    function orchardApron(pieces, props, side, z, orchard, variant) {
      const p = (color, x, y, dz, sx, sy, sz, rx = 0, rz = 0) =>
        box(pieces, color, side*x, y, z+dz, sx, sy, sz, rx, 0, side*rz);
      // Loaded carts and covered sorting benches stay on the shoulder; the three rails remain open.
      if (orchard) {
        const height = 7.4 + (variant % 3) * .65;
        queueKit(props, 'tree', side*6.78, .05, z+1.1, 5.94, height, 5.57, side*(.46+variant*.19));
        overhangingBough(pieces, side, z, variant, height);
        p('#ad9166',5.92,.38,0,3.53,.72,8.9);
        p('#d9b58a',4.32,.74,0,.32,.15,8.96);
        for (const dz of [-3.9, -.1, 3.9]) p('#b48d5a',4.42,1.01,dz,.15,.65,.15);
        p('#cba070',4.42,1.13,0,.12,.14,7.92);
      } else {
        const roof = paintedStation ? '#4f845e' : variant % 3 === 0 ? '#337caa' : '#3b8d88';
        p('#ad815d',6.6,.30,0,4.46,.60,9.15);
        p('#efd0a1',6.6,.63,0,4.52,.11,9.19);
        p('#e4bd85',8.52,2.49,.02,.30,3.74,8.9);
        for (const dz of [-3.05,0,3.05]) {
          p('#2f6c72',8.31,2.67,dz,.13,1.78,2.20);
          for (const shift of [-.66,0,.66]) p('#789d8a',8.22,2.66,dz+shift,.09,1.61,.13);
        }
        p(roof,6.59,4.58,0,5.08,.26,9.77,0,.12);
        p('#e7c991',4.10,4.23,0,.18,.23,9.8);
        for (const dz of [-4.33,0,4.33]) {
          p('#b98248',4.63,2.49,dz,.24,3.74,.24);
          p('#297478',4.63,1.03,dz,.27,.62,.27);
          p('#dfac66',5.01,3.97,dz,1.37,.13,.17,0,.61);
        }
        for (let dz=-4.35;dz<4.7;dz+=.81) p(paintedStation?'#729972':'#57979c',6.59,4.74,dz,5.06,.095,.105,0,.12);
        p('#814e38',6.02,1.24,.93,1.78,.20,4.32);
        for (const dz of [-.87,2.69]) p('#855a40',6.06,.95,dz,1.41,.70,.19);
        queueKit(props,'crate',side*5.90,1.34,z+.08,1.32,.81,1.14,side*.12);
        p('#ce8553',6.04,1.53,1.69,1.40,.41,1.44);
        for (let k=0;k<9;k++) {
          const x=5.6+(k%3)*.39, dz=1.30+Math.floor(k/3)*.40;
          form(pieces,'rock',k%3?'#ce4645':'#f47754',side*x,1.79+(k%2)*.06,z+dz,.24,.25,.24);
        }
        // A shaded fascia and suspended produce emblem read as one shop from farther down the tracks.
        p('#286d70',4.24,3.55,-2.63,.16,.82,1.35);
        form(pieces,'rock','#ec7253',side*4.14,3.51,z-2.65,.13,.27,.27);
        form(pieces,'crown','#b2cf6b',side*4.13,3.83,z-2.46,.11,.09,.21);
        if (variant % 3 === 0) {
          const high=6.97+variant%2*.77;
          for (const dz of [-3.7,3.7]) {
            p('#b8895f',5.21,(high+4.51)*.50,dz,.26,high-4.16,.26);
            p('#d7ac79',4.57,high-.42,dz,1.62,.17,.19,0,.52);
          }
          p(paintedStation?'#446e52':'#387c97',5.86,high,0,5.19,.28,8.32,0,.14);
          p('#81a7a7',3.30,high-.32,0,.16,.24,8.41);
        }
      }
    }

    function paintedShed(shed) {
      shed.traverse(node=>{
        if (!node.isMesh || !node.material.isMeshStandardMaterial) return;
        const original=node.material;
        if (!shedGlaze.has(original)) {
          const glazed=tracked(materials,original.clone());
          glazed.onBeforeCompile=shader=>{
            shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
              vec3 tileColor=diffuseColor.rgb;
              float blueTile=smoothstep(.018,.16,tileColor.b-tileColor.r)*smoothstep(.0,.10,tileColor.b-tileColor.g);
              float glaze=dot(tileColor,vec3(.24,.55,.21));
              diffuseColor.rgb=mix(tileColor,vec3(.062,.19,.113)+glaze*vec3(.41,.78,.48),blueTile);
            `);
          };
          glazed.customProgramCacheKey=()=>'opening-green-tile';
          shedGlaze.set(original,glazed);
        }
        node.material=shedGlaze.get(original);
      });
    }

    function loadingBaskets(pieces,props,side,start,bins,shelf=3.0) {
      const x=side*4.45, bay=1.34, length=bins*bay;
      box(pieces,'#a47b4c',x,shelf,start+length/2,1.36,.19,length+.23);
      for (const dz of [0,length]) {
        for (const dx of [-.50,.50])
          box(pieces,'#935e3a',x+dx,shelf*.50,start+dz,.14,shelf,.16);
      }
      for (let i=0;i<bins;i++) {
        const z=start+(i+.5)*bay;
        const h=.68+.11*(i%3);
        queueKit(props,'crate',x,shelf+.07,z,1.26,h,1.25,i%2?.09:-.06);
        for(let k=0;k<9;k++){
          const fx=x+(k%3-1)*.31, fz=z+(Math.floor(k/3)-1)*.31;
          form(pieces,'crown',['#c34736','#db583f','#ae433a'][k%3],fx,shelf+h+.035+seed(k+i)*.08,fz,
            .17,.18,.17,.15,k);
          if(k%4===0)form(pieces,'leafBlade','#668748',fx,shelf+h+.19,fz,.091,.29,.29,.31,k*.7,-.24);
        }
      }
    }

    function buildTramSection(start, tileMaterial, accents) {
      const section = new T.Group(), parts = new T.Group(), shade = new T.Group(), trim = new T.Group();
      const mainSide = start === 36 ? -1 : 1;
      for (const side of [-1,1]) {
        const longShelter = side === mainSide;
        const from = start + (longShelter ? 1.8 : 12);
        const to = start + (longShelter ? 34.2 : 29.2);
        const z = (from + to) * .5, depth = to - from;
        const roof = tramColor(longShelter ? 'shelter' : 'shelterAlt');
        box(parts,tramPaletteIndex ? tramColor('foundation') : '#a7b5ee',side*5.87,.102,z,2.96,.22,depth+1.44);
        box(parts,tramPaletteIndex ? tramColor('curb') : '#586fc0',side*4.52,.193,z,.27,.12,depth+1.44);
        box(parts,tramPaletteIndex ? tramColor('curbLip') : '#adbfeb',side*4.52,.262,z,.26,.025,depth+1.44);
        box(parts,roof,side*6.00,4.44,z,3.02,.28,depth);
        box(parts,tramColor(longShelter ? 'roofEdge' : 'roofEdgeAlt'),side*4.48,4.41,z,.18,.13,depth);
        box(parts,tramColor(longShelter ? 'stationWall' : 'stationWallAlt'),side*7.24,2.04,z,.19,3.65,depth);
        box(trim,tramColor(longShelter ? 'roofTrim' : 'roofTrimAlt'),side*4.52,4.31,from+4.0,.13,.16,3.62);
        box(trim,tramPaletteIndex ? tramColor('stripe') : '#ffde8b',side*4.57,.274,from+4.23,.14,.024,7.1);
        for (let post = from + 1.3; post < to - .60; post += 6.15) {
          box(parts,tramColor(longShelter ? 'column' : 'columnAlt'),side*4.75,2.29,post,.20,4.05,.20);
          box(parts,tramPaletteIndex ? tramColor('curbLip') : '#a9b5ec',side*4.75,.44,post,.30,.34,.30);
          const wallTrim = tramPaletteIndex ? tramColor(longShelter ? 'shelter' : 'shelterAlt') : longShelter ? '#48a5d7' : '#ecab55';
          box(parts,wallTrim,side*7.12,2.42,post+.76,.12,1.12,2.65);
          contact(shade,side*4.83,.224,post+.77,.91,1.40);
        }
        const bench=from+5;
        box(parts,'#879fa3',side*5.90,.56,bench,.56,.12,1.90);
        if (longShelter) box(trim,'#39717a',side*5.92,.81,bench+.06,.14,.34,1.76);
        for (const leg of [-.63,.63]) box(parts,'#6f8790',side*5.90,.35,bench+leg,.31,.33,.14);
        contact(shade,side*5.87,.226,bench+.20,.89,2.15);
      }
      if (start !== 36) {
        const x=mainSide*5.02, z=start+17.7;
        box(parts,'#5b838b',x,2.27,z,.10,.60,.78);
        form(parts,'crown','#db7368',x-mainSide*.059,2.25,z,.062,.135,.128,0,Math.PI/2);
        box(parts,'#b1c8a4',x-mainSide*.064,2.397,z+.08,.044,.069,.18,.2);
      }
      mergeColored(parts, section, tileMaterial);
      mergeColored(trim, section, accents);
      bake(shade, section);
      section.userData.range = [start, start===0 ? 51 : start+tileSpan];
      stationSections.push(section);
      scene.add(section);
    }

    function buildStationSection(start, tileMaterial, accents) {
      if (tramScene) return buildTramSection(start, tileMaterial, accents);
      const section = new T.Group();
      const pieces = new T.Group();
      const shade = new T.Group();
      const props = new Map();
      const finish = start + tileSpan;
      const contains = z => z >= start && z < finish;
      const deck = (side, from, to, outer) => {
        const lo = Math.max(start, from), hi = Math.min(finish, to);
        if (lo < hi) {
          const length = hi - lo, center = (hi + lo) / 2;
          box(pieces, '#b2a88f', side * (outer + 3.82) / 2, .099, center, outer - 3.82, .211, length);
          box(pieces, '#8e8673', side * 3.93, .115, center, .24, .24, length);
          box(pieces, '#c2b295', side * 3.93, .237, center, .24, .028, length);
        }
      };
      const crate = (x, z, size, stack = false) => {
        const height = size * .74;
        if (!queueKit(props, 'crate', x, .223, z, size, height, size * .87, x > 0 ? .14 : -.14)) {
          makeCrate(pieces, x, z, size * .80, Math.round(z * 2), .223);
        }
        if (stack) queueKit(props, 'crate', x + Math.sign(x) * .14, .223 + height, z + .14,
          size * .78, height * .77, size * .69, x > 0 ? -.17 : .17);
        contact(shade, x, .248, z + .19, size * 1.30, size * 1.48);
      };
      if (start === 0) {
        if(paintedStation) {
          orchardGate(pieces,11.8,.54);
          loadingBaskets(pieces,props,1,2.9,5);
          loadingBaskets(pieces,props,-1,12.6,4);
          loadingBaskets(pieces,props,1,23.0,3);
        }
        deck(1, 0, loadingHall.from, 7.1);
        deck(-1, 8.5, 17.2, 7.7);
        raisedLoadingBay(pieces, shade, props, 5.90, 16.95, 1.19, [7.6, 11.7, 15.25]);
        cargoVan(pieces, shade, 7.70, 14.33, 3.05, '#316da7',section);
        cargoVan(pieces, shade, 14.88, 21.42, 3.28, '#2e5e94',section);
        box(pieces, '#b29876', -4.89, .211, 14.42, 3.12, .087, 15.54);
        for (const offset of [-.87, .87]) box(pieces, '#d2b597', -4.89 + offset, .278, 14.42, .072, .069, 15.42);
        box(pieces, '#d1b79c', -3.32, .124, 13.94, .18, .247, 15.82);
        fruitSortingShed(pieces, shade, props, 24.85, 31.48);
        queueKit(props, 'tree', -7.48, .231, 17.96, 5.25, 7.05, 5.08, .32);
        const dockX = 4.16, dockStart = 25.4, dockLength = 14.6;
        const rampStart = 17.83, rampLength = dockStart - rampStart, dockTop = 1.92;
        placeStationModel(section, 'ramp', dockX, .173, rampStart, 1.59, dockTop - .173, rampLength).name = 'off-track-dock-ramp';
        placeStationModel(section, 'wagon', dockX + .03, .171, dockStart, 1.66, dockTop - .171, dockLength)
          .name = 'off-track-blue-loading-flatbed';
        box(pieces, '#f0c997', dockX + .03, dockTop + .014, dockStart + dockLength / 2, 1.66, .043, dockLength);
        box(pieces, 'loadingTrim', dockX - .805, 1.60, dockStart + dockLength / 2, .102, .52, dockLength);
        const rise = dockTop - .173;
        for (const side of [-1, 1]) {
          box(pieces, '#ec751b', dockX + side * .75, .173 + rise * .5 + .085, rampStart + rampLength * .5,
            .121, .083, Math.hypot(rampLength, rise), -Math.atan2(rise, rampLength));
        }
        for (let tile = 0; tile < 14; tile++) {
          box(pieces, '#ac7c45', dockX + .03, dockTop + .037, dockStart + (tile + .5) * dockLength / 14, 1.61, .005, .025);
          box(pieces, '#fabe65', dockX - .86, 1.59, dockStart + (tile + .5) * dockLength / 14, .027, .081, .080);
        }
        box(pieces, '#dfc29e', 3.275, .125, 26.0, .16, .25, 31.2);
        contact(shade, dockX + .05, .239, 28.0, 2.41, 21.9);
        crate(5.38, 16.4, 1.09, true);
        crate(6.18, 18.6, .91);
        crate(5.65, 23.9, 1.02, true);
        crate(6.40, 24.8, 1.11, true);
        crate(6.20, 32.0, 1.24, true);
        queueKit(props, 'crate', dockX + .19, dockTop + .039, 34.7, .90, .68, .83, -.12);
        dockRacks(pieces, 25.86, 39.72);

        const sidingX = -5.78, nose = 34.60, sidingZ = 42.30, sidingLength = 19.8;
        box(pieces, '#ae9c84', sidingX, .243, sidingZ, 3.80, .112, sidingLength);
        for (const side of [-1, 1]) box(pieces, '#d4bd9d', sidingX + side * .88, .313, sidingZ, .072, .067, sidingLength);
        for (let tie = 0; tie < 22; tie++) box(pieces, '#79513c', sidingX, .294, sidingZ - sidingLength / 2 + (tie + .5) * .90, 2.58, .047, .20);
        placeStationModel(section, 'engine', sidingX, .336, nose, 2.88, 4.03, 7.6).name = 'parked-express-display';
        placeStationModel(section, 'wagon', sidingX, .336, nose + 8.5, 3.45, 2.56, 8.9).name = 'parked-blue-siding-wagon';
        box(pieces, '#ba9e80', -3.28, .140, 36.0, .16, .28, 32.1);
        if (!paintedStation) {
        box(pieces, '#df4b17', sidingX, 1.48, nose - .093, 3.46, .37, .26);
        for (const offset of [-1.36, -.87, -.37, .37, .87, 1.36]) {
          box(pieces, '#c53b15', sidingX + offset, .85, nose - .16, .226, .77, .27, -.29);
        }
        for (const offset of [-1.20, 1.20]) {
          form(pieces, 'wheel', '#ba651c', sidingX + offset, 2.06, nose - .112, .27, .17, .27, Math.PI / 2);
          form(pieces, 'wheel', '#fff4a4', sidingX + offset, 2.06, nose - .205, .209, .084, .209, Math.PI / 2);
        }
        crate(-6.01, 23.65, 1.19, true);
        crate(-6.62, 31.18, 1.15, true);
        }
        contact(shade, sidingX, .298, 37.5, 3.87, 14.6);
        forecourtCanopy(pieces);
        loadingEaves(pieces, 2.4, 35.88, [5.10, 11.85, 19.2, 27.8, 34.5]);
        queueKit(props, 'tree', offscreenTree.x, .006, offscreenTree.z, 5.42, offscreenTree.height, 4.52, -.34);
      }

      deck(1, loadingHall.from, 68.8, 8.28);
      deck(-1, 17.2, loadingHall.to, 8.16);
      for (const [index, z] of loadingHall.leftBays.entries()) {
        if (!contains(z)) continue;
        const forecourt = index < 3;
        const height = forecourt ? 7.66 - index * .33 : 5.96 + (index % 3) * .23;
        const x = forecourt ? 4.49 - index * .12 : 3.02;
        const length = forecourt ? 5.36 : 5.19 + (index % 2) * .31;
        const width = forecourt ? 7.52 : 8.3 + (index % 2) * .60;
        const shed = placeStationModel(section, 'shed', x, .236, z, width, height, length, Math.PI / 2);
        if(paintedStation) paintedShed(shed);
        shed.name = 'near-loading-shed';
        stationSheds.push(shed);
        contact(shade, 5.77, .243, z - .10, 3.84, 7.38);
        const wallX = forecourt ? 8.02 : 7.78;
        if (!queueKit(props, 'wall', wallX, .234, z, width - .27, forecourt ? 4.05 : 3.45, .42, Math.PI / 2)) {
          box(pieces, '#c1a685', wallX, 1.96, z, .28, 3.43, width - .27);
        }
        const inset = x + length * .238;
        const nearSupport = z - width * .449;
        box(pieces, 'loadingTrim', inset, height * .47, nearSupport, .41, .16, .43);
        if (index % 2 === 0) {
          const mount = inset + .17;
          box(pieces, 'loadingTimber', mount, height * .52, nearSupport + .57, .24, .32, .21);
          box(pieces, 'cream', mount, height * .491, nearSupport + .57, .205, .184, .185);
        }
      }

      // These station doors sit overhead. The playable low beam keeps its original location.
      // A boosted runner and the camera both pass the first roof siding at height.
      for (const z of [36.7, 64.7]) if (contains(z)) loadingPortal(pieces, z, edition >= 13 ? 3.5 : 0);

      // Parked freight on the raised deck ends outside the running rails. The actual playable ramp is left at 76.5 m.
      if (start === 36) {
        raisedLoadingBay(pieces, shade, props, 40.34, 49.95, 1.36, [42.05, 46.60, 48.45]);
        raisedLoadingBay(pieces, shade, props, 50.33, 62.08, 1.27, [51.5, 55.04, 60.26]);
        loadingEaves(pieces, 35.93, 61.10, [41.20, 46.98, 53.27, 59.92]);
        cargoVan(pieces, shade, 50.02, 56.46, 3.14, '#326ca5',section);
        cargoVan(pieces, shade, 56.95, 62.02, 2.85, '#355e8d',section);
        box(pieces, '#b09e82', -4.89, .243, 55.95, 3.1, .10, 12.24);
        for (const offset of [-.85, .85]) box(pieces, '#d4bd9d', -4.89 + offset, .313, 55.95, .072, .067, 12.16);
        queueKit(props, 'tree', -7.23, .234, 53.15, 4.42, 6.73, 4.67, .40);
        deck(-1, 63.3, 72, 9.28);
        placeStationModel(section, 'wagon', -5.21, .272, 65.8, 2.74, 2.06, 6.20).name = 'parked-yard-stock';
        crate(-5.87, 64.8, .88);
        box(pieces, 'loadingIron', -3.82, .394, 69.6, .16, .36, 4.0);
        contact(shade, -5.17, .250, 69.5, 3.01, 6.85);
        raisedLoadingBay(pieces, shade, props, 64.73, 71.68, .78, [66.10, 70.4]);
        queueKit(props, 'tree', -6.78, .225, 68.51, 4.66, 6.77, 4.20, .33);
        queueKit(props, 'tree', 7.32, .229, 70.42, 4.28, 6.13, 4.04, -.24);
        for (const [z, size] of [[68.3, 1.05], [70.5, 1.15]]) crate(5.37, z, size, true);
      }
      if (start === 72) {
        for (const [x, z, height] of [[7.18, 84.8, 5.61], [9.13, 91.4, 6.12], [7.24, 105.2, 5.85]]) {
          if (!queueKit(props, 'tree', x, .017, z, height * .82, height, height * .67, -.15)) {
            orchardTree(pieces, x, z, height / 4, Math.round(z), true);
          }
          contact(shade, x + .25, .022, z + .20, 2.62, 2.90);
        }
        for (const [x,z,size] of [[5.52,90.5,.86],[6.45,93.2,1.02],[-6.37,95.6,.91]]) crate(x,z,size);
      }
      if (dressedStation) {
        const foreground = [[-1,9.7,true],[1,29.3,false],[-1,51.5,true],
          [-1,76.7,false],[1,87.2,true],[-1,98.0,false]];
        for (const [index,[side,z,orchard]] of foreground.entries()) {
          if (contains(z)) orchardApron(pieces, props, side, z, orchard, index);
        }
      }
      if (paintedStation) {
        // Siding decor never moves inside this 36 m station section. Share the mesh draws
        // across the parked train, off-track dock and cargo vans; live vehicles have their own batch.
        const cars=new T.Group();
        for(const child of [...section.children]) if(child.userData.orchardStock) cars.add(child);
        if(cars.children.length) {
          const combined=bake(cars,new T.Group());
          cars.visible=false;
          section.add(cars,combined);
          section.userData.sidingDraw={cars,combined,lastStart:Math.max(...cars.children.map(car=>car.position.z))};
        }
      }
      mergeColored(pieces, section, tileMaterial);
      bake(shade, section);
      batchKit(props, section);
      section.userData.range = [start, start === 0 ? 51 : finish];
      stationSections.push(section);
      scene.add(section);
    }

    function buildLoadingYield(tileMaterial) {
      const section = new T.Group(), pieces = new T.Group(), shade = new T.Group();
      const props = new Map();
      const start = 512;
      const yard = offset => start + offset;
      raisedLoadingBay(pieces,shade,props,yard(1),yard(33),1.13,[yard(4),yard(14),yard(23),yard(29)]);
      raisedLoadingBay(pieces,shade,props,yard(34),yard(49),.89,[yard(38),yard(43)]);
      loadingEaves(pieces,yard(1),yard(51),[4,13,22,34,43,50].map(yard));
      for (const offset of [9.2,23.8,37.5,47.3]) {
        const z = yard(offset);
        placeStationModel(section,'shed',4.72,.236,z,9.4,6.5,5.60,Math.PI/2);
        queueKit(props,'wall',7.85,.24,z,9.2,3.88,.39,Math.PI/2);
      }
      fruitSortingShed(pieces,shade,props,yard(43.3),yard(54.7));
      loadingPortal(pieces,yard(54.9));
      for (const [x,z,scale] of [[-7.35,6,6.1],[-7.70,28,6.4],[7.02,66,6.5],[-6.24,62,6.5],[-8.41,71,5.7]]) {
        queueKit(props,'tree',x,.04,yard(z),scale*.79,scale,scale*.70,.20);
        contact(shade,x,.028,yard(z),2.16,2.68);
      }
      mergeColored(pieces,section,tileMaterial);
      bake(shade,section);
      batchKit(props,section);
      section.userData.range = [start,start+76];
      stationSections.push(section);
      scene.add(section);
    }

    function stockSiding(parent, pieces, shade, props, start, engine) {
      const x = -5.58;
      const wagonStart = start + (engine ? 5.08 : 0);
      const length = engine ? 16.40 : 12.20;
      box(pieces, '#8f8778', x, .105, start + length * .48, 2.56, .229, length);
      box(pieces, '#bdb39d', -4.16, .158, start + length * .46, .36, .339, length + .8);
      for (const offset of [-.57, .57]) {
        box(pieces, '#99958e', x + offset, .227, start + length * .48, .074, .056, length);
      }
      for (let slat = 0; slat < 12; slat++) {
        box(pieces, '#6b5547', x, .207, start + (slat + .25) * length / 12, 1.66, .07, .20);
      }
      if (engine) placeStationModel(parent, 'engine', x, .26, start, 2.06, 3.04, 5.08).name = 'stationary-siding-engine';
      const wagon = placeStationModel(parent, 'wagon', x, .26, wagonStart, 1.98, 1.73, 6.42);
      wagon.name = 'stationary-siding-wagon';
      queueKit(props, 'crate', x + .26, 1.99, wagonStart + 2.81, .84, .67, .75, -.13);
      queueKit(props, 'crate', x - .20, 1.99, wagonStart + 5.04, .98, .78, .82, .22);
      box(pieces, '#c3aa79', x, .40, start - 1.20, 1.37, .28, .19);
      contact(shade, x + .16, .226, start + length * .48, 2.44, length + .30);
    }

    function buildRoadsideOrchard(tile, variant, shadeMaterial, groundShadows) {
      const rightShade = new T.Group();
      const leftShade = new T.Group();
      const leftGroundShadows = new T.Group();
      groundShadows.add(leftGroundShadows);
      tile.userData.leftGroundShadows = leftGroundShadows;
      const hasDetail = Boolean(kitPart('treeNear'));
      const placements = new Map();

      function plant(x, z, height, width, length, yaw, left, stage = 'all') {
        const tree = new T.Group();
        tree.name = left ? 'orchard-left' : 'orchard-right';
        const low = new T.Group();
        low.name = 'tripo-tree-10000';
        const detail = hasDetail ? new T.Group() : null;
        placements.clear();
        queueKit(placements, 'tree', x, .006, z, width, height, length, yaw);
        batchKit(placements, low);
        tree.add(low);
        if (detail) {
          detail.name = 'tripo-tree-30000';
          placements.clear();
          queueKit(placements, 'treeNear', x, .006, z, width, height, length, yaw);
          batchKit(placements, detail);
          detail.visible = false;
          tree.add(detail);
        }
        tile.add(tree);
        roadsideTrees.push({ tile, tree, low, detail, x, z, height, left, stage });
        const shade = left ? leftShade : rightShade;
        contact(shade, x + .06, .016, z + .05, 1.70, 1.27);
        contact(shade, x + .65, .020, z + .49, 3.18, 2.32);
        // Baked from the crown mesh, projected along the key light onto the ground.
        if (!crownMask) form(shade, 'plane', shadeMaterial, x + height * .80, .023, z + height * .61,
          height * 2.72, height * 2.08, 1, -Math.PI / 2);
      }

      if (variant === 0) {
        plant(-8.76, 24.20, 7.1, 4.99, 4.28, -.15, false, 'opening');
      }
      for (const [slot, offset] of orchardOffsets[variant].entries()) {
        if (chapterStation && slot % 2 === 1) continue;
        const key = variant * 37 + slot * 11;
        const x = -5.84 - seed(key + 55) * 2.04 - (slot === 2 ? 1.55 : 0) - (variant === 0 && slot === 1 ? 2.58 : 0);
        const z = offset + (seed(key + 19) - .5) * 2.4;
        const height = 4.40 + seed(key + 62) * 2.47;
        const width = height * (.67 + seed(key + 31) * .34);
        const length = height * (.58 + seed(key + 18) * .29);
        plant(x, z, height, width, length, (seed(key + 36) - .5) * 2.3, false, variant === 0 && slot === 0 ? 'ordinary' : 'all');
      }

      if (variant % 3 !== 0) {
        const offsets = variant % 2 ? [11.0 + variant * .9, 23.15 + variant * .77] : [8.3 + variant, 23.1 + variant * 1.4];
        for (const [slot, offset] of offsets.entries()) {
          if (chapterStation && slot > 0) continue;
          const key = variant * 53 + slot * 11;
          const x = 5.07 + seed(key + 8) * 1.38;
          const z = offset + (seed(key + 27) - .5) * 1.9;
          const height = (slot === 0 ? 3.92 : 4.89) + seed(key + 12) * 1.59;
          plant(x, z, height, height * (.76 + seed(key + 112) * .15), height * .68,
            .54 + seed(key + 38) * 1.2 + slot * 1.15, true);
        }
      }
      bake(rightShade, groundShadows);
      if (leftShade.children.length) bake(leftShade, leftGroundShadows);
    }

    function makeRailLines(parent, start, length, variant, paved, aligned = false) {
      const center = start + length * .5;
      const ties = Math.round(length / .72);
      for (const x of laneXs) {
        if (!paved) box(parent, '#a18a72', x, -.009, center, 1.65, .04, length);
        for (const offset of [-.59, .59]) {
          box(parent, tramScene ? tramColor('railWeb') : chapterStation ? '#74645b' : paved ? warmTrack ? '#66584b' : '#534b42' : 'steel',
            x + offset, .077, center, .095, .13, length);
          box(parent, tramScene ? '#ddedf5' : chapterStation ? '#bac8c5' : paved ? warmTrack ? '#c9b799' : '#d3c8b2' : 'rail',
            x + offset, .14, center, .052, .026, length);
        }
        if (aligned) {
          for (let module=0;module<length;module+=4) {
            for (const [index,phase] of RAIL_TIE_PHASE.entries()) {
              const colors = tramScene ? ['#7584dc','#7685df','#7483db'] : chapterStation ? ['#a67550','#aa7b53','#a77851']
                : warmTrack ? ['#906047','#98644b','#926247'] : ['#735343','#805d47','#795643'];
              const color=tramScene && tramPaletteIndex ? tramColor('slabSupport') : colors[(index+variant)%3];
              box(parent,color,x,tramScene?.016:.035,start+module+phase*4,tramScene?1.42:1.77,tramScene?.046:.105,
                tramScene?.143:chapterStation?.228:.285);
            }
          }
          continue;
        }
        for (let tie = 0; tie < ties; tie += 1) {
          const color = paved ? ['#685043', '#815f46', '#755143'][(tie * 5 + variant) % 3] : tie % 7 ? 'timber' : 'timberLight';
          box(parent, color, x, .035, start + (tie + .5) * length / ties, 1.77, .105, .21);
        }
      }
    }

    function buildRailSections(tile, tileMaterial, railMaterial, variant) {
      const gauge = kitPart('rail').gauge;
      const width = 1.18 / gauge.span;
      const height = .153 / gauge.top;
      const blockLength = 12;
      const moduleLength = 4;
      for (let start = 0; start < tileSpan; start += blockLength) {
        const originals = new T.Group();
        const basic = new T.Group();
        makeRailLines(originals, start, blockLength, variant, true, true);
        mergeColored(originals, basic, railMaterial);
        const detailed = new T.Group();
        const slots = new Map();
        for (let z = start + moduleLength * .5; z < start + blockLength; z += moduleLength) {
          for (const x of laneXs) queueKit(slots, 'rail', x - gauge.offset * width, 0, z, width, height, moduleLength);
        }
        batchKit(slots, detailed);
        const joins = new T.Group();
        for (let z = start + moduleLength; z <= start + blockLength; z += moduleLength) {
          for (const x of laneXs) for (const offset of [-.59, .59]) {
            box(joins, '#a99d8b', x + offset, .129, z, .075, .020, .109);
          }
        }
        mergeColored(joins, detailed, tileMaterial);
        railSections.push({ tile, start, end: start + blockLength, basic, detailed });
        tile.add(basic, detailed);
      }
    }

    function positionTrackDetails(distance) {
      for (const { tile, start, end, basic, detailed } of railSections) {
        const z = tile.position.z;
        const near = z + end >= distance - (warmTrack ? 11 : 8) && z + start <= distance + (warmTrack ? 32 : 18);
        basic.visible = !near;
        detailed.visible = near;
      }
      for (const tile of routeTiles) {
        const shoulders = tile.userData.shoulders;
        if (!shoulders) continue;
        const z = tile.position.z;
        const near = z + tileSpan >= distance - 9 && z <= distance + 26;
        for (const { basic, detailed } of shoulders) {
          basic.visible = !near;
          detailed.visible = near;
        }
      }
    }

    function marketHouse(parts, side, z, span, height, warm) {
      const x=side*10.54;
      const plaster=warm?'#edbc90':'#a8cac0';
      const roof=warm?'#d4795d':'#438679';
      box(parts,plaster,x,height*.50,z,4.52,height,span);
      for (const slope of [-1,1]) {
        box(parts,roof,x+slope*1.14,height+.28,z,2.64,.24,span+.62,0,0,-slope*.23);
      }
      box(parts,warm?'#e19878':'#68a595',side*8.19,.34,z,.22,.56,span);
      for (const offset of [-.28,.26]) {
        const front=z+offset*span;
        box(parts,'#526b7c',side*8.25,height*.54,front,.16,height*.34,span*.22);
        box(parts,'#d5dbbd',side*8.14,height*.752,front,.18,.145,span*.235);
        box(parts,warm?'#b36756':'#408777',side*8.11,height*.54,front,.12,height*.32,.11);
      }
      const front=z-span*.5-.06;
      box(parts,warm?'#976653':'#416e6b',x,1.16,front,.92,2.23,.15);
      box(parts,warm?'#e0a26c':'#72a895',x,2.37,front-.095,1.34,.13,.29);
      for (const offset of [-1.38,1.38]) {
        box(parts,'#526d7d',x+offset,height*.56,front,.66,1.06,.13);
        box(parts,warm?'#f1ce9a':'#c4d9ac',x+offset,height*.44,front-.05,.79,.16,.22);
        box(parts,warm?'#be8467':'#579a8b',x+offset,height*.56,front-.081,.066,1.06,.087);
      }
      box(parts,'#ead7ac',x,height-.22,front,4.50,.17,.16);
    }

    function marketRoofline(parts, side, z, variant) {
      const x=side*(7.97+variant*.22);
      const height=4.62+(variant%3)*.36;
      box(parts,'#adcbbe',x,height*.5,z,2.86,height,4.17);
      box(parts,'#74a69b',x,height+.04,z,3.15,.22,4.42);
      box(parts,'#a7c7b2',x,height+.40,z+.12,2.37,.52,3.34);
      box(parts,'#7da79c',x,height+.72,z+.12,2.57,.20,3.62);
      for (const offset of [-.73,.68])
        box(parts,'#779e99',x+offset,height*.74,z-2.12,.38,.56,.13);
    }

    function marketStall(parts, shade, props, side, z, length, warm) {
      const wood=warm?'#a56547':'#377d71';
      const cloth=warm?'#e17133':'#308a81';
      const sunPanel=warm?'#ffe4a8':'#eaf1cf';
      const height=warm?3.16:3.28;
      box(parts,'#d6ae84',side*5.87,.081,z,2.77,.18,length+.86);
      box(parts,warm?'#e7b08a':'#b9d1b5',side*7.11,1.50,z,.24,2.78,length);
      box(parts,wood,side*5.98,1.08,z,.67,.14,length-.43);
      box(parts,'#dcae79',side*5.98,1.165,z,.88,.085,length-.29);
      box(parts,warm?'#b77557':'#4e8e7c',side*5.60,.76,z,.10,.45,length*.73);
      for (const offset of [-.44,.44]) {
        box(parts,wood,side*4.83,height*.51,z+length*offset,.165,height-.19,.17);
        box(parts,sunPanel,side*4.83,.21,z+length*offset,.25,.28,.25);
        contact(shade,side*4.83,.18,z+length*offset+.24,.88,1.41);
      }
      const count=7;
      for (let index=0;index<count;index++) {
        const width=length/count, at=z-length*.5+(index+.5)*width;
        const color=index%2?sunPanel:cloth;
        box(parts,color,side*5.95,height,at,2.70,.123,width+.009,0,0,side*.145);
        box(parts,color,side*4.64,height-.29,at,.11,.42,width+.01);
        form(parts,'crown',color,side*4.62,height-.48,at,.057,.089,width*.48);
      }
      box(parts,warm?'#e6ab65':'#7cb4a1',side*7.05,height+.10,z,.29,.20,length+.12);
      contact(shade,side*5.56,.182,z+.20,2.62,length+.56);
      const crateZ=z+(warm?-.28:.25)*length;
      queueKit(props,'crate',side*5.13,.181,crateZ,.92,.62,.86,side*.18);
      queueKit(props,'crate',side*6.39,.177,z-length*.27,.98,.66,.82,side*.09);
      for (const offset of [-.22,.22]) {
        const bowl=z+length*offset;
        form(parts,'wheel','#c59962',side*6.02,1.245,bowl,.23,.13,.36);
        for (const [dx,dz] of [[-.065,-.13],[.07,.11],[.056,-.09]])
          form(parts,'rock',warm?'#cd604b':'#d9734e',side*(6.02+dx),1.32,bowl+dz,.083,.08,.08);
      }
    }

    function marketCourtyard(parts, shade, props, side, z, variant) {
      const x=side*6.11;
      box(parts,'#c89d83',x,.27,z,2.77,.55,5.35);
      box(parts,'#83ae92',x,.565,z,2.62,.096,5.19);
      box(parts,'#e7c29a',side*4.76,.48,z,.19,.15,5.38);
      if (variant % 2 === 0) {
        queueKit(props,'tree',side*6.62,.548,z+.38,3.70,4.55,3.32,side*.23);
        contact(shade,side*5.57,.025,z+.74,3.71,4.37);
      } else {
        for (const offset of [-1.56,.15,1.64]) {
          form(parts,'crown','#6a9e77',x,.93,z+offset,.65,.48,.59);
          form(parts,'crown','#8eae69',x+side*.27,.84,z+.15+offset,.55,.34,.50);
        }
      }
    }

    function marketGate(parts, z) {
      for (const side of [-1,1]) {
        box(parts,'#bd8f68',side*4.63,.30,z,.64,.60,.65);
        box(parts,'#498c81',side*4.63,3.43,z,.34,5.75,.35);
        box(parts,'#b7c8a3',side*4.63,6.14,z,.44,.32,.42);
      }
      box(parts,'#298279',0,6.49,z,9.82,.48,.64);
      box(parts,'#dfac65',0,6.76,z,10.03,.125,.69);
      box(parts,'#f2c982',0,6.45,z-.34,2.64,.70,.15);
      box(parts,'#3e8177',0,6.45,z-.43,2.50,.58,.12);
      for (const [x,y] of [[-.22,6.44],[.16,6.42],[.01,6.58]])
        form(parts,'crown','#e2775c',x,y,z-.52,.14,.14,.08);
      form(parts,'crown','#a3be73',.19,6.63,z-.53,.16,.06,.061,0,0,.48);
    }

    function buildMarketTiles(tileMaterial) {
      const pavement = marketPavement();
      const marketLayouts = [
        [[1,12.8,8.6],[-1,19.9,7.0],[1,29.6,8.2]],
        [[-1,7.6,9.3],[1,15.8,8.2],[-1,27.4,8.5]],
        [[1,7.2,9.6],[-1,14.5,8.0],[1,24.0,8.3]],
        [[-1,11.3,10.0],[1,25.0,9.5]],
        [[1,8.4,7.9],[-1,22.5,8.0],[1,30.3,6.0]],
        [[-1,8.0,10.4],[1,15.0,8.7],[-1,27.4,8.2]],
      ];
      for (const [variant, stalls] of marketLayouts.entries()) {
        const tile=new T.Group(), parts=new T.Group(), shade=new T.Group(), groundShadows=new T.Group();
        const props=new Map();
        tile.name='market-street';
        form(tile,'plane',pavement,0,.017,tileSpan*.5,20.5,tileSpan,1,-Math.PI/2);
        box(parts,'#c7c3a3',0,-.105,tileSpan*.5,72,.21,tileSpan);
        for (const [index,[side,z,length]] of stalls.entries())
          marketStall(parts,shade,props,side,z,length,(variant+index)%2===1);
        const side=variant%2?1:-1;
        marketCourtyard(parts,shade,props,side,variant%3?29.05:5.68,variant);
        marketHouse(parts,side,11.63,13.62,4.70+(variant%3)*.42,variant%2===0);
        marketHouse(parts,-side,27.73,11.22,4.32+(variant%3)*.38,variant%2>0);
        marketRoofline(parts,-side,variant%2?6.5:19.75,variant);
        for (const [edge,z] of [[side,17.25],[-side,32.31]]) {
          box(parts,'#837e73',edge*4.23,.021,z,.22,.018,.53);
          for (const offset of [-.15,0,.15]) box(parts,'#aa9983',edge*4.23,.034,z+offset,.15,.012,.034);
        }
        mergeColored(parts,tile,tileMaterial);
        bake(shade,groundShadows);
        batchKit(props,tile);
        tile.add(groundShadows);
        tile.userData.groundShadows=groundShadows;
        scene.add(tile);
        routeTiles.push(tile);
      }
      const arch = new T.Group();
      marketGate(arch,0);
      marketArrival = new T.Group();
      marketArrival.name='market-arrival';
      mergeColored(arch,marketArrival,tileMaterial);
      marketArrival.visible=false;
      scene.add(marketArrival);
    }

    function buildRouteTiles() {
      const tileMaterial = landscapeMaterial({ vertexColors: true });
      if (marketScene) return buildMarketTiles(tileMaterial);
      const paving = useStationArt ? tramScene ? tramSlabMaterial() : yardMaterial() : null;
      let orchardBed;
      if (paintedBallast) {
        tracked(textures,paintedBallast);
        paintedBallast.colorSpace=T.SRGBColorSpace;
        paintedBallast.wrapS=paintedBallast.wrapT=T.RepeatWrapping;
        paintedBallast.repeat.set(2.12,8);
        paintedBallast.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
        orchardBed=tracked(materials,new T.MeshLambertMaterial({map:paintedBallast,color:'#ffdfbf'}));
        addFruitStationShade(orchardBed,chapterStation?.73:1.16);
        if (chapterStation) {
          const shade=orchardBed.onBeforeCompile;
          orchardBed.onBeforeCompile=(shader,device)=>{
            shade.call(orchardBed,shader,device);
            shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
              diffuseColor.rgb = mix(vec3(.52,.395,.275), diffuseColor.rgb, .26);`);
          };
          orchardBed.customProgramCacheKey=()=> 'orchard-chapter-bed';
        }
      }
      const highRail = !chapterStation && kitPart('rail');
      const railMaterial = highRail ? distantRailMaterial() : null;
      const treeKit = !tramScene && kitPart('tree');
      const orchardShade = treeKit ? treeShadowMaterial() : null;
      const railShadow = paving && !tramScene ? railShadowMaterial(!highRail) : null;
      for (let variant = 0; variant < 6; variant += 1) {
        const tile = new T.Group();
        const pieces = new T.Group();
        const shade = new T.Group();
        const groundShadows = paving ? new T.Group() : null;
        if (groundShadows) {
          tile.add(groundShadows);
          tile.userData.groundShadows = groundShadows;
        }
        if (treeKit) buildRoadsideOrchard(tile, variant, orchardShade, groundShadows);
        if (tramScene) {
          const trim = new T.Group();
          box(pieces,tramColor('foundation'),0,-.26,tileSpan*.5,120,.48,tileSpan);
          for (const side of [-1,1]) {
            box(pieces,tramColor('shoulder'),side*6.02,-.022,tileSpan*.5,3.19,.064,tileSpan);
            box(pieces,tramColor('curb'),side*4.47,.065,tileSpan*.5,.24,.181,tileSpan);
            box(pieces,tramColor('curbLip'),side*4.47,.159,tileSpan*.5,.247,.016,tileSpan);
            for (const z of [7.4,24.9]) box(trim,tramColor('stripe'),side*4.48,.173,z+side*2.2,.137,.011,6.9);
          }
          const side = variant % 2 ? -1 : 1;
          const distance = 10.7 + (variant % 3)*1.9;
          const z = 12.4 + (variant % 3)*5.2;
          box(pieces,tramColor(variant%3===0 ? 'fartherWarm' : 'fartherCool'),side*distance,1.83,z,3.32,3.68,15.4);
          box(pieces,tramColor('fartherRoof'),side*distance,3.61,z,3.82,.31,16.2);
          box(pieces,tramPaletteIndex ? tramColor('fartherRoof') : '#96bbe5',side*(distance-1.68),2.33,z,.06,1.08,9.8);
          box(pieces,tramColor('fartherFar'),-side*15.3,1.14,z+3.2,3.60,2.31,11.8);
          const farAccent = tramPaletteIndex ? tramColor(variant%3===0 ? 'shelterAlt' : 'shelter') : variant%3===0 ? '#dc9b71' : '#489ac1';
          box(trim,farAccent,side*(distance-1.73),2.33,z-3.57,.085,.16,3.7);
          mergeColored(trim,tile,tileMaterial);
        } else if (paving) {
          box(pieces, '#8a8755', 0, -.26, tileSpan / 2, 120, .48, tileSpan);
          box(pieces, '#8d836d', -5.62, -.02, tileSpan / 2, 2.39, .058, tileSpan);
          box(pieces, '#8d8069', 5.99, -.024, tileSpan / 2, 3.18, .066, tileSpan);
          for (const x of [-4.49, -6.86, 4.48]) {
            box(pieces, '#665d49', x, -.12, tileSpan / 2, .50, .33, tileSpan);
            const highShoulder = Math.abs(x) < 4.51 && kitPart('shoulder');
            const basicBlocks = highShoulder ? new T.Group() : pieces;
            for (let block = 0; block < 31; block += 1) {
              const key = block * 7 + variant * 3 + Math.round(x);
              const tone = ['#a59b86', '#aca490', '#b4ad9a', '#908674'][Math.floor(seed(key) * 4)];
              const z = (block + .5) * tileSpan / 31;
              const height = .235 + seed(key + 6) * .075;
              box(basicBlocks, tone, x, height * .5 - .028, z, .47 + seed(key + 24) * .11, height, 1.145, 0, seed(key + 14) * .035 - .018);
            }
            if (highShoulder) {
              const basic = new T.Group();
              const detailed = new T.Group();
              const slots = new Map();
              mergeColored(basicBlocks, basic, tileMaterial);
              for (let z = 3; z < tileSpan; z += 6) queueKit(slots, 'shoulder', x, -.035, z, .52, .29, 6);
              batchKit(slots, detailed);
              (tile.userData.shoulders ||= []).push({ basic, detailed });
              tile.add(basic, detailed);
            }
          }
        } else box(pieces, 'orchard', 0, -.23, tileSpan / 2, 120, .42, tileSpan);
        if (paving) {
          form(tile, 'plane', orchardBed || paving, 0, .017, tileSpan / 2, 8.68, tileSpan, 1, -Math.PI / 2);
          if (railShadow) form(groundShadows, 'plane', railShadow, 0, .019, tileSpan / 2, 8.68, tileSpan, 1, -Math.PI / 2);
        } else box(pieces, 'gravel', 0, -.13, tileSpan / 2, 8.68, .25, tileSpan);
        if (highRail) buildRailSections(tile, tileMaterial, railMaterial, variant);
        else makeRailLines(pieces, 0, tileSpan, variant, Boolean(paving), chapterStation);
        for (const side of [-1, 1]) {
          if (!paving || side > 0) box(pieces, 'sandstone', side * 4.4, -.03, tileSpan / 2, .22, .11, tileSpan);
        }
        let exteriorPieces;
        if (paving) {
          mergeColored(pieces, tile, tileMaterial);
          pieces.clear();
          exteriorPieces = new T.Group();
          tile.add(exteriorPieces);
          tile.userData.exterior = exteriorPieces;
        }
        if (!tramScene && variant % 3 === 0) {
          if (useStationArt) {
            const props = new Map();
            box(pieces, '#b9ad96', 6.04, .092, 17.7, 4.59, .214, 31.7);
            for (const start of [5.1, 11.65, 18.20, 24.75]) {
              placeStationModel(exteriorPieces, 'shed', 3.44, .207, start, 6.57, 5.65, 4.88, Math.PI / 2);
              queueKit(props, 'wall', 6.90, .207, start, 6.56, 3.20, .42, Math.PI / 2);
              contact(shade, 5.37, .222, start + .52, 3.42, 6.26);
            }
            if (variant === 3) stockSiding(exteriorPieces, pieces, shade, props, 8.2, false);
            batchKit(props, exteriorPieces);
            for (const [x, z, size] of [[5.33, 8.35, .91], [6.61, 8.52, .68], [5.31, 24.8, .88]]) {
              makeCrate(pieces, x, z, size, Math.round(z * 2) + variant);
              contact(shade, x + .25, .014, z + .16, 1.6 * size, 1.5 * size);
            }
            for (let row = 0; row < 5; row += 1) {
              if (treeKit && row % 2 === 0) continue;
              const x = treeKit ? -13.2 : row % 2 ? -6.1 : -7.7;
              const z = 3 + row * 6.8;
              orchardTree(pieces, x, z, 1.03 + seed(row + variant) * .32, row + variant);
              if (!treeKit) contact(shade, x + 1.37, .021, z + 1.1, 4.9, 4.35);
            }
          } else {
            for (let bay = 0; bay < 3; bay += 1) makeShedBay(pieces, -1, 3.8 + bay * 8.05, variant + bay);
            for (let row = 0; row < 5; row += 1) orchardTree(pieces, 7.5, 3 + row * 6.8, 1, row + variant);
          }
        } else if (!tramScene) {
          for (let row = 0; row < 6; row += 1) {
            const side = row % 2 ? 1 : -1;
            const key = variant * 73 + row;
            const z = 2.5 + row * 5.4;
            const distantOrchard = Boolean(treeKit);
            const x = side * ((distantOrchard ? (side < 0 ? 13 : 10.1) : paving ? 5.9 : 6.5) + seed(key) * 2.0);
            if (!treeKit || side < 0 || row === 3) {
              orchardTree(pieces, x, z, (distantOrchard ? .74 : .85) + seed(key + 56) * .26, key, distantOrchard);
              if (paving && !distantOrchard) contact(shade, x + 1.05, .020, z + 1.0, 4.55, 3.85);
            }
            if (treeKit && side > 0 && row !== 3) {
              box(pieces, row === 1 ? '#9b8a6b' : '#817052', 5.35, .028, z + 1.5, 1.25, .075, 2.13);
            }
            if (row % 3 === 1) {
              makeCrate(pieces, -side * 5.6, z, .88, key);
              if (paving) contact(shade, -side * 5.6 + .24, .015, z + .17, 1.47, 1.25);
            }
          }
          if (variant % 3 === 2) {
            box(pieces, '#788456', 9.0, -.007, tileSpan / 2, 1.34, .034, tileSpan);
          }
        }
        mergeColored(pieces, exteriorPieces || tile, tileMaterial);
        if (shade.children.length) bake(shade, exteriorPieces || tile);
        scene.add(tile);
        routeTiles.push(tile);
      }
      if (useStationArt) {
        for (const start of [0,36,72]) buildStationSection(start,tileMaterial,tileMaterial);
        const decorate = tramScene ? (slots, model, ...params) => ['tree','crate'].includes(model)
          ? false : queueKit(slots,model,...params) : queueKit;
        const frontage = tramScene ? () => {} : orchardApron;
        const baskets = tramScene ? () => {} : loadingBaskets;
        const stationHue = color => {
          const entry = typeof color === 'string' && Object.hasOwn(tramStationRoles,color) ? tramStationRoles[color] : null;
          if (!entry) return color;
          return tramPaletteIndex ? tramColor(entry[1]) : entry[0];
        };
        const stationBox = tramScene ? (parent, color, ...size) => box(parent,stationHue(color),...size) : box;
        const stationForm = tramScene ? (parent, kind, color, ...size) => form(parent,kind,stationHue(color),...size) : form;
        postCourse = window.LycheeV7PostCourseArt?.create({
          THREE:T, scene, course:window.LycheeV6Course, tileMaterial, presentationVersion,
          helpers:{box:stationBox,form:stationForm,queueKit:decorate,batchKit,contact,mergeColored,bake,placeStationModel,placeOrchardCar,
            loadingEaves,raisedLoadingBay,loadingPortal,fruitSortingShed,cargoVan,orchardApron:frontage,orchardGate,loadingBaskets:baskets,freightDoorMaterial,paintedShed},
        });
        if (!postCourse && window.LycheeV6Course) buildLoadingYield(tileMaterial);
      }
    }

    function positionRouteTiles(distance) {
      const first = Math.floor((distance - 14) / tileSpan);
      if (routeTileIndex === first) return;
      routeTileIndex = first;
      for (let index = first; index < first + routeTiles.length; index += 1) {
        const variant = (index % routeTiles.length + routeTiles.length) % routeTiles.length;
        const tile = routeTiles[variant];
        tile.position.z = index * tileSpan;
        if (tile.userData.exterior) tile.userData.exterior.visible = index < -1 || index >= 3 && !postCourse;
        if (tile.userData.leftGroundShadows) tile.userData.leftGroundShadows.visible = index >= 3;
      }
    }

    const sky = customScene ? buildClearBackdrop() : buildSky();
    const hills = customScene ? null : createHills();
    if (endless) buildRouteTiles();
    else buildScenery();

    function buildClearBackdrop() {
      const horizon = new T.Color(marketScene ? '#dceee9' : tramColor('horizon'));
      const top = new T.Color(marketScene ? '#77bce9' : tramColor('sky'));
      const cloud = new T.Color(marketScene ? '#f8f2d9' : '#eaf5ff');
      const paint = tracked(materials,new T.ShaderMaterial({
        uniforms: {horizon:{value:horizon},top:{value:top},cloud:{value:cloud}},
        depthWrite:false,
        vertexShader:`varying vec2 point;
          void main(){point=uv;gl_Position=vec4(position.xy*2.0,.999,1.);}`,
        fragmentShader:`varying vec2 point;
          uniform vec3 horizon,top,cloud;
          void main(){
            vec3 sky=mix(horizon,top,smoothstep(.46,1.,point.y));
            vec2 streak=(point-vec2(.22,.83))*vec2(2.5,22.0);
            vec2 low=(point-vec2(.77,.71))*vec2(3.6,32.0);
            float haze=exp(-dot(streak,streak))* ${marketScene ? '.34' : '.18'}+exp(-dot(low,low))* ${marketScene ? '.23' : '.16'};
            gl_FragColor=vec4(mix(sky,cloud,haze),1.);
            #include <colorspace_fragment>
          }`,
      }));
      const paper = new T.Mesh(shape('plane'),paint);
      paper.frustumCulled=false;
      paper.renderOrder=-99;
      scene.add(paper);
      return paper;
    }

    function showDistancePainting(texture, orchard) {
      tracked(textures, texture);
      if (orchard) texture.colorSpace = T.SRGBColorSpace;
      const paperSky = tracked(materials, new T.ShaderMaterial({
        uniforms: orchard ? distanceUniforms : { painting: { value: texture } },
        depthWrite: false,
        vertexShader: `varying vec2 point;
          void main() { point=uv; gl_Position=vec4(position.xy*2.0,0.999,1.0); }`,
        fragmentShader: orchard ? `${distanceSampling} varying vec2 point;
          void main() {
            gl_FragColor=vec4(orchardAt(point),1.);
            #include <colorspace_fragment>
          }` : `uniform sampler2D painting; varying vec2 point;
          void main() {
            vec2 view=vec2(0.5+(point.x-0.5)*0.69,clamp((point.y-0.38)*1.58,0.0,1.0));
            gl_FragColor=texture2D(painting,view);
          }`,
      }));
      const paper = new T.Mesh(shape('plane'), paperSky);
      paper.frustumCulled = false;
      paper.renderOrder = -99;
      sky.visible = false;
      hills.visible = false;
      scene.add(paper);
    }

    if (distancePainting?.orchard || distancePainting?.fallback) {
      showDistancePainting(distancePainting.orchard || distancePainting.fallback, Boolean(distancePainting.orchard));
    } else if (!useStationArt && scriptRoot.protocol !== 'file:') {
      loadTexture(oldPainting).then((texture) => {
        if (!texture) return;
        if (disposed) texture.dispose();
        else showDistancePainting(texture, false);
      });
    }

    function makeTrain(parent, model) {
      const width = model.width;
      const height = model.height;
      const length = model.end - model.start;
      const moving = model.type === 'moving';
      const color = moving ? 'fruit' : 'jade';
      const panel = moving ? '#f0a15f' : '#7cb092';
      const trim = moving ? '#8c493d' : '#37645a';
      const center = length / 2;
      const axleY = Math.min(.34, height * .16);
      const deckStart = axleY + .2;
      const bodyY = height - deckStart - .19;
      const bodyCenter = deckStart + bodyY / 2;
      box(parent, 'ink', 0, axleY + .1, center, width * .8, .22, length);
      box(parent, color, 0, bodyCenter, center, width, bodyY, length - .06);
      box(parent, trim, 0, height - .106, center, width * 1.01, .165, length - .04);
      box(parent, moving ? 'gold' : 'paleLeaf', 0, height - .022, center, width * .88, .045, length - .22);
      const compartments = Math.max(1, Math.floor(length / 2.2));
      for (let bay = 0; bay < compartments; bay += 1) {
        const z = (bay + .5) * length / compartments;
        box(parent, trim, 0, height - .014, z, width * .94, .028, .068);
        for (const side of [-1, 1]) {
          const x = side * (width * .5 + .009);
          box(parent, panel, x, bodyCenter + .06, z, .032, bodyY * .66, length / compartments * .86);
          box(parent, trim, x + side * .01, deckStart + .08, z, .045, .13, length / compartments * .94);
          if (bay % 2 === 0) {
            form(parent, 'wheel', 'ink', side * width * .38, axleY, z - .46, axleY, .19, axleY, 0, 0, Math.PI / 2);
            form(parent, 'wheel', 'ink', side * width * .38, axleY, z + .46, axleY, .19, axleY, 0, 0, Math.PI / 2);
          }
          if (bay % 3 === (moving ? 0 : 2)) {
            box(parent, 'cream', x + side * .022, bodyCenter + .16, z, .044, .42, .62);
            for (const offset of [-.16, .16]) {
              form(parent, 'ball', 'fruit', x + side * .048, bodyCenter + .12, z + offset, .03, .105, .105);
            }
            form(parent, 'rock', 'leaf', x + side * .049, bodyCenter + .26, z - .03, .03, .075, .145, 0, -.25, .15);
          }
        }
      }
      for (const end of [0, length]) {
        box(parent, trim, 0, deckStart + .05, end, width * 1.025, .21, .133);
        box(parent, '#c8a77e', 0, bodyCenter + .42, end, width * .76, .20, .057);
      }
      if (moving) {
        box(parent, 'cream', 0, bodyCenter + .11, -.025, width * .89, bodyY * .79, .113);
        box(parent, 'slate', 0, bodyCenter + .37, -.092, width * .65, .41, .055);
        box(parent, '#73a292', -width * .12, bodyCenter + .42, -.122, width * .38, .2, .018);
        for (const spacing of [-.30, .30]) {
          const x = width * spacing;
          form(parent, 'ball', 'darkGold', x, deckStart + .44, -.081, .205, .205, .09);
          form(parent, 'ball', 'glint', x, deckStart + .44, -.163, .153, .153, .04, 0, 0, 0, 'glow');
        }
        for (let line = 0; line < 3; line += 1) {
          box(parent, 'ink', 0, deckStart + .39 - line * .076, -.097, width * .24, .026, .06);
        }
      } else {
        box(parent, 'cream', 0, bodyCenter + .04, -.025, width * .66, .36, .06);
        for (const offset of [-.26, .26]) {
          box(parent, 'leaf', width * offset, bodyCenter + .04, -.058, .09, .22, .044, 0, 0, Math.PI / 4);
        }
      }
    }

    function makeRamp(parent, model) {
      const length = model.end - model.start;
      const descending = model.descending === true;
      const along = fraction => length * (descending ? 1 - fraction : fraction);
      const yaw = descending ? Math.PI : 0;
      const pitch = Math.atan2(model.height, length) * (descending ? -1 : 1);
      if (useStationArt) {
        placeStationModel(parent, 'ramp', 0, 0, along(0), model.width, model.height, length, yaw);
        if (chapterStation) {
          const width=model.width, rise=model.height, span=Math.hypot(length,rise);
          box(parent,'#bd996e',0,rise*.50+.027,length*.5,width*.98,.031,span,-pitch);
          for (const side of [-1,1]) {
            const edge=side*width*.442;
            box(parent,'#376b61',edge,rise*.50+.050,length*.5,width*.091,.057,span,-pitch);
            box(parent,'#edb16d',edge,rise*.50+.084,length*.5,width*.043,.017,span,-pitch);
          }
          box(parent,'#e7ba80',0,.047,along(.065),width*.89,.035,span*.114,-pitch);
          for (const depth of [.15,.37,.62,.89]) {
            box(parent,'#ab885f',0,rise*depth+.045,along(depth),width*.83,.010,.043,-pitch);
          }
          for (const depth of [.24,.51,.76]) {
            form(parent,'chevron','#fff0c9',0,rise*depth+.054,along(depth),width*.55,1,.69,-pitch,0,0,'glow');
          }
          contact(parent,0,.022,along(.58),width*1.12,length*1.06);
          return;
        }
        const stripes = Math.max(1, Math.floor(model.width / .35));
        for (let index = 0; index < stripes; index += 1) {
          const x = ((index + .5) / stripes - .5) * model.width * .91;
          box(parent, index % 2 ? '#594536' : '#edca84', x, .093, along(.22 / length), model.width / stripes * .96, .035, .235, -pitch);
        }
        for (const depth of [.17, .40, .64, .84]) {
          form(parent, 'chevron', '#ffe0a0', 0, model.height * depth + .038, along(depth),
            model.width * .53, 1, .83, -pitch, 0, 0, 'glow');
        }
        for (const offset of [-1.15, -2.13, -3.1]) {
          form(parent, 'chevron', '#edcb8a', 0, .105, along(offset / length), model.width * .54, 1, .61, 0, 0, 0, 'glow');
        }
        if (model.x < -.6) {
          form(parent, 'chevron', '#ffdd98', -model.width * .64, .098, along(-3.3 / length),
            .61, 1, .90, 0, Math.PI / 2, 0, 'glow');
        }
        contact(parent, .32, .02, along(.56), model.width * 1.38, length * 1.1);
        return;
      }
      form(parent, 'ramp', 'timber', 0, 0, along(0), model.width, model.height, length, 0, yaw);
      const boards = Math.ceil(length / .46);
      for (let index = 0; index < boards; index += 1) {
        const fraction = (index + .5) / boards;
        box(parent, index % 3 ? 'timberLight' : 'sandstone', 0, model.height * fraction, along(fraction),
          model.width * .94, .05, length / boards * .94, -pitch);
      }
      for (const side of [-1, 1]) {
        box(parent, 'darkGold', model.width * .47 * side, model.height * .5 + .055, length * .5,
          .105, .115, Math.hypot(length, model.height), -pitch);
      }
      for (const depth of [.20, .43, .67]) {
        for (const side of [-1, 1]) {
          box(parent, 'cream', side * model.width * .15, model.height * depth + .045,
            along(depth) - .075, model.width * .36, .04, .10, -pitch, side * -.55);
        }
      }
    }

    function makeBarrier(parent, model) {
      if (edition >= 14) {
        makeOrchardBarrier(parent, model);
        return;
      }
      const beam = model.type === 'beam';
      if (beam && expressDimensions) {
        makeClearanceGate(parent, model);
        return;
      }
      const width = model.width;
      const height = model.height;
      const underside = model.y || 0;
      const tallest = underside + height;
      const depth = Math.max(.26, model.end - model.start);
      const z = depth / 2;
      const face = beam ? 'darkTile' : 'warning';
      box(parent, face, 0, underside + height * .53, z, width, height * .91, depth);
      box(parent, 'cream', 0, tallest - .025, z, width * 1.01, .055, depth * 1.02);
      for (const side of [-1, 1]) {
        const x = side * width * .46;
        box(parent, face, x, tallest / 2, z, .19, tallest, .27);
        box(parent, 'ink', x, .095, z, .42, .18, depth * 1.02);
      }
      for (const side of [-1, 1]) {
        box(parent, 'cream', side * width * .17, underside + height * .50, -.02,
          width * .42, Math.min(.115, height * .22), .049, 0, 0, side * (beam ? 1 : -1) * .48);
      }
      if (beam) {
        box(parent, 'gold', 0, underside + .028, -.025, width * .88, .065, .061);
        form(parent, 'ball', 'glint', width * .44, tallest - .12, -.035, .105, .105, .05, 0, 0, 0, 'glow');
      }
    }

    function makeOrchardBarrier(parent, model) {
      const {width, height, start, end} = model;
      const depth = end - start;
      const beam = model.type === 'beam';
      if (chapterStation) {
        const base=beam ? model.y : height*.14;
        const fascia=beam ? height : height-base;
        const support=beam ? model.postWidth ?? .20 : width*.12;
        const casing=beam ? '#315850' : '#963e32';
        const face=beam ? '#477d70' : '#d6754d';
        const edge='#f5d493';
        const ink='#fff0cb';
        box(parent,casing,0,base+fascia*.50,depth*.50,width,fascia,depth);
        for (const side of [-1,1]) {
          box(parent,casing,side*(width-support)*.5,base*.5,depth*.5,support,base,depth);
          // Keep the whole painted front within the true opening and collision height.
          box(parent,face,0,base+fascia*.56,side<0?.015:depth-.015,width*.94,fascia*.72,.031);
          const lineHeight=Math.min(fascia*.20,.13);
          box(parent,edge,0,base+lineHeight*.51,side<0?.012:depth-.012,width*.97,lineHeight,.025);
          box(parent,beam?'#c49862':ink,0,base+fascia-lineHeight*.45,side<0?.014:depth-.014,width*.97,lineHeight*.86,.026);
          for (const hand of [-1,1]) {
            const arm=width*.27, angle=(beam ? .41 : -.31)*hand;
            box(parent,ink,hand*arm*.46,base+fascia*.54,side<0?.004:depth-.004,
              arm,Math.min(.095,fascia*.17),.019,0,0,angle);
          }
        }
        contact(parent,0,.013,depth*.58,width*1.06,depth+.28);
        return;
      }
      const clearance = beam ? model.y : height * .34;
      const signHeight = beam ? height : height - clearance;
      const crest = clearance + signHeight;
      const post = beam ? model.postWidth ?? .20 : .16;
      const rim = beam ? .105 : .073;
      const faceWidth = width - .12;
      const edge = beam ? '#255753' : paintedStation ? '#663128' : '#853b32';
      const face = beam ? '#207871' : paintedStation ? '#c54b31' : '#ce533b';
      // The foremost and rearmost faces match the play volume. The warm lower rail and
      // cool overhead sign keep opposite silhouettes when both occupy the same screen.
      for (const side of [-1,1]) {
        const x = side * (width-post) / 2;
        box(parent,edge,x,clearance / 2,depth*.5,post,clearance,depth);
        box(parent,'#edb96b',x,clearance*.67,depth*.5,post*.89,.085,depth);
      }
      box(parent,edge,0,clearance+signHeight/2,(depth+.04)*.5,width,signHeight,depth-.04);
      box(parent,face,0,clearance+signHeight/2,.030,faceWidth,signHeight-rim*.9,.031);
      box(parent,beam?'#f1ab56':'#ffcf7d',0,clearance+rim*.5,.019,width,rim,.037);
      box(parent,beam?'#ebbc79':'#f09b55',0,crest-rim*.5,.019,width,rim,.037);
      const fastener = beam ? .099 : .068;
      for (const side of [-1,1]) {
        for (const y of [clearance+rim*.77,crest-rim*.77]) {
          const x=side*(width*.5-fastener*1.18);
          form(parent,'wheel','#6f5940',x,y,.014,fastener,.021,fastener,Math.PI/2);
          form(parent,'wheel','#d3bc8b',x,y,.005,fastener*.69,.008,fastener*.69,Math.PI/2);
        }
      }
      for (const h of (beam ? [.37,.65] : paintedStation ? [.37,.66] : [.50])) {
        const ang = beam ? .59 : paintedStation ? .38 : .31;
        const center = width * (beam ? .151 : paintedStation ? .174 : .138);
        for (const side of [-1,1]) {
          box(parent,'#ffefc2',side*center,clearance + h*signHeight,.007,
            center*2/Math.cos(ang),beam?.18:paintedStation?.102:.118,.014,0,0,side*(beam?ang:-ang));
        }
      }
      contact(parent,.09,.013,depth*.64,width*1.05,depth+.25);
    }

    function buildFreightObstacle(group, model) {
      const { width:w, height:h }=model, d=model.end-model.start;
      const parts=new T.Group(), crates=new Map();
      const paint=(color,x,y,z,sx,sy,sz,rx=0,rz=0)=>box(parts,color,x,y,z,sx,sy,sz,rx,0,rz);
      const crate=(x,y,z,width,height,depth)=>queueKit(crates,'crate',x,y,z,width,height,depth);
      const wood='#ac6838', light='#dda65f', iron='#285c67', band='#4f9293', brass='#dca449';
      if (model.variant==='fruit-crates') {
        // A shallow pallet with two full baskets. The top slat is also the playable jump height.
        paint('#815a3a',0,h*.077,d*.5,w,h*.154,d);
        for (const side of [-1,1]) {
          const x=side*w*.247;
          crate(x,h*.154,d*.51,w*.46,h*.756,d*.91);
          for (const dx of [-.198,.198]) {
            paint(wood,x+dx*w,h*.485,d*.51,w*.043,h*.79,d*.98);
          }
          for (const [row,tint] of [light,'#db8c44',light].entries()) {
            paint(tint,x,h*(.25+.159*row),d*.035,w*.468,h*.115,d*.07);
          }
          for(let k=0;k<4;k++) {
            const radius=Math.min(.084,d*.205);
            form(parts,'crown',k%2?'#dd4f36':'#be3834',x+w*(k-1.5)*.09,h-radius,d*(k%2?.54:.47),
              radius,radius,radius);
          }
        }
        paint('#cd9054',0,h*.963,d*.893,w,h*.074,d*.16);
        for (const side of [-1,1]) {
          paint('#b16b32',side*(w*.5-.031),h*.51,d*.5,.062,h*.98,d);
          paint(brass,side*(w*.5-.031),h*.69,d*.035,.057,.052,d*.07);
        }
      } else if (model.variant==='sorting-rack') {
        const clear=model.y, post=model.postWidth, opening=w-2*post;
        const top=clear+h;
        for(const side of [-1,1]){
          const x=side*(w-post)/2;
          paint(iron,x,top/2,d/2,post,top,d);
          paint('#91b5a4',x,clear*.38,d*.055,post*.86,clear*.36,d*.10);
        }
        // The full-width sorting chute starts precisely above the opening. Its lower lip reads at speed.
        paint('#356c72',0,clear+h*.51,d*.77,opening,h*.98,d*.44);
        paint('#ce9d54',0,clear+.086,d*.5,w,.172,d);
        paint('#a7c5ab',0,clear+h*.94,d*.50,w,h*.12,d);
        for(const y of [.22,.53]){
          paint(band,0,clear+h*y,d*.326,opening,h*.31,d*.62);
          for(const side of [-1,1]){
            const x=side*opening*.226;
            paint('#94bda6',x,clear+h*(y+.075),d*.027,opening*.435,.062,d*.05);
          }
        }
        // Worn pale downward marking sits on the frame, below the bins.
        for(const side of [-1,1]){
          const angle=.40,half=opening*.145;
          paint('#fff1b9',side*half,clear+h*.18,d*.014,2*half/Math.cos(angle),h*.054,d*.025,0,side*angle);
        }
        for(const side of [-1,1]){
          crate(side*opening*.244,clear+h*.65,d*.50,opening*.455,h*.277,d*.88);
          paint(brass,side*opening*.244,clear+h*.676,d*.036,opening*.428,h*.047,d*.068);
        }
      } else if (model.variant==='loading-cart') {
        const tire=Math.min(h*.119,d*.20);
        for(const side of [-1,1]){
          for(const rz of [.215,.785]){
            const x=side*(w*.50-.095);
            form(parts,'wheel','#343e40',x,tire,d*rz,tire,.16,tire,0,0,Math.PI/2);
            form(parts,'wheel','#dba858',x+side*.077,tire,d*rz,tire*.53,.035,tire*.53,0,0,Math.PI/2);
          }
        }
        paint(iron,0,tire*1.61,d*.5,w,.233,d);
        paint(band,0,tire*1.92,d*.5,w*.995,.139,d*.992);
        paint('#dca958',0,tire*2.04,d*.05,w*.98,.091,d*.1);
        const base=tire*1.92+.070,load=h-base;
        for(const side of [-1,1]) crate(side*w*.246,base,d*.52,w*.475,load*.485,d*.83);
        crate(0,base+load*.467,d*.52,w*.886,load*.483,d*.82);
        for(const side of [-1,1]) {
          const x=side*w*.36;
          paint('#bc7443',x,base+load*.47,d*.102,w*.066,load*.94,d*.07);
          paint('#e5bc6e',x,base+load*.956,d*.51,w*.068,load*.055,d*.87);
          paint('#447b80',side*(w*.5-.045),(base+h)*.50,d*.90,.09,h-base,d*.14);
        }
        paint('#497b79',0,h-.059,d*.90,w,.118,d*.15);
        paint('#9a633c',0,base+load*.35,d*.08,w*.95,.132,d*.11);
      } else return false;

      if (paintedStation && model.type==='hurdle') {
        const plateY=h*.57, plateWidth=w*.55, plateHeight=Math.min(.37,h*.49);
        paint('#792f26',0,plateY,.014,plateWidth,plateHeight,.024);
        for (const side of [-1,1]) {
          paint('#fff1bc',side*plateWidth*.155,plateY,.004,plateWidth*.329,.088,.012,0,-side*.34);
        }
      }
      obstaclePaint ??= landscapeMaterial({vertexColors:true});
      mergeColored(parts,group,obstaclePaint);
      batchKit(crates,group);
      contact(group,0,.012,d*.50,w*1.13,d+.28);
      return true;
    }

    function makeClearanceGate(parent, { width, height, y: clearance, start, end, postWidth = .20 }) {
      const depth = end - start;
      const halfDepth = depth / 2;
      const crest = clearance + height;
      const faceDepth = .05;
      box(parent, '#8d422b', 0, clearance + height / 2, (depth + faceDepth) / 2, width, height, depth - faceDepth);
      box(parent, '#a65e38', 0, crest - .16, faceDepth / 2, width, .30, faceDepth);
      for (const side of [-1, 1]) {
        const edge = side * (width - postWidth) * .5;
        box(parent, '#583e37', edge, clearance / 2, halfDepth, postWidth, clearance, depth);
        box(parent, '#b86e45', edge, clearance + height * .5, faceDepth / 2, postWidth, height, faceDepth);
      }
      box(parent, '#493934', 0, clearance + .088, faceDepth / 2, width - .02, .176, faceDepth);
      box(parent, '#e7af53', 0, clearance + .214, faceDepth / 2, width - .02, .072, faceDepth);
      for (const center of [-width * .228, width * .228]) {
        for (const side of [-1, 1]) {
          box(parent, '#ffdfad', center + side * .129, clearance + .55, .015, .35, .106, .028,
            0, 0, side * .61);
        }
      }
    }

    function addKitBarrier(group, shadow, model) {
      if (edition >= 14) return false;
      if (model.type === 'beam' && expressDimensions) return false;
      const part = kitPart(model.type);
      if (!part) return false;
      const depth = model.end - model.start;
      const height = model.type === 'beam' ? model.y + model.height : model.height;
      if (model.type === 'beam' && Math.abs(part.underside * height - model.y) > .049) return false;
      const fitHurdle = expressDimensions && model.type === 'hurdle';
      const fittedDepth = fitHurdle ? depth / (part.bounds.max.z - part.bounds.min.z) : depth;
      const origin = fitHurdle ? -part.bounds.min.z * fittedDepth : 0;
      placeStationModel(group, `kit:${model.type}`, 0, 0, origin, model.width, height, fittedDepth);
      if (model.type==='hurdle'&&edition>=10) {
        for (const side of [-1,1]) contact(shadow,side*model.width*.32,.026,depth*.24,model.width*.52,depth*.98);
        contact(shadow,0,.022,depth*.59,model.width*1.20,depth+.42);
      } else contact(shadow, .20, .018, depth * .64, model.width * 1.35, depth + .85);
      return true;
    }

    function makeCollectible(parent, model) {
      if (model.type === 'magnet') {
        form(parent, 'ball', 'jade', 0, 0, 0, .24, .27, .21);
        form(parent, 'ball', 'mint', -.085, .22, -.045, .16, .05, .078, -.26, -.15, .5);
        form(parent, 'ring', 'mint', 0, 0, 0, .38, .38, .32, -.20, .30, -.34, 'glow');
        form(parent, 'star', 'cream', 0, 0, -.226, .125, .125, .125, 0, Math.PI, 0, 'glow');
      } else if (model.type === 'coin') {
        form(parent, 'coin', 'darkGold', 0, 0, 0, .219, .092, .219, Math.PI / 2);
        for (const side of [-1, 1]) {
          form(parent, 'coin', 'gold', 0, 0, side * .044, .195, .032, .195, Math.PI / 2);
          form(parent, 'ring', 'glint', 0, 0, side * .064, .172, .172, .172);
          form(parent, 'star', 'cream', 0, 0, side * .079, .102, .102, .102, 0, side < 0 ? Math.PI : 0, 0, 'glow');
        }
      } else {
        form(parent, 'medal', 'jade', 0, 0, 0, .33, .33, .49);
        form(parent, 'medal', 'mint', 0, 0, -.07, .25, .25, .025, 0, Math.PI);
        form(parent, 'star', 'cream', 0, 0, -.12, .155, .155, .155, 0, Math.PI, 0, 'glow');
      }
    }

    const powerupArt = useStationArt
      ? window.LycheePowerupArt?.create(T,modelPack,scene,trackImported,fruitVisualScale,{ edition, presentationVersion }) : null;

    function pickupBatch(type, capacity, enableKit = true) {
      const custom = powerupArt?.pickup(type) || window.LycheePickupArt?.make(T, type, edition);
      const template = custom || new T.Group();
      const grounded = ['board','spring','flight','shoes'].includes(type);
      if (grounded) contact(template,0,.014,0,type === 'shoes' ? .72 : type === 'flight' ? 1.02 : 1.03,
        type === 'shoes' ? .50 : type === 'board' ? 1.40 : .78);
      const part = !custom && enableKit && kitPart(type);
      if (custom) trackImported(custom);
      else if (part) {
        const coin = type === 'coin';
        const width = coin ? .532 : .723;
        const height = coin ? .54 : .90;
        const depth = coin ? .084 : .213;
        placeStationModel(template, `kit:${type}`, 0, -height * .5, -depth * .5, width, height, depth);
      } else makeCollectible(template, { type });
      template.updateMatrixWorld(true);
      const parts = [];
      function addPart(geometry, material, offset) {
        const instances = new T.InstancedMesh(geometry, material, capacity);
        instances.frustumCulled = false;
        instances.instanceMatrix.setUsage(T.DynamicDrawUsage);
        if (paintedStation && type === 'coin') {
          instances.setColorAt(0, new T.Color(0xffffff));
          instances.instanceColor.setUsage(T.DynamicDrawUsage);
        }
        instances.count = 0;
        scene.add(instances);
        batches.push(instances);
        parts.push({ instances, offset });
      }
      const byMaterial = new Map();
      template.traverse(piece => {
        if (!piece.isMesh) return;
        if (!custom || Array.isArray(piece.material)) addPart(piece.geometry, piece.material, piece.matrixWorld);
        else {
          if (!byMaterial.has(piece.material)) byMaterial.set(piece.material, []);
          byMaterial.get(piece.material).push(piece);
        }
      });
      for (const [material, meshes] of byMaterial) {
        if (meshes.length === 1) {
          const [mesh] = meshes;
          addPart(mesh.geometry, material, mesh.matrixWorld);
          continue;
        }
        const derived = meshes.map(mesh => {
          const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
          return geometry.applyMatrix4(mesh.matrixWorld);
        });
        const geometry = geometryTools.mergeGeometries(derived);
        for (const part of derived) part.dispose();
        if (geometry) addPart(tracked(geometries, geometry), material, new T.Matrix4());
        else for (const mesh of meshes) addPart(mesh.geometry, material, mesh.matrixWorld);
      }
      const approachYaw = { magnet: .18, shield: -.18, board: .42, spring: -.24, flight: .17, shoes: -.30, multiplier: .15 };
      return { parts, capacity, grounded, aligned:courseMode==='market-thirty' && type!=='coin', lift:type==='multiplier'?.24:0, scale:useStationArt&&type==='coin'?fruitVisualScale:1,
        facing:useStationArt ? approachYaw[type] : undefined };
    }

    const highCoin = !window.LycheePickupArt && kitPart('coin') ? pickupBatch('coin', 24) : null;
    const pickupFields = {
      coin: pickupBatch('coin', 64, false), shield: pickupBatch('shield', 4), magnet: pickupBatch('magnet', 4)
    };
    if (window.LycheePowerupArt?.advanced) {
      for (const type of ['board','spring','flight']) pickupFields[type] = pickupBatch(type, 4, false);
      if (edition >= 13) {
        for (const type of ['shoes','multiplier']) pickupFields[type] = pickupBatch(type, 4, false);
      }
    }
    const pickupTransform = new T.Matrix4();
    const fruitTint = new T.Color();

    function updatePickupField(field, positions, elapsed, flight = 0) {
      const total = Math.min(positions.length, field.capacity);
      for (let index = 0; index < total; index += 1) {
        const { x, y, start, flightBand } = positions[index];
        const bob = Math.sin(start * .2 + elapsed * 4.2) * .063;
        dummy.position.set(-x, field.grounded ? (positions[index].trackFloor || 0)+.013 : (y || 0) + bob + field.lift, start);
        const phase = elapsed + start * .18;
        const yaw = field.facing === undefined ? elapsed * 4.5 + start * .18
          : field.facing + Math.sin(phase * 1.65) * .25;
        dummy.rotation.set(0, field.aligned ? 0 : yaw, 0);
        dummy.scale.setScalar(field.scale * (positions[index].displayScale ?? 1));
        dummy.updateMatrix();
        fruitTint.setScalar(flightBand === undefined ? 1 - flight * .40 : 1);
        for (const { instances, offset } of field.parts) {
          instances.setMatrixAt(index, pickupTransform.multiplyMatrices(dummy.matrix, offset));
          if (instances.instanceColor) instances.setColorAt(index, fruitTint);
        }
      }
      for (const { instances } of field.parts) {
        instances.count = total;
        instances.instanceMatrix.needsUpdate = true;
        if (instances.instanceColor) instances.instanceColor.needsUpdate = true;
      }
    }

    const warningTexture = makeWarningGlow();

    function makeWarningGlow() {
      const image = document.createElement('canvas');
      image.width = 64;
      image.height = 64;
      const ctx = image.getContext('2d');
      const gradient = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
      gradient.addColorStop(0, 'rgba(255,224,150,.91)');
      gradient.addColorStop(.25, 'rgba(255,185,97,.63)');
      gradient.addColorStop(1, 'rgba(255,166,74,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 64, 64);
      return tracked(textures, new T.CanvasTexture(image));
    }

    const warningMaterial = tracked(materials, new T.SpriteMaterial({
      map: warningTexture, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false
    }));
    warningMaterial.onBeforeCompile = shader => {
      shader.uniforms.stationFocus = stationFocus;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float lampWorldZ;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nlampWorldZ = modelMatrix[3].z;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec2 stationFocus;\nvarying float lampWorldZ;')
        .replace('#include <alphatest_fragment>', `
          float lampDepth = lampWorldZ - stationFocus.y;
          diffuseColor.a *= 1.0 - .88 * stationFocus.x * smoothstep(37.795, 64.795, lampDepth);
          #include <alphatest_fragment>
        `);
    };

    function buildObstacle(record) {
      const model = { ...record, y: record.y || 0, width: record.width || 1.68, height: record.height || .7 };
      const group = new T.Group();
      const modelParts = new T.Group();
      const chapterGate = chapterStation && (model.type === 'beam' || model.type === 'hurdle');
      if (model.stationPlatform) {
        // All local heights are relative to the underside of the loading deck.
        const length = model.end - model.start, width = model.width;
        box(modelParts,'#536e70',0,model.height*.38,length/2,width,model.height*.76,length);
        box(modelParts,'#d5af75',0,model.height*.88,length/2,width,model.height*.24,length);
        const bays = Math.max(1, Math.ceil(length / 6));
        for (let i=0; i<bays; i++) {
          const z = length * (i+.5) / bays;
          for (const side of [-1,1]) {
            box(modelParts,'#447e76',side*(width/2-.09),-model.y/2,z,.18,model.y,.28);
          }
        }
        bake(modelParts,group);
        scene.add(group);
        return group;
      }
      if (!chapterGate && presentationVersion >= 17 && model.variant && buildFreightObstacle(group,model)) {
        scene.add(group);
        return group;
      }
      if (isVehicle(model.type) && useStationArt) makeStationTrain(group, modelParts, model);
      else if (isVehicle(model.type)) makeTrain(modelParts, model);
      else if (model.type === 'ramp') makeRamp(modelParts, model);
      else if (!addKitBarrier(group, modelParts, model)) makeBarrier(modelParts, model);
      if (paintedStation && isVehicle(model.type)) {
        // Colored rails, door frames and wheel trims share one opaque, diffuse draw.
        // Keep textured doors and transparent contact shadows in their material batches.
        const trim = new T.Group();
        for (const piece of [...modelParts.children]) {
          if (piece.isMesh && piece.material.isMeshLambertMaterial && !piece.material.map
            && !piece.material.transparent) trim.add(piece);
        }
        if (trim.children.length) {
          freightTrimFinish ??= tracked(materials,new T.MeshLambertMaterial({vertexColors:true}));
          mergeColored(trim,group,freightTrimFinish);
        }
      }
      bake(modelParts, group);
      if (model.type === 'moving') {
        const y = expressDimensions ? .34 * model.height : Math.min(.34, model.height * .16) + .64;
        for (const side of [-1, 1]) {
          const lamp = new T.Sprite(warningMaterial);
          lamp.position.set(side * model.width * .3, y, -.205);
          lamp.scale.set(.98, .98, 1);
          group.add(lamp);
        }
      }
      scene.add(group);
      return group;
    }

    function freightDeckMaterial() {
      if (deckFinish) return deckFinish;
      const art = document.createElement('canvas');
      art.width = 256;
      art.height = 256;
      const g = art.getContext('2d');
      const tones = tramScene ? tramPaletteIndex ? [tramColor('deck'),tramColor('deckLight')] : ['#9bafea','#acb8ed','#9ab0eb','#a6b6ef']
        : chapterStation ? ['#e1b77d', '#eac68c', '#e6bf87', '#eac58c']
        : ['#cba672', '#d9b989', '#dbb88a', '#d2aa79', '#d8b58a', '#d0af83'];
      const panel = chapterStation ? 64 : 32;
      g.fillStyle = tramScene ? tramColor('deckSide') : chapterStation ? '#bf9b6d' : '#aa8b69';
      g.fillRect(0, 0, 256, 256);
      for (let row = 0; row < 256 / panel; row++) {
        const y = row * panel;
        g.fillStyle = tones[(row * 5) % tones.length];
        g.fillRect(0, y + 1, 256, panel - 2);
        g.fillStyle = tramScene ? '#c8d6d6' : '#ecd0a3';
        g.fillRect(0, y + 2, 256, 1);
        for (let k = 0; k < (chapterStation ? 3 : 24); k++) {
          const n = row * 132 + k * 5 + 14;
          const x = seed(n) * 230 - 8;
          const yy = y + 4 + seed(n + 1) * (panel - 8);
          const span = 7 + seed(n + 2) * 67;
          g.strokeStyle = k % 2 ? 'rgba(113,72,47,.13)' : 'rgba(255,225,175,.30)';
          g.lineWidth = .6 + seed(n + 3);
          g.beginPath();
          g.moveTo(x, yy);
          g.bezierCurveTo(x + span * .3, yy + 2, x + span * .7, yy - 2, x + span, yy);
          g.stroke();
        }
      }
      for (const x of [0, 241]) {
        g.fillStyle = tramScene ? '#668f96' : chapterStation ? '#5e8e75' : '#789ca0';
        g.fillRect(x, 0, 15, 256);
        g.fillStyle = tramScene ? '#afc7c8' : '#c6b387';
        g.fillRect(x + 6, 0, 3, 256);
        for (const y of [16, 80, 144, 208]) {
          g.fillStyle = '#506c70';
          g.beginPath(); g.arc(x + 7.5, y, 2.8, 0, 2 * Math.PI); g.fill();
          g.fillStyle = '#ded4ab';
          g.fillRect(x + 6.5, y - 2, 2, 1);
        }
      }
      const grain = tracked(textures, new T.CanvasTexture(art));
      grain.colorSpace = T.SRGBColorSpace;
      grain.wrapT = T.RepeatWrapping;
      grain.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      deckFinish = tracked(materials, new T.MeshLambertMaterial({ map: grain }));
      return deckFinish;
    }

    function freightPaint(model) {
      if (!paintedStation || model.type !== 'parked') return -1;
      if (model.start < 76 && !model.arrivalWall && !model.trainWall) return -1;
      return model.x ? Number(model.x > 0) : Math.floor(model.start / 23) % 2;
    }

    function freightDoorMaterial(tone) {
      if (!doorPaint[tone]) {
        const map=freightLivery?.[tone];
        if (!map) return;
        tracked(textures,map);
        map.colorSpace=T.SRGBColorSpace;
        map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
        doorPaint[tone]=tracked(materials,new T.MeshLambertMaterial({map}));
      }
      return doorPaint[tone];
    }

    function paintedFreightSides(fittings, model, tone, length) {
      const door=freightDoorMaterial(tone);
      if (!door) return;
      const w=model.width,h=model.height;
      const teal=tone===0, edge=teal?'#407d69':'#a3512d', bead=teal?'#a3c09b':'#e5a263';
      const n=Math.ceil(length/6.8), bay=length/n;
      const bottom=.21*h, top=h-.105, panelH=top-bottom;
      for (const side of [-1,1]) {
        const x=side*(w*.5+.004);
        for(let i=0;i<n;i++){
          form(fittings,'plane',door,x,(bottom+top)*.5,(i+.5)*bay,bay-.042,panelH,1,0,side*Math.PI/2);
          box(fittings,edge,x+side*.009,(bottom+top)*.5,i*bay+.033,.033,panelH+.020,.071);
        }
        box(fittings,bead,x,top-.007,length/2,.041,.067,length);
        box(fittings,'#69553e',x,bottom-.071,length/2,.041,.16,length);
      }
      for(const [z,yaw] of [[-.004,Math.PI],[length+.004,0]]){
        form(fittings,'plane',door,0,(bottom+top)*.5,z,w,panelH,1,0,yaw);
        box(fittings,edge,0,top-.016,z,w,.090,.035);
        box(fittings,'#70583f',0,bottom-.058,z,w,.14,.037);
      }
    }

    // Master shell is 2.4 × 3.4 × 7.2; every use is fitted to the logical rail vehicle.
    // Cached, flat-colored geometry supplies the silhouette. UV-mapped artwork stays on the doors.
    function orchardRollingStock(engine, tone) {
      const key = (engine ? 'cab' : 'van') + tone;
      if (rollingStock.has(key)) return rollingStock.get(key);
      const parts = new T.Group(), master = new T.Group();
      const sea = tone === 0;
      const base = marketScene ? (sea ? '#1f947c' : '#ef702e') : tramScene ? tramColor(sea ? 'car' : 'carAlt')
        : sea ? (chapterStation ? '#148981' : '#438675') : chapterStation ? '#ed843a' : '#c5774a';
      const trim = tramScene ? tramColor(sea ? 'carDark' : 'carDarkAlt') : sea ? '#315f58' : '#98513a';
      const glow = tramScene ? tramColor(sea ? 'carLight' : 'carLightAlt') : sea ? '#76a490' : '#e39a5c';
      const ivory = tramScene?'#eee6d8':'#ead3a2', metal = tramScene?'#405c66':'#4b5450';
      const wood = tramScene?'#a6b5b3':'#be926a', glass = tramScene?'#325263':'#365c62';
      const W=1.2, H=3.4, L=7.2;
      // Loft a rounded cross section; sloped end rings turn with the nose, rather than a flat billboard.
      function hull(color, bottom, top, half, nose, tail, bevel) {
        const vertices = [];
        const profile = [[-.83,0],[-.97,.08],[-1,.21],[-1,.77],[-.96,.90],[-.82,.985],
          [-.65,1],[.65,1],[.82,.985],[.96,.90],[1,.77],[1,.21],[.97,.08],[.83,0]];
        const ring=(z,scale)=>profile.map(([x,h])=>[half*x*scale,bottom+(top-bottom)*h,z]);
        const rings=[ring(nose,.86),ring(nose+bevel,1),ring(tail-bevel,1),ring(tail,.90)];
        function face(a,b,c,inside){
          const A=new T.Vector3(...a),B=new T.Vector3(...b),C=new T.Vector3(...c);
          if(B.sub(A).cross(C.sub(A)).dot(A.sub(inside))<0) [b,c]=[c,b];
          vertices.push(...a,...b,...c);
        }
        const interior=new T.Vector3(0,(bottom+top)/2,(nose+tail)/2);
        for(let i=0;i<rings.length-1;i++)for(let j=0;j<profile.length;j++){
          const n=(j+1)%profile.length;
          face(rings[i][j],rings[i][n],rings[i+1][n],interior);
          face(rings[i][j],rings[i+1][n],rings[i+1][j],interior);
        }
        for(const cap of [rings[0],rings.at(-1)])for(let i=1;i<cap.length-1;i++)
          face(cap[0],cap[i],cap[i+1],interior);
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
        g.computeVertexNormals();
        parts.add(new T.Mesh(g,mat(color)));
        return g;
      }
      const caps=[];
      caps.push(hull(trim,.43,.86,W*.96,.035,L-.035,.18));
      caps.push(hull(base,.67,3.05,W,engine?.10:.11,L-.085,engine?.53:.24));
      const roof = marketScene ? (sea ? '#447e73' : '#d07b55')
        : tramScene ? tramColor(sea ? 'carRoof' : 'carRoofAlt') : chapterStation?'#308785':'#557262';
      caps.push(hull(roof,2.94,H-.023,W,.14,L-.12,.28));
      const band=(side,c,y,sz,depth=.078,high=.075)=>box(parts,c,side*(W-depth/2),y,L/2,depth,high,sz);
      for(const side of [-1,1]){
        band(side,ivory,1.45,L-.51,.044,.12);
        band(side,glow,.88,L-.36,.054,.13);
        band(side,'#d0b787',3.037,L-.48,.071,.09);
        for(const z of marketScene ? [1.20,L-1.20] : [.93,1.69,L-1.69,L-.93]){
          const tire=marketScene?.421:.39;
          form(parts,'wheel',marketScene?'#434856':'#3f4948',side*.95,.43,z,tire,.25,tire,0,0,Math.PI/2);
          form(parts,'wheel',marketScene?'#e5c08a':'#bea57a',side*1.085,.43,z,.24,.063,.24,0,0,Math.PI/2);
          form(parts,'wheel',trim,side*1.125,.43,z,.16,.045,.16,0,0,Math.PI/2);
        }
        for(const z of [1.30,L-1.30]) box(parts,metal,side*1.036,.60,z,.17,.11,1.49);
        if(engine){
          for(const z of chapterStation ? [1.08,3.55,5.76] : [1.06,2.16,4.54,5.62]){
            box(parts,ivory,side*1.155,2.33,z,.083,.85,.93);
            box(parts,glass,side*1.187,2.35,z,.052,.68,.75);
            box(parts,'#81aaa5',side*1.196,2.48,z-.11,.022,.24,.47);
          }
          for(const z of [3.07,3.22,3.37]) box(parts,trim,side*1.198,1.86,z,.032,.46,.063);
        }else{
          // Braced double sliding door, recessed glass clerestory and visible roller rail.
          for(const z of [1.16,3.60,6.04]){
            box(parts,trim,side*1.177,1.95,z,.061,1.72,1.92);
            box(parts,glow,side*1.188,1.96,z,.052,1.55,1.75);
            box(parts,ivory,side*1.196,2.52,z,.052,.45,1.46);
            box(parts,glass,side*1.230,2.52,z,.024,.33,1.33);
            box(parts,'#9bb5a6',side*1.246,2.52,z,.019,.32,.080);
            for(let i=0;i<(chapterStation?1:3);i++)box(parts,wood,side*1.209,1.49+i*.16,z,.030,.07,1.54);
          }
          for(const z of [.19,2.32,4.87,7.01])box(parts,trim,side*1.186,1.96,z,.078,2.03,.10);
        }
      }
      // Hand-painted inset doors on the cargo side and a cast fruit badge on the bulkhead.
      if(!engine && !chapterStation){
        const ink=freightDoorMaterial(tone);
        if(ink)for(const side of [-1,1])form(master,'plane',ink,side*1.197,1.75,L/2,1.47,1.17,1,0,side*Math.PI/2);
      }
      // Rounded molded window casings and sheet-metal cowling. Positive dz points out
      // of the end in question, giving the moving cab a distinct protruding hood.
      function plate(color,x,y,z,dz,width,height,radius,depth) {
        const path=new T.Shape(), l=-width/2, r=width/2, b=-height/2, t=height/2;
        path.moveTo(l+radius,b);
        path.lineTo(r-radius,b);path.quadraticCurveTo(r,b,r,b+radius);
        path.lineTo(r,t-radius);path.quadraticCurveTo(r,t,r-radius,t);
        path.lineTo(l+radius,t);path.quadraticCurveTo(l,t,l,t-radius);
        path.lineTo(l,b+radius);path.quadraticCurveTo(l,b,l+radius,b);
        const geom=new T.ExtrudeGeometry(path,{depth,curveSegments:3,bevelEnabled:false});
        const mesh=new T.Mesh(geom,mat(color));
        mesh.position.set(x,y,z);
        mesh.rotation.y=dz<0?Math.PI:0;
        parts.add(mesh);
        caps.push(geom);
      }
      for(const back of [false,true]){
        const dz=back?1:-1, z=back?L-.061:.045;
        const cab=engine&&!back;
        if(cab && chapterStation) {
          plate(tramScene?'#4e7bb5':'#6e8d73',0,2.98,z,dz,2.20,.24,.10,.28);
          plate(ivory,0,2.35,z,dz,2.12,1.15,.27,.17);
          plate(glass,0,2.38,z+dz*.16,dz,1.79,.75,.18,.064);
          for(const x of [-.42,.42])
            plate('#86a49a',x,2.56,z+dz*.221,dz,.63,.24,.09,.020);
          plate('#5b6859',0,2.36,z+dz*.221,dz,.073,.69,.028,.020);
          const nose = marketScene ? (sea ? '#59b8a0' : '#f88f48') : tramScene ? tramColor(sea ? 'bonnet' : 'bonnetAlt') : '#efb374';
          plate(nose,0,1.56,z+dz*.06,dz,2.04,.65,.22,.25);
          plate(customScene?base:'#c67b4b',0,1.21,z+dz*.21,dz,2.07,.46,.17,.20);
          for(const x of [-.73,.73]) {
            form(parts,'wheel','#816b54',x,1.37,z+dz*.38,.266,.20,.266,Math.PI/2);
            form(parts,'wheel','#ffe8af',x,1.37,z+dz*.48,.179,.056,.179,Math.PI/2);
          }
          plate(trim,0,1.00,z+dz*.34,dz,.72,.28,.11,.095);
          for(const x of [-.18,0,.18])box(parts,'#d0aa73',x,1,z+dz*.446,.046,.14,.032);
        } else if(cab) {
          plate(ivory,0,2.37,z,dz,2.10,1.14,.24,.14);
          for(const x of [-.62,0,.62]){
            plate(metal,x,2.38,z+dz*.14,dz,.57,.77,.115,.039);
            plate(glass,x,2.40,z+dz*.181,dz,.48,.66,.09,.027);
            plate('#809e95',x-.037,2.57,z+dz*.21,dz,.36,.20,.06,.016);
          }
          plate('#496c5f',0,2.99,z+dz*.02,dz,2.20,.205,.086,.26);
          plate('#dfad67',0,1.61,z+dz*.035,dz,2.10,.59,.23,.21);
          plate('#ca8054',0,1.23,z+dz*.142,dz,2.04,.54,.16,.20);
          for(const x of [-.71,.71]){
            form(parts,'wheel','#8e6e4d',x,1.22,z+dz*.29,.258,.22,.258,Math.PI/2);
            form(parts,'wheel','#ffe5a2',x,1.22,z+dz*.405,.178,.055,.178,Math.PI/2);
          }
          plate(trim,0,.99,z+dz*.24,dz,.83,.32,.13,.14);
          for(const x of [-.28,-.14,0,.14,.28])box(parts,'#d6ae79',x,.99,z+dz*.395,.038,.19,.029);
        } else {
          for(const x of [-.49,.49]){
            plate(trim,x,1.98,z,dz,.95,1.93,.14,.079);
            plate(glow,x,1.97,z+dz*.075,dz,.83,1.75,.09,.049);
            plate(ivory,x,2.59,z+dz*.123,dz,.62,.45,.105,.034);
            plate(glass,x,2.59,z+dz*.158,dz,.48,.32,.068,.03);
            for(const yy of chapterStation ? [1.49] : [1.33,1.53,1.73])
              box(parts,wood,x,yy,z+dz*.137,.70,chapterStation?.098:.058,.043);
          }
          for(const x of [-.91,.91])
            form(parts,'wheel',chapterStation?'#d77c65':'#ae6253',x,.99,z+dz*.107,chapterStation?.137:.10,.13,chapterStation?.137:.10,Math.PI/2);
          box(parts,ivory,0,2.96,z+dz*.071,1.97,.072,.11);
        }
        if (!chapterStation) {
          const badgeZ=z+dz*(cab?.28:.16);
          form(parts,'crown','#b54436',-.069,1.85,badgeZ,.116,.13,.061);
          form(parts,'crown','#df6450',.077,1.89,badgeZ+dz*.013,.094,.105,.051);
          form(parts,'leafBlade','#65905c',.040,2.035,badgeZ,.11,.12,.065,0,0,-.63);
        }
        plate(metal,0,.65,z+dz*.034,dz,1.98,chapterStation?.31:.24,.087,.208);
        box(parts,'#b3956c',0,.68,z+dz*.24,1.65,.065,.033);
      }
      freightTrimFinish ??= tracked(materials,new T.MeshLambertMaterial({vertexColors:true}));
      mergeColored(parts,master,freightTrimFinish);
      const body = master.children.find(item=>item.material===freightTrimFinish).geometry;
      body.computeBoundingBox();
      const bounds=body.boundingBox, depth=bounds.max.z-bounds.min.z;
      // Bumper, lamp and wheel relief all terminate inside the playable width and train length.
      body.translate(0,0,-bounds.min.z);
      body.scale(W/Math.max(bounds.max.x,-bounds.min.x),1,L/depth);
      body.computeBoundingSphere();
      for(const cap of caps)cap.dispose();
      // Retain the scanned undercarriage from the existing Tripo original on every vehicle.
      const importName=engine?'engine':'wagon';
      let wheels=rollingGear.get(importName);
      if(!marketScene && !wheels){
        modelPack[importName].scene.traverse(source=>{
          if(wheels||!source.isMesh)return;
          const src=source.geometry, positions=src.attributes.position, triangles=src.index?.array;
          const count=triangles?.length??positions.count, kept=[];
          for(let i=0;i<count;i+=3){
            const a=triangles?triangles[i]:i, b=triangles?triangles[i+1]:i+1, c=triangles?triangles[i+2]:i+2;
            if(Math.max(positions.getY(a),positions.getY(b),positions.getY(c))<=.20)kept.push(a,b,c);
          }
          if(!kept.length)return;
          const clipped=src.clone();
          clipped.setIndex(kept);
          wheels=new T.Mesh(tracked(geometries,clipped),source.material);
          wheels.scale.set(W*2,H,L);
          rollingGear.set(importName,wheels);
        });
      }
      if(wheels)master.add(wheels.clone());
      rollingStock.set(key,master);
      return master;
    }

    function placeOrchardCar(parent, engine, tone, x,y,z,w,h,l,yaw=0) {
      const unit=orchardRollingStock(engine,tone).clone(true);
      unit.name=engine?'orchard-cab':'orchard-boxcar';
      unit.userData.orchardStock = true;
      unit.position.set(x,y,z);
      unit.rotation.y=yaw;
      unit.scale.set(w/2.4,h/3.4,l/7.2);
      parent.add(unit);
      return unit;
    }

    function freightWalkway(parent, fittings, model, length, engineLength) {
      // One vehicle has one usable surface. Separate vehicles retain their playable gaps.
      const w = model.width, h = model.height;
      const key = Math.round(length * 1000);
      let surface = freightDecks.get(key);
      if (!surface) {
        surface = tracked(geometries, new T.PlaneGeometry(1, 1));
        const uv = surface.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * length / 2.88);
        freightDecks.set(key, surface);
      }
      const top = new T.Mesh(surface, freightDeckMaterial());
      top.rotation.x = -Math.PI / 2;
      top.position.set(0, h, length / 2);
      top.scale.set(chapterStation?w*.91:paintedStation?w*.77:w,length,1);
      if (paintedStation) {
        parent.add(top);
        for(const side of [-1,1]) {
          box(fittings,chapterStation?'#e4bd82':'#a28c69',side*w*(chapterStation?.445:.394),h-.018,length/2,w*.019,.040,length);
          box(fittings,'#63806f',side*w*(chapterStation?.472:.430),h-.032,length/2,w*(chapterStation?.042:.052),.040,length);
        }
        if (chapterStation) for (const at of [.24, length-.24])
          box(fittings,'#e7c88d',0,h-.026,at,w*.87,.035,.31);
        return;
      }
      parent.add(top);
      box(fittings, '#43636d', 0, h - .103, length / 2, w * .984, .19, length);
      for (const side of [-1, 1]) {
        box(fittings, '#c39660', side * w * .491, h - .037, length / 2, w * .018, .063, length);
        box(fittings, '#487e89', side * w * .475, h - .162, length / 2, w * .028, .117, length);
      }
      if (engineLength) {
        for (const side of [-1, 1]) {
          for (const fraction of [.10, .43, .82]) {
            box(fittings, '#537882', side * w * .434, h - .29, fraction * engineLength,
              .081, .34, .104, -.22);
          }
        }
      }
    }

    function retainCabContrast(cab) {
      cab.traverse(piece => {
        if (!piece.isMesh || !piece.material.fog) return;
        const original = piece.material;
        if (!approachingPaint.has(original)) {
          const paint = tracked(materials, original.clone());
          paint.onBeforeCompile = (shader, renderer) => {
            original.onBeforeCompile.call(paint, shader, renderer);
            shader.vertexShader = shader.vertexShader.replace('#include <fog_vertex>',
              '#include <fog_vertex>\n#ifdef USE_FOG\n vFogDepth *= .66;\n#endif');
          };
          paint.customProgramCacheKey = () => original.customProgramCacheKey() + '-approaching-cab';
          approachingPaint.set(original, paint);
        }
        piece.material = approachingPaint.get(original);
      });
    }

    function makeStationTrain(parent, fittings, model) {
      const railTop = marketScene ? .021 : .153;
      const length = model.end - model.start;
      const moving = model.type === 'moving';
      const engineLength = moving ? expressDimensions ? length / 3 : Math.min(4.7, length) : 0;
      const liveRoof = edition >= 14 && moving;
      const fittedRoof = dressedStation && (moving || model.type === 'parked');
      const paint=freightPaint(model);
      if(paintedStation) {
        const tone=paint>=0 ? paint : moving ? 1 : Number(model.x>0);
        const units = new T.Group();
        // The orchard carriage mesh is 7.2 units long. A rideable roof uses
        // the same carriage proportions as a blocking train.
        const count = courseMode === 'market-thirty'
          ? Math.max(1, Math.round(length / 7.2))
          : chapterStation && model.roofChain ? 1 : Math.max(1, Math.round(length / 6.25));
        const span=length/count;
        const hasCab = moving || (chapterStation && !model.arrivalWall && !model.roofChain);
        for(let i=0;i<count;i++) {
          const gap=i<count-1?.065:0;
          placeOrchardCar(units,hasCab&&i===0,tone,0,railTop,i*span,model.width,model.height-railTop,span-gap);
          if (moving && i===0 && courseMode==='market-thirty') retainCabContrast(units);
        }
        bake(units,parent);
        freightWalkway(parent,fittings,model,length,engineLength);
        contact(parent,-.12,.025,length/2,model.width*1.16,length*1.02);
        contact(fittings,.48,.019,length/2+.40,model.width*1.75,length*1.13);
        return;
      }
      contact(parent, -.12, .025, length / 2, model.width * 1.16, length * 1.02);
      contact(fittings, .48, .019, length / 2 + .40, model.width * 1.75, length * 1.13);
      if (engineLength) placeStationModel(parent, 'engine', 0, railTop, 0,
        model.width, model.height - railTop - (liveRoof ? .11 : 0), engineLength);
      if (fittedRoof) freightWalkway(parent, fittings, model, length, engineLength);
      else if (liveRoof) {
        // The GLB cab roof curves away from the top near its nose and ends short of the
        // rear coupler. A roof walkway joins the two without interrupting the carriage.
        const deck=model.height, w=model.width;
        box(fittings,'#596976',0,deck-.069,engineLength/2,w,.134,engineLength);
        box(fittings,'#b7b9aa',0,deck-.026,engineLength/2,w*.95,.040,engineLength);
        box(fittings,'#d5b26d',0,deck-.050,.063,w*.995,.095,.126);
        for (const side of [-1,1]) {
          box(fittings,'#ddae62',side*w*.473,deck-.032,engineLength/2,w*.026,.055,engineLength*.974);
          for (const position of [.075,.90]) {
            box(fittings,'#66717b',side*w*.423,deck-.26,engineLength*position,w*.060,.43,.16);
          }
        }
        const panels=Math.ceil(engineLength/1.20);
        for (let i=0;i<panels;i++) {
          const span=engineLength/panels, z=(i+.5)*span;
          box(fittings,i%2?'#c6a77e':'#ceaf83',0,deck-.003,z,w*.54,.006,span-.034);
          for (const side of [-1,1]) {
            box(fittings,'#8b9796',side*w*.305,deck-.004,z,w*.022,.008,span-.024);
            box(fittings,'#849093',side*w*.419,deck-.004,z-span*.30,.051,.008,.083);
          }
        }
      }
      if(paint>=0) paintedFreightSides(fittings,model,paint,length);
      const freightLength = length - engineLength;
      if (freightLength <= 0) return;
      const bays = Math.ceil(freightLength / 7.55);
      const bayLength = freightLength / bays;
      const deck = moving && !expressDimensions ? 2.2 : model.height;
      for (let index = 0; index < bays; index += 1) {
        const seam = index === bays - 1 ? 0 : .055;
        const start = engineLength + index * bayLength;
        const carriageLength = bayLength - seam;
        placeStationModel(parent, 'wagon', 0, railTop, start,
          model.width - (engineLength && !expressDimensions ? .07 : 0), deck - railTop - (fittedRoof ? .090 : 0), carriageLength);
        if (fittedRoof) continue;
        if (model.type !== 'parked' && !liveRoof) continue;
        // The scanned roof starts behind both couplers. Short boards join the ramp and each bay.
        const plate = carriageLength * .078;
        const trailing = plate + seam;
        box(fittings, '#ebcfa1', 0, deck - .101, start + carriageLength / 2,
          model.width * .87, .04, carriageLength - .02);
        for (const [position, panel] of [[start, plate], [start + bayLength - trailing, trailing]]) {
          box(fittings, '#8f765e', 0, deck - .032, position + panel / 2, model.width * .87, .052, panel);
          for (let plank = 0; plank < 4; plank += 1) {
            box(fittings, plank % 2 ? '#d8b489' : '#e4c498', 0, deck - .014, position + panel * (plank + .5) / 4,
              model.width * .87, .028, panel * .241);
          }
        }
      }
      if (expressDimensions && model.trainWall && model.x) {
        // Paint the last solid part of the inward side, where the real lane opens.
        const side = Math.sign(model.x);
        const bodyX = side * (model.width * .5 - .011);
        const tail = length - .38;
        box(fittings, '#dc984c', bodyX, deck * .665, tail, .018, deck * .435, .38);
        box(fittings, '#ffe1a4', bodyX, deck * .845, tail, .019, .080, .39);
      }
    }

    function synchronize(state) {
      if (endless) {
        positionRouteTiles(state.distance);
        if (railSections.length || kitPart('shoulder')) positionTrackDetails(state.distance);
      }
      const used = new Set();
      const pickups = Object.fromEntries(Object.keys(pickupFields).map(type => [type,[]]));
      for (const item of state.objects) {
        const ahead = edition >= 10 && isVehicle(item.type) ? 110 : endless ? 84 : 110;
        if (item.end < state.distance - 11 || item.start > state.distance + ahead) continue;
        if (Object.hasOwn(pickups, item.type)) {
          // After passing the uncollected pack, keep the ground route legible.
          if (chapterStation && item.flightBand != null && state.flightRemaining <= 0
            && !state.shoesJumping && !state.shoesRemaining && !state.magnetRemaining && state.player.y < 1) {
            const remaining = 1 - eased((state.distance - item.flightBand - .8) / 4);
            if (remaining <= 0) continue;
            if (remaining < 1) {
              pickups[item.type].push({ ...item, displayScale: remaining });
              continue;
            }
          }
          pickups[item.type].push(item);
          continue;
        }
        used.add(item.id);
        let group = active.get(item.id);
        if (!group) {
          const wallSide = expressDimensions && item.trainWall ? Math.sign(item.x) : 0;
          const key = endless ? [item.type, item.variant || '', item.width, item.height, item.y,
            Math.round((item.end - item.start) * 1000), wallSide, freightPaint(item), Number(Boolean(item.descending)),
            item.stationPlatform ? 'platform' : item.vehicleKind || '', Number(Boolean(item.roofChain))].join('/') : '';
          group = (key && obstaclePool.get(key)?.pop()) || buildObstacle(item);
          if (!group.parent) scene.add(group);
          group.userData.poolKey = key;
          active.set(item.id, group);
        }
        group.position.set(-item.x, item.y || 0, item.start);
        // The underside belongs to the beam model. Other pieces sit on their own y anchor.
        if (item.type === 'beam') group.position.y = 0;
      }
      if (highCoin) {
        const nearest = [];
        const distant = [];
        for (const coin of pickups.coin) {
          const field = coin.start < state.distance + 24 && nearest.length < highCoin.capacity ? nearest : distant;
          field.push(coin);
        }
        updatePickupField(highCoin, nearest, state.elapsed, flightFruitContrast.value);
        pickups.coin = distant;
      }
      for (const type of Object.keys(pickups)) updatePickupField(pickupFields[type], pickups[type], state.elapsed,
        type === 'coin' ? flightFruitContrast.value : 0);
      for (const [id, group] of active) {
        if (used.has(id)) continue;
        scene.remove(group);
        const key = group.userData.poolKey;
        if (key && !obstaclePool.has(key)) obstaclePool.set(key, []);
        const bucket = key && obstaclePool.get(key);
        if (bucket && bucket.length < 3) bucket.push(group);
        else disposeBatches(group);
        active.delete(id);
      }
    }

    function makeCourier() {
      const root = new T.Group();
      const pivot = new T.Group();
      root.add(pivot);
      form(pivot, 'ball', '#286f6e', 0, .96, 0, .29, .37, .18);
      form(pivot, 'ball', 'cream', 0, 1.205, .017, .25, .15, .167);
      form(pivot, 'ball', '#ed9f65', 0, 1.47, .017, .244, .255, .226);
      form(pivot, 'ball', '#54392f', 0, 1.53, -.061, .23, .171, .172);
      form(pivot, 'wheel', 'timberLight', 0, 1.64, -.005, .31, .075, .258, -.07);
      form(pivot, 'ball', '#eab26e', 0, 1.698, -.018, .257, .139, .234);
      form(pivot, 'wheel', 'clay', 0, 1.662, -.013, .255, .045, .235);
      form(pivot, 'ball', '#c8904d', 0, 1.69, .153, .245, .031, .232, -.045);
      for (const side of [-1, 1]) {
        form(pivot, 'ball', '#eea56b', side * .231, 1.468, .033, .058, .082, .067);
        form(pivot, 'ball', 'ink', side * .091, 1.47, .207, .019, .03, .013);
        box(pivot, 'timberLight', side * .181, .991, -.162, .057, .413, .08, -.14, 0, side * .12);
      }
      form(pivot, 'ball', 'darkGold', 0, .97, -.205, .214, .252, .113);
      box(pivot, 'gold', 0, .982, -.286, .334, .319, .103, -.10);
      box(pivot, 'cream', 0, .995, -.346, .207, .166, .023);
      form(pivot, 'ball', 'fruit', -.047, .976, -.365, .044, .049, .016);
      form(pivot, 'ball', 'fruit', .038, .981, -.365, .044, .049, .016);
      form(pivot, 'rock', 'leaf', .011, 1.042, -.364, .069, .028, .014, 0, 0, -.25);

      const arms = [];
      const legs = [];
      for (const side of [-1, 1]) {
        const arm = new T.Group();
        const elbow = new T.Group();
        arm.position.set(side * .256, 1.155, .015);
        elbow.position.y = -.23;
        pivot.add(arm);
        arm.add(elbow);
        form(arm, 'ball', 'cream', 0, -.087, 0, .092, .156, .095);
        form(elbow, 'ball', '#eba16f', 0, -.089, .016, .058, .139, .066);
        form(elbow, 'ball', '#ed9f65', 0, -.225, .027, .071, .075, .071);
        arms.push({ arm, elbow, side });

        const hip = new T.Group();
        const knee = new T.Group();
        hip.position.set(side * .119, .703, 0);
        knee.position.y = -.304;
        pivot.add(hip);
        hip.add(knee);
        form(hip, 'ball', '#2b5060', 0, -.13, .004, .105, .202, .102);
        form(knee, 'ball', '#396876', 0, -.12, .021, .081, .183, .083);
        form(knee, 'ball', 'cream', 0, -.325, .05, .105, .059, .156);
        form(knee, 'ball', '#6e4739', 0, -.278, .053, .11, .076, .146);
        legs.push({ hip, knee, side });
      }

      const shield = form(root, 'ring', 'mint', 0, .146, 0, .54, .54, .54, Math.PI / 2, 0, 0, 'glow');
      const footShadow = contact(scene, 0, .02, 0, 1.46, 1.17);
      scene.add(root);
      return { root, pivot, arms, legs, shield, footShadow };
    }

    function makeLaneStep(model, mixer, actions, idle) {
      const joint = name => model.getObjectByName(name);
      const hip = joint('Hip'), lowerSpine = joint('Spine01'), chest = joint('Spine02'), head = joint('Head') || joint('Neck');
      const legs = [1, -1].map(side => {
        const name = side > 0 ? 'R' : 'L';
        return {
          side, thigh: joint(name + '_Thigh'), shin: joint(name + '_Calf'), foot: joint(name + '_Foot'),
          toe: joint(name + '_ToeBase'), arm: joint(name + '_Upperarm'),
          elbow: joint(name + '_Forearm'), hand: joint(name + '_Hand'),
          offset: new T.Vector3(), initial: new T.Vector3(), last: new T.Vector3(),
          flat: new T.Quaternion(), flatToe: new T.Quaternion(), rotation: new T.Quaternion(),
        };
      });
      if (!idle || !hip || !chest || legs.some(leg => !leg.thigh || !leg.shin || !leg.foot || !leg.toe || !leg.arm)) return null;

      model.updateWorldMatrix(true, true);
      const fingers = legs.map(leg => {
        const side = leg.side > 0 ? 'R' : 'L';
        const grip = joint(side + '_PalmGrip');
        if (!grip || !leg.hand) return null;
        const handBind = leg.hand.getWorldQuaternion(new T.Quaternion());
        const palm = new T.Vector3().fromArray(grip.userData.palmNormal).applyQuaternion(handBind);
        const wristAxis = new T.Vector3().fromArray(grip.userData.palmAcross);
        const lateral = wristAxis.clone().applyQuaternion(handBind);
        const middle = joint(side + '_Mid2').getWorldPosition(new T.Vector3());
        const digits = ['Index', 'Mid', 'Ring', 'Pinky', 'Thumb'].map((name, digit) =>
          [1, 2, 3].map(segment => {
            const bone = joint(side + '_' + name + segment);
            const rotation = bone.getWorldQuaternion(new T.Quaternion());
            const forward = new T.Vector3(0, 1, 0).applyQuaternion(rotation);
            const toward = digit === 4
              ? middle.clone().sub(bone.getWorldPosition(new T.Vector3())).normalize().addScaledVector(palm, .38)
              : palm;
            const worldToJoint = rotation.clone().invert();
            const fan = forward.clone().cross(lateral).normalize().applyQuaternion(worldToJoint);
            const bend = forward.cross(toward).normalize().applyQuaternion(worldToJoint);
            return {bone, bend, fan, rest:bone.quaternion.clone()};
          }));
        return {
          digits, wristAxis, knuckle:joint(side + '_Mid1'), curl:0,
          long:new T.Vector3().fromArray(grip.userData.palmLong),
          palm:new T.Vector3().fromArray(grip.userData.palmNormal)
        };
      });

      // The fitted idle clip provides a flat shoe and the actual sole height for this rig.
      for (const action of actions.values()) action.setEffectiveWeight(action === idle ? 1 : 0);
      idle.time = 0;
      mixer.update(0);
      model.updateWorldMatrix(true, true);
      let skin, bodySkin;
      model.traverse(node => {
        if (!node.isSkinnedMesh) return;
        if (!skin || node.material.name === 'CourierStreetShoes') skin = node;
        if (!bodySkin && !node.material.name.startsWith('Courier')) bodySkin=node;
      });
      const crown=[];
      if (bodySkin && head) {
        const headJoints=new Set();
        head.traverse(bone=>headJoints.add(bodySkin.skeleton.bones.indexOf(bone)));
        const {position,skinIndex,skinWeight}=bodySkin.geometry.attributes;
        for(let vertex=0;vertex<position.count;vertex++){
          let linked=0;
          for(let slot=0;slot<4;slot++) if(headJoints.has(skinIndex.getComponent(vertex,slot)))
            linked+=skinWeight.getComponent(vertex,slot);
          if(linked>.36) crown.push(vertex);
        }
      }

      function crownHeight() {
        let top=-Infinity;
        bodySkin?.updateWorldMatrix(true,false);
        for (const vertex of crown) {
          bodySkin.getVertexPosition(vertex,point).applyMatrix4(bodySkin.matrixWorld);
          top=Math.max(top,point.y);
        }
        return Number.isFinite(top)?top:null;
      }
      const point = new T.Vector3();
      for (const leg of legs) {
        leg.ankle = leg.foot.getWorldPosition(point).y;
        leg.foot.getWorldQuaternion(leg.flat);
        leg.flatToe.copy(leg.toe.quaternion);
        leg.sole = [];
        if (!skin) continue;
        const indices = [leg.foot, leg.toe].map(bone => skin.skeleton.bones.indexOf(bone));
        const {position, skinIndex, skinWeight} = skin.geometry.attributes;
        for (let index = 0; index < position.count; index++) {
          let weight = 0;
          for (let slot = 0; slot < 4; slot++) {
            if (indices.includes(skinIndex.getComponent(index, slot))) weight += skinWeight.getComponent(index, slot);
          }
          if (weight > .50) leg.sole.push(index);
        }
      }

      const worldUp = new T.Vector3(0, 1, 0), worldSide = new T.Vector3(1, 0, 0);
      const worldForward = new T.Vector3(0, 0, 1);
      const parent = new T.Quaternion(), delta = new T.Quaternion(), local = new T.Quaternion();
      const thigh = new T.Vector3(), knee = new T.Vector3(), foot = new T.Vector3();
      const line = new T.Vector3(), bend = new T.Vector3(), aim = new T.Vector3(), forwardBend = new T.Vector3();
      const axisFrom = new T.Vector3(), axisTo = new T.Vector3(), target = new T.Vector3();
      const hipWorld = new T.Vector3();
      const pole = new T.Vector3(), gesture = new T.Vector3(), ankle = new T.Vector3();
      const boardYaw = new T.Quaternion();
      const rider = {left:null,right:null,heading:0,foreAft:0,transition:null,feet:[0,0],boardBlend:0,
        crown:null,crownSamples:crown.length,duck:0,hip:null,bodyBank:0,boardEdge:0,knees:[],spine:null};
      const gearCue={wind:0,shell:0,impact:0,wristGap:null};
      const shoulder=new T.Vector3(),elbowPoint=new T.Vector3(),handPoint=new T.Vector3();
      const reach=new T.Vector3(),reachPole=new T.Vector3(),elbowGoal=new T.Vector3();
      const facing=new T.Quaternion();
      const wristFacing=new T.Quaternion();
      const wristLong=new T.Vector3(), thumbward=new T.Vector3(), wristFront=new T.Vector3();
      const towardThigh=new T.Vector3(), forearmAxis=new T.Vector3();
      const animatedJoints = [hip,lowerSpine,chest,head,...legs.flatMap(leg=>[leg.thigh,leg.shin,leg.foot,leg.toe,leg.arm,leg.elbow])]
        .filter(Boolean).map(bone=>({bone,position:bone.position.clone(),rotation:bone.quaternion.clone()}));
      const step = {
        lane: 0, previousX: 0, from: 0, to: 0, direction: 0, progress: 1, balance: 0, weight: 0, feet: 0,
        began: 0, ended: null, touchedAt: null, softLanding: false, wasInAir: false, sampled: false, action: 'idle',
      };

      function rotateWorld(bone, rotation) {
        bone.parent.getWorldQuaternion(parent);
        local.copy(parent).invert().multiply(rotation).multiply(parent);
        bone.quaternion.premultiply(local);
        bone.updateWorldMatrix(false, true);
      }

      function turnBone(bone, axis, angle) {
        rotateWorld(bone, delta.setFromAxisAngle(axis, angle));
      }

      function solveLeg(leg, destination, preferred = worldForward, kneeWeight = step.feet*.72) {
        leg.thigh.getWorldPosition(thigh);
        leg.shin.getWorldPosition(knee);
        leg.foot.getWorldPosition(foot);
        const upper = thigh.distanceTo(knee), lower = knee.distanceTo(foot);
        line.copy(destination).sub(thigh);
        const length = capped(line.length(), Math.abs(upper - lower) + .004, upper + lower - .004);
        line.normalize();
        const reach = (upper * upper - lower * lower + length * length) / (2 * length);
        const rise = Math.sqrt(Math.max(0, upper * upper - reach * reach));
        forwardBend.copy(preferred).addScaledVector(line,-preferred.dot(line)).normalize();
        bend.copy(knee).sub(thigh);
        bend.addScaledVector(line, -bend.dot(line)).normalize();
        if (bend.dot(forwardBend) < .04) bend.copy(forwardBend);
        else bend.lerp(forwardBend,kneeWeight).normalize();
        aim.copy(thigh).addScaledVector(line, reach).addScaledVector(bend, rise);
        axisFrom.copy(knee).sub(thigh).normalize();
        axisTo.copy(aim).sub(thigh).normalize();
        rotateWorld(leg.thigh, delta.setFromUnitVectors(axisFrom, axisTo));
        leg.shin.getWorldPosition(knee);
        leg.foot.getWorldPosition(foot);
        axisFrom.copy(foot).sub(knee).normalize();
        axisTo.copy(thigh).addScaledVector(line, length).sub(knee).normalize();
        rotateWorld(leg.shin, delta.setFromUnitVectors(axisFrom, axisTo));
        leg.foot.parent.getWorldQuaternion(parent);
        leg.foot.quaternion.copy(parent.invert().multiply(leg.rotation));
        leg.foot.updateWorldMatrix(false, true);
      }

      function prepare(state, dt, rewind) {
        const {player, elapsed} = state;
        const air = player.action === 'jump', running = player.action === 'run';
        if (rewind || state.phase !== 'running' || !(air || running)) {
          step.lane = player.lane;
          step.previousX = player.x;
          step.direction = step.balance = step.weight = step.feet = 0;
          step.progress = 1;
          step.touchedAt = step.ended = null;
          step.wasInAir = false;
          step.action = player.action;
          for (const leg of legs) leg.offset.set(0, 0, 0);
          if (rewind) step.sampled = false;
          return null;
        }
        const goal = laneXs[player.lane + 1];
        if (step.lane !== player.lane) {
          step.from = step.previousX;
          step.to = goal;
          step.direction = Math.sign(goal - player.x) || Math.sign(goal - step.from);
          step.lane = player.lane;
          step.began = elapsed;
          step.ended = step.touchedAt = null;
          step.wasInAir = air;
          for (const leg of legs) leg.initial.copy(leg.last);
        }
        step.previousX = player.x;
        step.action = player.action;
        if (!step.direction) return null;
        const span = Math.abs(step.to - step.from);
        const p = step.progress = span > .001 ? capped(Math.abs(player.x - step.from) / span, 0, 1) : 1;
        const arrived = Math.abs(goal - player.x) < .001;
        if (air && (!arrived || step.ended === null)) step.wasInAir = true;
        if (step.wasInAir && running && step.touchedAt === null) step.touchedAt = elapsed;
        const justArrived = arrived && step.ended === null;
        if (justArrived) step.ended = elapsed;
        const settle = arrived ? 1 - eased((elapsed - step.ended) / .115) : 1;
        const arrivalBrace = step.touchedAt === null ? 0 : 1 - eased((elapsed - step.touchedAt) / .13);
        const strength = .52 + .48 * eased(span / laneXs[2]);
        const steering = (.37 + .63 * (1 - eased((p - .57) / .43))) * settle;
        const target = step.direction * strength * (steering + (air ? 0 : arrivalBrace * .20));
        const turnCue = player.turnCue || 0;
        const response = turnCue ? 100 : 64;
        step.balance += (target - step.balance) * (1 - Math.exp(-dt * response));
        step.weight = Math.max(Math.abs(step.balance), arrivalBrace * .44);
        step.softLanding = step.wasInAir && step.touchedAt !== null;
        step.feet = air ? 0 : strength * (step.softLanding ? arrivalBrace * .79 : settle);
        if (settle === 0 && arrivalBrace === 0 && (!step.wasInAir || step.touchedAt !== null) && Math.abs(step.balance) < .004) {
          step.direction = step.balance = step.weight = step.feet = 0;
          for (const leg of legs) leg.offset.set(0, 0, 0);
        }
        return justArrived && running && !step.wasInAir ? (step.direction > 0 ? .5 : 0) : null;
      }

      function apply(state, dt, root) {
        if (step.weight <= .004 && step.feet <= .002 && !legs.some(leg => leg.offset.lengthSq() > .000005)) {
          for (const leg of legs) leg.foot.getWorldPosition(leg.last);
          step.sampled = true;
          return;
        }
        root.updateMatrixWorld(true);
        if (step.weight > .004) {
          const signed = step.balance;
          turnBone(chest, worldForward, signed * .17);
          turnBone(chest, worldUp, -signed * .13);
          for (const leg of legs) {
            turnBone(leg.arm, worldSide, leg.side * signed * -.29);
            turnBone(leg.arm, worldForward, signed * .14 + leg.side * step.weight * .14);
          }
        }
        if (step.feet > .002 || step.action === 'run' && legs.some(leg => leg.offset.lengthSq() > .000005)) {
          const {player, distance} = state;
          const direction = -step.direction, p = step.progress;
          const energy = step.feet * (step.softLanding ? .67 : 1);
          hip.getWorldPosition(hipWorld);
          hipWorld.x += direction * energy * .038;
          hipWorld.y -= energy * (.045 + .038 * Math.sin(Math.PI * p));
          hip.position.copy(hip.parent.worldToLocal(hipWorld));
          hip.updateWorldMatrix(false, true);
          const response = 1 - Math.exp(-dt * (player.turnCue ? 78 : 68));
          for (const leg of legs) {
            const leading = leg.side === step.direction;
            const kick = leading ? eased((p + .025) / .85) : eased((p - .16) / .68);
            const clearance = Math.sin(kick * Math.PI) * (leading ? .24 : .20);
            const lateral = leading ? .15 + .18 * Math.sin(Math.PI * eased((p + .12) / 1.12))
              : .13 + .15 * Math.sin(Math.PI * eased((p + .04) / .91));
            target.set(-player.x - leg.side * lateral, player.y + leg.ankle + clearance,
              distance + (leading ? .046 + .22 * eased(p / .83) : -.14 - .13 * kick));
            if (!leading && step.sampled && p < .15 && !step.softLanding) {
              const hold = (1 - eased(p / .15)) * .68;
              target.x += capped(leg.initial.x - target.x, -.22, .22) * hold;
              target.z += capped(leg.initial.z - target.z, -.22, .22) * hold;
            }
            if (leading && p > .80 && !step.softLanding) {
              const plant = eased((p - .80) / .20);
              target.x += (-step.to + direction * .15 - target.x) * plant;
            }
            leg.foot.getWorldPosition(point);
            leg.offset.lerp(target.sub(point).multiplyScalar(step.feet), response);
            target.copy(point).add(leg.offset);
            leg.foot.getWorldQuaternion(leg.rotation);
            delta.setFromAxisAngle(worldUp, direction * .12).multiply(leg.flat);
            leg.rotation.slerp(delta, step.feet * (1 - clearance * 1.8));
            leg.toe.quaternion.slerp(leg.flatToe, step.feet * (1 - clearance * 1.8));
            solveLeg(leg, target);
            if (!skin || !leg.sole.length) continue;
            const floor = player.y + .013;
            for (let pass = 0; pass < 2; pass++) {
              let sole = Infinity;
              for (const index of leg.sole) {
                skin.getVertexPosition(index, point).applyMatrix4(skin.matrixWorld);
                sole = Math.min(sole, point.y);
              }
              if (sole >= floor - .002) break;
              target.y += floor - sole;
              solveLeg(leg, target);
            }
          }
        }
        for (const leg of legs) leg.foot.getWorldPosition(leg.last);
        step.sampled = true;
      }
      function moveHip(x,y,z) {
        hip.getWorldPosition(hipWorld);
        hipWorld.x+=x;
        hipWorld.y+=y;
        hipWorld.z+=z;
        hip.position.copy(hip.parent.worldToLocal(hipWorld));
        hip.updateWorldMatrix(false,true);
      }

      function poseHands(state, rideMix, root) {
        for (const [index, handRig] of fingers.entries()) {
          if (!handRig) continue;
          const leg = legs[index];
          const holding = leg.side > 0 ? gearCue.wind : 0;
          const gait = Math.sin(state.distance / STATION_STEP_METRES * Math.PI + index * Math.PI);
          const ready = state.phase === 'ready';
          let relaxed = ready ? .247 + .018 * Math.sin((state.runSequence?.age || 0) * 1.5 + index) : .35 + .09 * gait;
          if (rideMix > .02) relaxed = T.MathUtils.lerp(relaxed,
            .27 + .17 * rider.duck - rider.boardEdge * leg.side * .13, rideMix);
          const curl = T.MathUtils.lerp(relaxed, 1, holding);
          handRig.curl = curl;
          if (ready && leg.elbow) {
            leg.hand.getWorldPosition(handPoint);
            leg.elbow.getWorldPosition(elbowPoint);
            forearmAxis.copy(handPoint).sub(elbowPoint).normalize();
            aimBone(leg.hand,handRig.knuckle,forearmAxis,.50);
            leg.hand.getWorldQuaternion(wristFacing);
            wristLong.copy(handRig.long).applyQuaternion(wristFacing);
            thumbward.copy(handRig.wristAxis).applyQuaternion(wristFacing);
            hip.getWorldPosition(towardThigh).sub(handPoint);
            towardThigh.addScaledVector(wristLong,-towardThigh.dot(wristLong)).normalize();
            root.getWorldQuaternion(wristFacing);
            wristFront.set(0,0,1).applyQuaternion(wristFacing);
            wristFront.addScaledVector(wristLong,-wristFront.dot(wristLong)).normalize();
            wristFront.addScaledVector(towardThigh,leg.side<0?-.60:.13).normalize();
            const turn = Math.atan2(wristLong.dot(gesture.crossVectors(thumbward,wristFront)),thumbward.dot(wristFront));
            turnBone(leg.elbow,forearmAxis,turn*.54);
            leg.hand.quaternion.multiply(delta.setFromAxisAngle(handRig.long,turn*.46));
            leg.hand.getWorldQuaternion(wristFacing);
            handRig.thumbAhead=thumbward.copy(handRig.wristAxis).applyQuaternion(wristFacing).dot(wristFront);
            handRig.palmInward=thumbward.copy(handRig.palm).applyQuaternion(wristFacing).dot(towardThigh);
          }
          leg.hand.quaternion.multiply(delta.setFromAxisAngle(handRig.wristAxis,
            (ready ? -.035 : .045 * gait) * (1 - rideMix) + .11 * rider.duck + .13 * holding));
          for (const [digit, chain] of handRig.digits.entries()) {
            for (const [segment, {bone, bend, fan, rest}] of chain.entries()) {
              const jointCurl = digit === 4 ? [.47, .51, .37][segment] * curl
                : [.70, 1.04, .55][segment] * curl * (.83 + digit * .125);
              bone.quaternion.copy(rest);
              if (segment===0 && digit<4) {
                const drawIn = [-.093,-.024,.038,.115][digit] * (1-.40*holding) * (ready&&leg.side<0?.76:1);
                bone.quaternion.multiply(delta.setFromAxisAngle(fan,drawIn));
              }
              bone.quaternion.multiply(delta.setFromAxisAngle(bend, jointCurl));
            }
          }
          leg.hand.updateWorldMatrix(false, true);
        }
      }

      function aimBone(bone, child, direction, weight) {
        if (!bone || !child) return;
        child.getWorldPosition(axisFrom);
        bone.getWorldPosition(axisTo);
        axisFrom.sub(axisTo).normalize();
        axisTo.copy(direction).normalize();
        delta.setFromUnitVectors(axisFrom,axisTo);
        local.identity().slerp(delta,weight);
        rotateWorld(bone,delta.copy(local));
      }

      function relaxAtStation(sequence, root) {
        const waiting=sequence.kind==='station';
        if (!waiting&&sequence.kind!=='dispatch') return;
        const {progress:p,age,side}=sequence;
        const breath=Math.sin(age * Math.PI * .74);
        const strap=waiting ? eased((p-.49)/.10)*(1-eased((p-.70)/.16)) : 0;
        const relax=waiting ? 1 : 1-eased((p-.20)/.64);
        root.getWorldQuaternion(facing);
        for (const leg of legs) {
          const near=leg.side===side;
          const free=1-(near ? strap*.91 : 0);
          const swing=(waiting ? breath*.045 : Math.sin(age*Math.PI*6.3)*.16)*leg.side;
          aimBone(leg.arm,leg.elbow,gesture.set(-leg.side*(near?.24:.16),-1,.10+swing).applyQuaternion(facing),.76*relax*free);
          aimBone(leg.elbow,leg.hand,gesture.set(leg.side*(near?.12:.06),near?-.74:-.90,
            (near?.61:.29)+swing).applyQuaternion(facing),.81*relax*free);
          if (near&&strap>0) {
            aimBone(leg.arm,leg.elbow,gesture.set(leg.side*.35,-.70,.60).applyQuaternion(facing),.92*strap);
            aimBone(leg.elbow,leg.hand,gesture.set(leg.side*.63,.63,.41).applyQuaternion(facing),.94*strap);
          }
        }
        if (waiting) {
          // Keep both heels planted while the weight shifts between them.
          for (const leg of legs) {
            leg.foot.getWorldPosition(leg.initial);
            leg.foot.getWorldQuaternion(leg.rotation);
          }
          gesture.set(.024*Math.sin(p*TAU),-.011+.006*breath,0).applyQuaternion(facing);
          moveHip(gesture.x,gesture.y,gesture.z);
          pole.copy(worldForward).applyQuaternion(facing);
          for (const leg of legs) solveLeg(leg,leg.initial,pole,.38);
        }
      }

      // A rider stands across the board. The two foot targets stay in the same board transform even during lane changes.
      function rideBoard(state, root, deck, weight, lean) {
        rider.left=rider.right=null;
        rider.feet[0]=rider.feet[1]=0;
        rider.transition=null;
        rider.boardBlend=weight;
        rider.duck=0;
        rider.crown=rider.hip=null;
        rider.spine=null;
        rider.knees.length=0;
        rider.boardEdge=0;
        if (!deck || weight<=.003) return;
        root.updateMatrixWorld(true);
        const dynamicRide=state.presentationVersion >= 10;
        const cycle=state.elapsed*3.9;
        const breathe=Math.sin(cycle)*.024+Math.sin(cycle*.63+.4)*.012;
        const sway=Math.sin(state.elapsed*2.7);
        const slide=state.player.action==='slide'&&state.player.surface!=='air';
        const progress=slide?state.player.progress:0;
        const duck=slide ? eased(progress/.19)*(1-eased((progress-.67)/.30)) : 0;
        const hinge=slide ? eased((progress-.028)/.21)*(1-eased((progress-.64)/.29)) : 0;
        rider.duck=duck;
        const boardEdge=lean*(1-.72*duck);
        const balance=boardEdge+sway*.12*(1-duck);
        const load=Math.abs(boardEdge);
        rider.boardEdge=boardEdge;
        rider.bodyBank=balance;
        const mount=state.effects?.findLast(e=>e.type==='protectorOn'&&e.protectionType==='board');
        const exit=state.effects?.findLast(e=>e.type==='protectorOff'&&e.protectionType==='board');
        const mountAge=mount ? (state.tick-mount.tick)/120 : 1;
        const exitAge=exit ? (state.tick-exit.tick)/120 : 0;
        rider.transition=exit ? 'off' : mountAge<.36 ? 'on' : 'ride';
        const frontLoad=Math.sin(Math.PI*eased((mountAge-.16)/.25));
        const rearLoad=Math.sin(Math.PI*eased((mountAge-.29)/.24));
        const stepOut=exit ? Math.sin(Math.PI*eased((exitAge-.036)/.25)) : 0;
        const loading=.64*frontLoad+rearLoad;
        const transfer=.10*frontLoad-.064*rearLoad+.068*stepOut;
        moveHip((.014-balance*.165+stepOut*.060-.054*duck)*weight,
          -(.131+breathe+.079*load+.107*loading+.06*stepOut+.405*duck)*weight,
          (Math.cos(cycle)*.022+transfer-.035*load-.179*duck)*weight);
        if (dynamicRide) {
          turnBone(hip,worldUp,(Math.sin(cycle*.53)*.053-balance*.19-.14*duck)*weight);
          turnBone(hip,worldForward,balance*.17*weight);
          turnBone(hip,worldSide,.32*hinge*weight);
        }
        turnBone(chest,worldUp,(-.73+balance*.24-.32*hinge)*weight);
        turnBone(chest,worldSide,(.17+.17*loading+.092*stepOut+.57*hinge+.11*load)*weight);
        turnBone(chest,worldForward,(balance*.38-breathe)*weight);
        if (hinge>.001) {
          aimBone(lowerSpine,chest,gesture.set(.06,.27,.96),hinge*weight);
          aimBone(chest,head,gesture.set(-.06,.025,.998),hinge*.94*weight);
        }
        if (head) {
          turnBone(head,worldUp,(-.48-balance*.22+.26*hinge)*weight);
          turnBone(head,worldForward,-balance*.29*weight);
          turnBone(head,worldSide,-.12*hinge*weight);
        }
        if(duck>.08&&crown.length){
          const response=eased((duck-.05)/.92);
          const goal=state.player.y+.927;
          const flex=Math.min(.30,Math.max(0,crownHeight()-goal)*2.5)*response;
          if (flex>0) turnBone(chest,worldSide,flex);
          const excess=Math.min(.103,Math.max(0,crownHeight()-goal))*response;
          if (excess>0) moveHip(0,-excess,-excess*.18);
        }
        rider.crown=duck>.01?crownHeight():null;
        rider.hip=hip.getWorldPosition(hipWorld).toArray();
        rider.spine=chest.getWorldPosition(hipWorld).toArray();
        for (const [index,leg] of legs.entries()) {
          const front = leg.side>0;
          const counter=leg.side*(-balance*.30+Math.cos(cycle*.83)*.068);
          pole.set(front?.68:.83,0,front?.62:.46).applyQuaternion(deck.rotation);
          aimBone(leg.arm,leg.elbow,gesture.set((front?-.48:.70)*(1-.47*duck),-.52+balance*leg.side*.22+counter-.24*duck,
            (front?.54:-.43)+breathe+counter*.69+.50*duck),(.72+.16*duck)*weight);
          aimBone(leg.elbow,leg.hand,gesture.set((front?-.53:.49)*(1-.39*duck),-.18-counter-.29*duck,
            (front?.57:.24)+breathe+.38*duck),(.70+.22*duck)*weight);
          const surface = deck.contacts[index];
          const entry=eased((mountAge-(front?.067:.195))/(front?.142:.148));
          const exitGate=exit ? 1-eased((exitAge-(front?.024:.123))/(front?.125:.135)) : 1;
          const onDeck=exit ? exitGate : Math.min(entry,weight);
          const crossing=exit ? 1-exitGate : entry;
          rider.feet[index]=onDeck;
          leg.foot.getWorldPosition(ankle);
          const visualLift=root.position.y-state.player.y;
          ankle.y-=visualLift;
          if (exit && front) {
            const setDown=eased((exitAge-.102)/.073)*(1-eased((exitAge-.184)/.119));
            ankle.y=T.MathUtils.lerp(ankle.y,state.player.y+leg.ankle,setDown);
            ankle.z+=.14*setDown;
          }
          target.copy(ankle).lerp(aim.copy(surface).addScaledVector(deck.normal,leg.ankle+.005),onDeck);
          target.y+=Math.sin(Math.PI*crossing)*(front?.077:.105);
          leg.foot.getWorldQuaternion(leg.rotation);
          boardYaw.setFromAxisAngle(worldUp,front?1.25:1.02);
          delta.copy(deck.rotation).multiply(boardYaw).multiply(leg.flat);
          leg.rotation.slerp(delta,onDeck);
          leg.toe.quaternion.slerp(leg.flatToe,onDeck);
          const kneeBlend=(.70+.26*duck)*Math.max(onDeck,weight*.40);
          solveLeg(leg,target,pole,kneeBlend);
          if (!skin || !leg.sole.length || onDeck<.98) continue;
          const floor = deck.normal.dot(surface);
          let clearance = 0;
          const passes=duck>.10?7:3;
          for (let pass=0;pass<passes;pass++) {
            clearance=Infinity;
            for (const index of leg.sole) {
              skin.getVertexPosition(index,point).applyMatrix4(skin.matrixWorld);
              clearance=Math.min(clearance,deck.normal.dot(point)-floor);
            }
            if (pass===passes-1 || Math.abs(clearance-.0035)<.0025) break;
            const correction=(.0035-clearance)*(duck>.10?.57:1);
            target.addScaledVector(deck.normal,capped(correction,-.055,.055));
            solveLeg(leg,target,pole,kneeBlend);
          }
          // In the deep fold, finish the last few millimetres at the shoe plant.
          if (duck>.02) for (let pass=0;pass<2&&Math.abs(clearance-.0035)>.0035;pass++){
            leg.foot.getWorldPosition(ankle);
            ankle.addScaledVector(deck.normal,capped(.0035-clearance,-.030,.030));
            leg.foot.position.copy(leg.foot.parent.worldToLocal(ankle));
            leg.foot.updateWorldMatrix(false,true);
            clearance=Infinity;
            for (const index of leg.sole) {
              skin.getVertexPosition(index,point).applyMatrix4(skin.matrixWorld);
              clearance=Math.min(clearance,deck.normal.dot(point)-floor);
            }
          }
          rider[front?'right':'left']=clearance;
          leg.thigh.getWorldPosition(thigh);
          leg.shin.getWorldPosition(knee);
          leg.foot.getWorldPosition(foot);
          rider.knees[index]=180-(thigh.sub(knee).angleTo(foot.sub(knee))*180/Math.PI);
        }
        rider.heading=root.rotation.y;
        rider.foreAft=deck.contacts[0].distanceTo(deck.contacts[1]);
      }

      function poseGearAir(state, plantSide) {
        const joined = state.presentationVersion >= 9;
        const dynamicAir = state.presentationVersion >= 10;
        const ending = state.effects?.findLast(e=>e.type==='flightLand'||e.type==='springLand'||e.type==='land'&&e.shoesBoosted);
        const bracing = ending ? Math.sin(Math.PI*eased(ending.age/.23)) : 0;
        if (state.player.action==='flight') {
          const t=state.flightElapsed, time=state.flightRemaining;
          const nozzles=mountedPowerups?.handGear;
          const lift=Math.sin(Math.PI*eased(t/.68));
          const dropping=1-eased(time/1.06), steer=state.player.lean||0;
          const hover=dynamicAir ? Math.sin(t*4.5)*(1-.79*dropping) : 0;
          const bank=capped((state.player.turnCue||0)*.44+steer*.86,-1,1);
          const drift=bank+(dynamicAir ? hover*.09 : 0);
          const press=Math.sin(Math.PI*eased(t/.31))*(1-dropping);
          const reachDown=eased((.53-time)/.44);
          const plant=plantSide||1;
          const thrust=nozzles ? eased(t/.43)*(1-.79*dropping) : 0;
          const travel=paintedStation&&nozzles ? eased(t/.32)*(1-.58*dropping) : 0;
          if (dynamicAir) {
            moveHip((.029*hover+.088*bank)*(1-dropping*.62)+plant*.030*reachDown,
              -.137*press-.063*lift-.019*hover,.053*press+.044*reachDown);
            turnBone(hip,worldUp,.13*bank*(1-reachDown));
            turnBone(hip,worldForward,.25*bank*(1-reachDown*.6));
            if (nozzles) turnBone(hip,worldSide,.14*thrust+.19*press);
          }
          turnBone(chest,worldForward,drift*(nozzles ? .57+.06*travel : dynamicAir ? .34 : .23)*(1-.55*reachDown));
          if (travel>0) turnBone(chest,worldUp,-bank*.26*travel);
          turnBone(chest,worldSide,nozzles ? .40*thrust+.18*press+.12*lift-.12*dropping+hover*.024+.07*travel
            : -lift*.19+dropping*.14+hover*.065);
          if (head) turnBone(head,worldForward,-drift*(dynamicAir ? .16 : .13));
          for (const leg of legs) {
            const side=leg.side;
            turnBone(leg.arm,worldForward,side*(.09+lift*(joined ? .24 : .17))+drift*.14+(dynamicAir ? side*.09 : 0));
            if (dynamicAir) turnBone(leg.elbow,worldSide,-.17+side*(drift*.16+hover*.11)+dropping*.11);
            const lead=side===plant;
            turnBone(leg.thigh,worldSide,side*hover*.045-(joined ? .17*lift : 0)-press*.18
              +(dynamicAir ? -.15+side*bank*.24+.12*dropping : 0)+(nozzles ? .23*thrust : 0)
              +(lead ? -.31 : .23)*reachDown);
            turnBone(leg.shin,worldSide,.19*dropping+(joined ? .24*lift : 0)+press*.37
              +(dynamicAir ? .25*(1-dropping)+side*.09*hover : 0)+(lead ? -.21 : .31)*reachDown);
            if (travel>0) {
              aimBone(leg.arm,leg.elbow,gesture.set(-side*(.37+.33*side*drift),-.85,.08-.12*drift),.54*travel);
              aimBone(leg.elbow,leg.hand,gesture.set(-side*.27,-.58,.56+.25*side*drift),.68*travel);
            }
          }
        } else if (state.springActive || state.shoesJumping) {
          const p=state.player.progress;
          const press=Math.sin(Math.PI*eased(p/(joined ? .10 : .14)))*(1-eased(p/.20));
          const thrust=Math.sin(Math.PI*eased((p-.08)/.32));
          moveHip(0,-(dynamicAir ? .19 : joined ? .125 : .079)*press,
            dynamicAir ? -.063*press+.038*thrust : 0);
          turnBone(chest,worldSide,.15*press-.15*thrust);
          for (const leg of legs) {
            turnBone(leg.arm,worldSide,-thrust*(leg.side>0?.31:.19));
            if (dynamicAir) {
              turnBone(leg.elbow,worldSide,-.29*thrust-.12*press);
              turnBone(leg.thigh,worldSide,.28*press-.24*thrust);
            }
            turnBone(leg.shin,worldSide,-.12*thrust+(dynamicAir ? .42 : .22)*press);
          }
        } else if (ending?.type==='flightLand'&&ending.age<.28&&plantSide) {
          const settle=ending.age/.28;
          const absorb=eased(settle/.18)*(1-eased((settle-.23)/.55));
          const stepOut=eased(settle/.13)*(1-eased((settle-.24)/.55));
          for (const leg of legs) {
            leg.foot.getWorldPosition(leg.initial);
            leg.foot.getWorldQuaternion(leg.rotation);
            if (leg.side===plantSide) leg.initial.y=T.MathUtils.lerp(leg.initial.y,state.player.y+leg.ankle,.68*absorb);
            else {
              leg.initial.y+=.125*stepOut;
              leg.initial.z-=.083*stepOut;
            }
          }
          moveHip(-plantSide*.081*absorb,-.118*absorb,.048*absorb);
          turnBone(hip,worldForward,-plantSide*.16*absorb);
          turnBone(chest,worldSide,.23*absorb);
          turnBone(chest,worldUp,plantSide*.16*absorb);
          for (const leg of legs) solveLeg(leg,leg.initial,worldForward,.74*absorb);
        } else if (bracing>0) {
          // Keep the regular first running foot position when the landing crouch lowers the hips.
          for (const leg of legs) {
            leg.foot.getWorldPosition(leg.initial);
            leg.foot.getWorldQuaternion(leg.rotation);
          }
          moveHip(0,-.088*bracing,0);
          turnBone(chest,worldSide,.17*bracing);
          for (const leg of legs) solveLeg(leg,leg.initial,worldForward,.59*bracing);
        }
      }

      function contactPhase() {
        legs[0].foot.getWorldPosition(shoulder);
        legs[1].foot.getWorldPosition(elbowPoint);
        const rightFirst=Math.abs(shoulder.y-elbowPoint.y)>.018 ? shoulder.y<elbowPoint.y : shoulder.z>elbowPoint.z;
        return rightFirst ? .5 : 0;
      }

      function poseMetrics() {
        return { chest:chest.quaternion.toArray(), hip:hip.quaternion.toArray(),
          elbows:legs.map(leg=>leg.elbow?.quaternion.toArray()), knees:legs.map(leg=>leg.shin.quaternion.toArray()),
          ankles:legs.map(leg=>leg.foot.getWorldPosition(new T.Vector3()).toArray()),
          arms:legs.map(leg=>leg.arm.quaternion.toArray()),
          fingers:fingers.map(hand=>hand&&{
            curl:hand.curl, thumbAhead:hand.thumbAhead, palmInward:hand.palmInward,
            index:hand.digits[0].map(({bone,rest})=>bone.quaternion.angleTo(rest))
          }) };
      }

      function equipCue(state,grip,hold = null,rideMix = 0) {
        const joined = state.presentationVersion >= 9;
        const dynamic = state.presentationVersion >= 10;
        const stillRunning=state.player.action==='run';
        let poseRoom=stillRunning ? 1 : dynamic ? (state.player.action==='jump' ? .52 : .16) : 0;
        if (hold !== null) {
          const {action,progress=0}=state.player;
          if (action==='jump') poseRoom=1-.30*Math.sin(Math.PI*progress);
          else if (action==='slide') poseRoom=Math.max(1-eased(progress/.15),eased((progress-.83)/.17));
          else if (action==='flight') poseRoom=1-.88*eased(state.flightElapsed/.24)*eased(state.flightRemaining/.34);
        }
        const tookWind=poseRoom&&state.effects?.findLast(event=>event.type==='magnet');
        const putWind=dynamic&&poseRoom&&state.effects?.findLast(event=>event.type==='windOff');
        const tookShell=poseRoom&&state.effects?.findLast(event=>event.type==='protectorOn'&&event.protectionType==='shield');
        const hitShell=state.effects?.findLast(event=>event.type==='shieldUsed'&&event.protectionType==='shield');
        const arm=legs[0];
        const wind=gearCue.wind=hold !== null ? (grip ? hold*poseRoom*(1-.29*rideMix) : 0) : tookWind&&grip
          ? poseRoom*eased((tookWind.age-(joined ? .07 : 0))/.14)*(1-eased((tookWind.age-(joined ? .31 : .25))/.21))
          : putWind&&grip ? poseRoom*.44*Math.sin(Math.PI*eased(putWind.age/.25)) : 0;
        const shell=gearCue.shell=tookShell?poseRoom*eased(tookShell.age/.09)*(1-eased((tookShell.age-.12)/.23)):0;
        const impact=gearCue.impact=hitShell?Math.exp(-hitShell.age*9)*Math.sin(hitShell.age*23)*.83:0;
        gearCue.wristGap=null;
        if (dynamic) applyShoulder();
        if (wind>.002&&arm.hand&&arm.elbow) {
          if (hold === null) {
            turnBone(chest,worldUp,-(dynamic ? .15 : .23)*wind);
            if (dynamic) turnBone(chest,worldSide,-.083*wind);
            turnBone(chest,worldForward,.125*wind);
            if (head) turnBone(head,worldUp,.105*wind);
          }
          arm.arm.getWorldPosition(shoulder);
          arm.elbow.getWorldPosition(elbowPoint);
          arm.hand.getWorldPosition(handPoint);
          const upper=shoulder.distanceTo(elbowPoint), lower=elbowPoint.distanceTo(handPoint);
          handPoint.lerp(grip,wind);
          reach.copy(handPoint).sub(shoulder);
          const run=capped(reach.length(),Math.abs(upper-lower)+.004,upper+lower-.003);
          reach.normalize();
          const hinge=(upper*upper-lower*lower+run*run)/(2*run);
          const catchTime=tookWind ? tookWind.age : 1;
          const loaded=Math.sin(Math.PI*eased((catchTime-.17)/.25))*Number(stillRunning);
          reachPole.set(-1,.14-.94*loaded,-.40-.09*loaded);
          reachPole.addScaledVector(reach,-reachPole.dot(reach)).normalize();
          elbowGoal.copy(shoulder).addScaledVector(reach,hinge)
            .addScaledVector(reachPole,Math.sqrt(Math.max(0,upper*upper-hinge*hinge)));
          aimBone(arm.arm,arm.elbow,gesture.copy(elbowGoal).sub(shoulder),1);
          arm.elbow.getWorldPosition(elbowPoint);
          aimBone(arm.elbow,arm.hand,gesture.copy(handPoint).sub(elbowPoint),1);
          gearCue.wristGap=arm.hand.getWorldPosition(handPoint).distanceTo(grip);
          if (paintedStation&&hold!==null&&stillRunning) {
            const free=legs[1], counter=Math.sin(state.distance / STATION_STEP_METRES*Math.PI);
            const carry=wind*(1-rideMix);
            turnBone(free.arm,worldSide,(.14*counter-.18*loaded)*carry);
            turnBone(free.elbow,worldSide,(-.085+.035*counter)*carry);
          }
        }

        if (!dynamic) applyShoulder();
        function applyShoulder() {
          if (shell<=.002 && Math.abs(impact)<=.002) return;
          turnBone(chest,worldSide,.112*shell-.29*impact);
          turnBone(chest,worldForward,.059*shell+.16*impact);
          if (head) turnBone(head,worldSide,-.09*shell+.12*impact);
          for (const leg of legs) {
            turnBone(leg.arm,worldForward,leg.side*(.20*shell+.31*impact));
            turnBone(leg.arm,worldSide,-.10*shell-.35*impact);
          }
        }
      }

      function reactToPickup(state, rideMix) {
        if (!paintedStation||state.player.action!=='run') return;
        const pickup=state.effects?.findLast(e=>(e.type==='shoesOn'||e.type==='multiplierOn')&&e.age<.41);
        if (!pickup) return;
        const accent=eased(pickup.age/.085)*(1-eased((pickup.age-.13)/.25))*(1-.62*rideMix);
        const free=legs[1]; // The right hand may already be holding a magnet.
        if (pickup.type==='shoesOn') {
          if (head) turnBone(head,worldSide,.17*accent);
          turnBone(free.elbow,worldSide,-.21*accent);
          for (const leg of legs) {
            if (leg.foot.getWorldPosition(ankle).y>state.player.y+leg.ankle+.08) {
              turnBone(leg.foot,worldSide,-.14*accent);
            }
          }
        } else {
          if (head) turnBone(head,worldSide,-.065*accent);
          turnBone(free.arm,worldSide,-.16*accent);
          turnBone(free.elbow,worldSide,-.37*accent);
        }
      }
      // AnimationMixer skips unchanged properties. Restore its previous unmodified result before
      // the next sample, so procedural offsets can never accumulate on a held clip frame.
      function restoreBase() {
        for (const {bone,position,rotation} of animatedJoints) {
          bone.position.copy(position);
          bone.quaternion.copy(rotation);
        }
      }
      function saveBase() {
        for (const {bone,position,rotation} of animatedJoints) {
          position.copy(bone.position);
          rotation.copy(bone.quaternion);
        }
      }
      return { prepare,apply,rideBoard,poseGearAir,poseHands,equipCue,relaxAtStation,reactToPickup,restoreBase,saveBase,contactPhase,poseMetrics,step,rider,gearCue,
        sequenceRig:{hip,chest,head,legs,turnBone,worldUp,worldSide,worldForward} };
    }

    function makeLychee() {
      const gltf = modelPack.hero;
      const root = new T.Group();
      const pivot = new T.Group();
      root.add(pivot);
      pivot.add(gltf.scene);
      if (paintedStation) gltf.scene.scale.multiplyScalar(1.07);
      const mixer = new T.AnimationMixer(gltf.scene);
      const actions = new Map();
      for (const clip of gltf.animations) {
        const action = mixer.clipAction(clip).play();
        action.paused = true;
        if (!/^idle$|^run$/i.test(clip.name)) action.setLoop(T.LoopOnce, 1);
        actions.set(clip.name.toLowerCase(), action);
      }
      const stance = {
        idle: actions.get('idle'), run: actions.get('run'), jump: actions.get('jump'),
        slide: actions.get('roll') || actions.get('slide'), crash: actions.get('crash'),
      };
      canvas.dataset.heroClips = Object.keys(stance).filter(key => stance[key]).join(',');
      const shield = form(root, 'ring', 'mint', 0, .146, 0, .54, .54, .54, Math.PI / 2, 0, 0, 'glow');
      const footShadow = contact(scene, 0, .02, 0, 1.46, 1.17);
      if (useStationArt) footShadow.material = tracked(materials, shadowMaterial.clone());
      scene.add(root);
      const visual = {
        lastElapsed: 0, lastDistance: 0, lastAction: null, gait: 0, lean: 0,
        rightLead: false, activeMove: null, from: null, tail: null, tailAge: 0, landFrom: 0, ride: 0, rideSteer: 0, flightPlant: 0,
      };
      const aroma = form(root, 'ring', 'jade', 0, .21, 0, .79, .79, .50, Math.PI / 2, 0, 0, 'glow');
      const laneStep = useStationArt ? makeLaneStep(gltf.scene, mixer, actions, stance.idle) : null;
      const shoeParts = {};
      if (edition >= 13) {
        gltf.scene.traverse(part => {
          if (!part.isSkinnedMesh) return;
          if (part.material.name === 'CourierStreetShoes') shoeParts.street = part;
          if (part.material.name === 'CourierJumpShoes') shoeParts.jump = part;
        });
        if (!shoeParts.street || !shoeParts.jump) throw Error('信使缺少共骨架鞋部件');
        shoeParts.jump.visible = false;
      }
      return { root, pivot, mixer, actions, stance, shield, aroma, footShadow, visual, laneStep, shoeParts };
    }

    const courier = endless ? makeLychee() : makeCourier();
    const mountedPowerups = powerupArt?.attach(courier);
    const openingSilhouette = [];
    if (useStationArt) {
      const shade = tracked(materials, new T.MeshBasicMaterial({
        color: '#87d5ff', transparent: true, opacity: .57, depthWrite: false, depthFunc: T.GreaterDepth,
        polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -1.5,
      }));
      const skin = [];
      courier.pivot.traverse(mesh => { if (mesh.isSkinnedMesh) skin.push(mesh); });
      for (const source of skin) {
        const silhouette = source.clone(false);
        silhouette.material = shade;
        silhouette.renderOrder = 10;
        silhouette.frustumCulled = false;
        silhouette.visible = false;
        source.parent.add(silhouette);
        openingSilhouette.push({silhouette, source});
      }
    }

    function makePatrolMark() {
      const art = document.createElement('canvas');
      art.width = 80;
      art.height = 128;
      const ctx = art.getContext('2d');
      const shade = ctx.createRadialGradient(40, 67, 9, 40, 67, 42);
      shade.addColorStop(0, 'rgba(45,30,22,.53)');
      shade.addColorStop(.64, 'rgba(61,36,24,.20)');
      shade.addColorStop(1, 'rgba(61,36,24,0)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, 80, 128);
      for (const [x, y, tilt] of [[28, 84, -.18], [52, 49, .16]]) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(tilt);
        ctx.fillStyle = 'rgba(53,37,32,.86)';
        ctx.strokeStyle = 'rgba(237,175,110,.83)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(-6, -15, 12, 22, 5);
        ctx.roundRect(-4, 11, 8, 7, 2.7);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      const texture = tracked(textures, new T.CanvasTexture(art));
      texture.colorSpace = T.SRGBColorSpace;
      const material = tracked(materials, new T.MeshBasicMaterial({
        map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
      }));
      const mesh = form(scene, 'plane', material, 0, .027, 0, 1.35, 2.45, 1, -Math.PI / 2);
      mesh.visible = false;
      return mesh;
    }

    const patrolMark = useStationArt ? makePatrolMark() : null;

    function makeAttendant() {
      const part = kitPart('attendant');
      if (!part) return null;
      const root = new T.Group();
      const fit = new T.Group();
      const { min, max } = part.bounds;
      const scale = 1.70 / (max.y - min.y);
      fit.scale.setScalar(scale);
      fit.position.set(-scale * (min.x + max.x) * .5, -scale * min.y, -scale * (min.z + max.z) * .5);
      fit.add(part.scene);
      root.add(fit);
      contact(root, .18, .024, .12, 1.78, 1.43);
      root.visible = false;
      scene.add(root);
      const mixer = new T.AnimationMixer(part.scene);
      mixer.clipAction(part.run).play();
      return { root, mixer, lastTime: 0, gap: 3.1, x: 0, wasVisible: false };
    }

    const attendant = makeAttendant();

    function poseAttendant(state) {
      if (!attendant) return;
      const { player, chaseStrikes, elapsed, distance } = state;
      const dt = capped(elapsed - attendant.lastTime, 0, .12);
      attendant.lastTime = elapsed;
      const opening = state.openingChaseRemaining || 0;
      const pressure = state.chaseRemaining || 0;
      const caught = state.reasonCode === 'caught';
      attendant.root.visible = caught || state.phase !== 'ready' && (opening > 0 || pressure > 0);
      if (!attendant.root.visible) {
        attendant.wasVisible = false;
        return;
      }
      const worldPlayerX = -player.x;
      const lateral = worldPlayerX < -.6 ? .84 : -.84;
      const targetX = capped(worldPlayerX + lateral, -3.02, 3.02);
      if (!attendant.wasVisible || elapsed === 0) {
        attendant.gap = pressure > 0 ? 3.05 : 2.22;
        attendant.x = targetX;
      }
      attendant.wasVisible = true;
      if (opening > 0 && !chaseStrikes) {
        attendant.gap = 2.22 + 2.80 * eased(1 - opening / 3.6);
      } else {
        const pursuitTime = 5.5 - pressure;
        const followGap = caught ? 1.55
          : 3.05 - 1.35 * eased(pursuitTime / .72) + 3.24 * eased((pursuitTime - .78) / 4.48);
        attendant.gap += (followGap - attendant.gap) * (1 - Math.exp(-dt * 8));
      }
      attendant.x += (targetX - attendant.x) * (1 - Math.exp(-dt * 7));
      attendant.root.position.set(attendant.x, .026, distance - attendant.gap);
      attendant.root.rotation.z = (attendant.x - targetX) * .036;
      attendant.mixer.update(dt * capped(state.speed / 7.2, .88, 1.37));
      if (state.runSequence) window.LycheeRunPresentation?.poseAttendant(state.runSequence,{root:attendant.root,mixer:attendant.mixer,player,distance});
      if (courseMode === 'market-thirty') {
        // The running mesh faces its local +Z after the animation pose is applied.
        const dx = worldPlayerX - attendant.root.position.x;
        const dz = distance - attendant.root.position.z;
        attendant.root.rotation.y = Math.atan2(dx, dz);
      }
    }

    function poseLychee(state) {
      const { player } = state;
      const { root, pivot, mixer, actions, stance, visual, laneStep } = courier;
      if (courier.shoeParts.jump) {
        const equipped = state.shoesRemaining > 0 || state.shoesJumping === true;
        courier.shoeParts.jump.visible = equipped;
        courier.shoeParts.street.visible = !equipped;
      }
      const dynamicGear = state.presentationVersion >= 10;
      const ready = state.phase === 'ready';
      const p = capped(player.progress || 0, 0, 1);
      const rewind = ready || state.elapsed < visual.lastElapsed;
      const dt = rewind ? 0 : Math.min(.085, state.elapsed - visual.lastElapsed);
      const travel = rewind ? 0 : Math.max(0, state.distance - visual.lastDistance);
      if (rewind) {
        visual.gait = visual.lean = visual.tailAge = visual.landFrom = visual.ride = 0;
        visual.lastAction = visual.activeMove = visual.from = visual.tail = null;
        visual.slideSequence = player.slideSequence;
        visual.rightLead = false;
        visual.boardActive = false;
        visual.flightPlant = 0;
        visual.rideSteer = 0;
      }
      visual.lastElapsed = state.elapsed;
      visual.lastDistance = state.distance;
      // Keep the visible stride and the shared footfall spacing tied to distance.
      visual.gait = (visual.gait + travel / (STATION_STEP_METRES * 2)) % 1;
      visual.lean += ((player.lean || 0) - visual.lean) * (1 - Math.exp(-dt * 24));
      const ridingBoard = state.shield && state.protectionType === 'board'
        && (!dynamicGear || player.action!=='flight'&&!state.springActive);
      const leftBoard = visual.boardActive && !ridingBoard;
      visual.boardActive = ridingBoard;
      visual.ride=capped(visual.ride+(ridingBoard?1:-1)*dt/(ridingBoard?.30:.33),0,1);
      const boardTurn = ridingBoard ? capped((player.lean || 0) * .91 + (player.turnCue || 0) * .29, -1, 1) : 0;
      visual.rideSteer += (boardTurn - visual.rideSteer) * (1 - Math.exp(-dt * 16));
      const rideMix=eased(visual.ride);
      const newSupport = laneStep?.prepare(state, dt, rewind);
      if (rideMix>.03 && laneStep) laneStep.step.feet=0;
      if (newSupport != null) visual.gait = newSupport;

      const deckDuck = ridingBoard && mountedPowerups?.hasBoard && mountedPowerups.handGear
        && player.action === 'slide' && player.surface !== 'air';
      const actionName = ready ? 'idle' : deckDuck ? 'run' : player.action;
      const run = ready ? stance.idle : stance.run;
      const isJump = actionName === 'jump';
      const isRoll = actionName === 'slide';
      const isFlight = actionName === 'flight';
      const exitingFlight = dynamicGear && visual.lastAction === 'flight' && actionName === 'run';
      if (isFlight && visual.lastAction!=='flight') visual.flightPlant=visual.gait>=.25&&visual.gait<.75 ? 1 : -1;
      if (isFlight && state.flightRemaining>.55 && Math.abs(player.lean)>.34)
        visual.flightPlant=player.lean>0 ? 1 : -1;
      const exitingJump = visual.lastAction === 'jump' && actionName === 'run';
      const exitingRoll = visual.lastAction === 'slide' && actionName === 'run';
      const repeatingRoll = isRoll && visual.lastAction === 'slide' && visual.slideSequence !== player.slideSequence;
      if (repeatingRoll || (visual.lastAction !== actionName && (isJump || isRoll))) {
        visual.rightLead = visual.gait >= .25 && visual.gait < .75;
        visual.from = repeatingRoll ? null : visual.activeMove;
        visual.airRoll = isRoll && (visual.lastAction === 'jump' || player.surface === 'air');
      }
      const alternate = visual.rightLead && (isJump || isRoll)
        ? actions.get(isJump ? 'jumpr' : 'rollr') : null;
      const move = isFlight ? stance.jump : ready || actionName === 'run' ? null : alternate || stance[actionName];
      if (exitingJump || exitingRoll) {
        const rightPlant = exitingJump ? !visual.rightLead : visual.rightLead;
        visual.gait = rightPlant ? .5 : 0;
      }
      if (dynamicGear && leftBoard && !exitingFlight) {
        const steppedOff=state.effects?.some(event=>event.type==='protectorOff'
          && event.protectionType==='board' && state.tick-event.tick<=5);
        visual.gait = steppedOff ? .5 : laneStep?.contactPhase() ?? visual.gait;
      }
      if (exitingFlight) visual.gait = visual.flightPlant>0 ? .5 : 0;
      if (exitingFlight) {
        visual.tail = visual.activeMove;
        visual.tailAge = 0;
      }
      for (const action of actions.values()) action.setEffectiveWeight(0);
      let mix = 0;
      if (move && isFlight) {
        const descending=1-eased(state.flightRemaining/1.05);
        move.time = (dynamicGear
          ? .20+.22*eased(state.flightElapsed/.68)+.041*Math.sin(state.flightElapsed*4.9)+.26*descending
          : .33+.03*Math.sin(state.elapsed*5)+.26*descending)*move.getClip().duration;
        mix = dynamicGear ? eased(state.flightElapsed/.18) : eased(state.flightElapsed/.23)*eased(state.flightRemaining/.28);
        visual.tail = visual.from = null;
      } else if (move) {
        const airRoll = isRoll && visual.airRoll;
        const entry = isRoll ? (airRoll ? .052 : .075) : .10;
        mix = eased((p + (airRoll ? .008 : 0)) / entry);
        move.time = Math.min(.999999, isJump ? p * .78 : p) * move.getClip().duration;
        if (isRoll && p > .84) {
          // Bring the running loop in on the foot that unfolds under the hip.
          visual.gait = ((visual.rightLead ? .5 : 0) + (p - 1) * .78
            * state.speed / (STATION_STEP_METRES * 2) + 2) % 1;
          mix *= 1 - eased((p - .84) / .16);
        }
        if (visual.from && visual.from !== move && p < entry) visual.from.setEffectiveWeight(1 - mix);
        else visual.from = null;
        visual.tail = isJump ? move : null;
        visual.tailAge = 0;
      } else if (visual.tail && actionName === 'run') {
        if (exitingJump||exitingFlight) visual.landFrom = visual.tail.time / visual.tail.getClip().duration;
        visual.tailAge += dt;
        const landing = capped(visual.tailAge / .19, 0, 1);
        const phase = landing < .35
          ? visual.landFrom + (.865 - visual.landFrom) * eased(landing / .35)
          : .865 + .135 * eased((landing - .35) / .65);
        visual.tail.time = Math.min(.999999, phase) * visual.tail.getClip().duration;
        const flightStep=state.effects?.some(e=>e.type==='flightLand'&&e.age<.25);
        mix = flightStep ? .58*(1-eased(landing/.76)) : 1 - eased((landing - .22) / .78);
        visual.tail.setEffectiveWeight(mix);
        if (landing >= 1) visual.tail = null;
      } else {
        visual.tail = null;
      }
      if (run) {
        run.time = visual.gait * run.getClip().duration;
        const baseWeight = move && visual.from ? 0 : 1 - mix;
        const rideWeight = actionName === 'run' && stance.idle ? rideMix : 0;
        run.setEffectiveWeight(baseWeight*(1-rideWeight));
        if (rideWeight>0) {
          stance.idle.time = dynamicGear ? ((state.elapsed*.71)%1)*stance.idle.getClip().duration : 0;
          stance.idle.setEffectiveWeight(baseWeight*rideWeight);
        }
      }
      if (paintedStation&&ready&&stance.run&&state.runSequence?.kind==='dispatch') {
        const progress=state.runSequence.progress;
        const lead=eased((progress-.39)/.59);
        stance.idle?.setEffectiveWeight(1-lead);
        stance.run.time=capped(.34+1.2*(progress-.45),0,.999999)*stance.run.getClip().duration;
        stance.run.setEffectiveWeight(lead);
      }
      if (move) move.setEffectiveWeight(run ? mix : 1);
      laneStep?.restoreBase();
      visual.activeMove = move;
      visual.lastAction = actionName;
      visual.slideSequence = player.slideSequence;
      mixer.update(0);
      laneStep?.saveBase();

      const compress = isFlight && state.flightElapsed < .24 ? 1-eased((state.flightElapsed-.082)/.16) : 0;
      const mountHeight = player.y - Math.min(player.y,.28)*compress;
      root.position.set(-player.x, mountHeight+(mountedPowerups?.boardFootHeight||.31)*rideMix, state.distance);
      const rolling = move && player.action === 'slide';
      // Renderer X is the inverse of the simulation's lane direction.
      const cue = rolling ? 0 : player.turnCue || 0;
      const turnLean = laneStep?.step.direction ? laneStep.step.balance : visual.lean * (1 - Math.abs(cue)) + cue * .70;
      root.rotation.y = (-turnLean*(rolling?.045:isFlight&&paintedStation?.49:.36))*(1-rideMix)+(1.28-turnLean*.13)*rideMix;
      const fallback = player.action === 'slide' && !move && !deckDuck ? Math.sin(Math.PI * p) : 0;
      const landing = player.action === 'run' ? state.effects?.find(effect => effect.type === 'land' && effect.age < .17) : null;
      const settle = landing && !visual.tail ? Math.sin(Math.PI * landing.age / .17) * .025 : 0;
      const stumble = player.action === 'stumble' ? .25 * Math.sin(p * Math.PI) : 0;
      pivot.scale.set(1 + settle * .30, 1 - fallback * .42 - settle, 1 + settle * .15);
      pivot.rotation.set(fallback * .2 + settle + stumble * .3, 0,
        turnLean*(rolling?.025:player.action==='run'?.26:.14)*(1-.65*rideMix)+stumble*Math.sin(p*TAU));
      if (player.action === 'crash' && !move) {
        const impact = state.effects?.find(effect => effect.type === 'crash' && effect.age < .42);
        pivot.rotation.x = impact ? .72 * eased(impact.age / .16) : .72;
      }
      laneStep?.apply(state, dt, root);
      const riding = mountedPowerups?.prepareBoard(state,visual.rideSteer);
      laneStep?.rideBoard(state,root,riding,
        player.action==='run'||player.action==='stumble'||deckDuck?rideMix:0,visual.rideSteer);
      if (rideMix<.5) laneStep?.poseGearAir(state,visual.flightPlant);
      const intakeGrip=mountedPowerups?.prepareWind(state);
      if (mountedPowerups?.handGear) laneStep?.equipCue(state,intakeGrip,mountedPowerups.hold,rideMix);
      else laneStep?.equipCue(state,rideMix<.4?intakeGrip:null);
      laneStep?.reactToPickup(state,rideMix);
      const intro=stationSequence(state);
      if (intro) {
        const wait=1-intro.dispatch;
        root.position.x+=wait*intro.side*.43;
        root.position.z-=wait*1.10;
        root.rotation.y+=wait*(Math.PI+intro.side*.42);
      }
      if (state.runSequence) window.LycheeRunPresentation?.poseHero(state.runSequence,{root,pivot,rig:laneStep?.sequenceRig});
      if (paintedStation&&state.runSequence) laneStep?.relaxAtStation(state.runSequence,root);
      laneStep?.poseHands(state,rideMix,root);
    }

    function poseCourier(state) {
      const player = state.player;
      const stride = state.distance * 4.14;
      const running = player.action === 'run';
      const jumping = player.action === 'jump';
      const sliding = player.action === 'slide';
      const stumbling = player.action === 'stumble';
      const crashing = player.action === 'crash';
      const p = capped(player.progress || 0, 0, 1);
      const motion = state.phase === 'ready' ? .08 : 1;
      const slideWeight = sliding ? Math.min(1, p * 9 + .34, (1 - p) * 8 + .22) : 0;
      const pitch = sliding ? slideWeight * .67 : jumping ? -.21 + p * .43 : crashing ? .67 * Math.max(p, .4) : .14;
      const roll = (player.lean || 0) * .20 + (stumbling ? Math.sin(p * 13) * .22 : 0) + (crashing ? p * .52 : 0);
      courier.root.position.set(-player.x, player.y, state.distance);
      courier.root.rotation.y = (player.lean || 0) * .11;
      courier.pivot.position.y = running ? Math.abs(Math.cos(stride)) * .022 * motion : -.15 * slideWeight;
      courier.pivot.rotation.set(pitch, 0, roll);
      courier.pivot.scale.y = .84 * (1 - slideWeight * .39);
      for (const { hip, knee, side } of courier.legs) {
        const swing = Math.sin(stride) * side * motion;
        hip.rotation.x = sliding ? -1.1 + side * .13 : jumping ? -.64 + side * .42 : swing * .59;
        hip.rotation.z = sliding ? side * .13 : side * .022;
        knee.rotation.x = sliding ? 1.56 : jumping ? 1.05 : Math.max(0, swing * .93) + .13;
      }
      for (const { arm, elbow, side } of courier.arms) {
        arm.rotation.z = side * (jumping ? .36 : .15 + slideWeight * .37);
        arm.rotation.x = sliding ? 1.0 : jumping ? -.3 - side * .41 : -Math.sin(stride) * side * .5 * motion;
        elbow.rotation.x = sliding ? -.18 : -.81 + side * .16;
      }
    }

    function pose(state) {
      if (endless) poseLychee(state);
      else poseCourier(state);
      const player = state.player;
      courier.shield.visible = Boolean(state.shield && !(mountedPowerups?.couldLoadShell || state.protectionType === 'board'));
      courier.shield.rotation.z = state.elapsed * .8;
      if (courier.aroma) {
        courier.aroma.visible = state.magnetRemaining > 0 && !mountedPowerups?.couldLoadWind;
        const pulse = 1 + .13 * Math.sin(state.elapsed * 7);
        courier.aroma.scale.set(.79 * pulse, .79 * pulse, .50);
        courier.aroma.rotation.z = state.elapsed * 1.5;
      }
      let ground = 0;
      for (const piece of state.objects) {
        if (piece.type !== 'ramp' && piece.type !== 'parked' && !(edition >= 14 && piece.type === 'moving')) continue;
        if (state.distance < piece.start || state.distance > piece.end) continue;
        if (Math.abs(player.x - piece.x) > piece.width * .5) continue;
        let rise = piece.height;
        if (piece.type === 'ramp') {
          const fraction = (state.distance - piece.start) / (piece.end - piece.start);
          rise *= piece.descending ? 1 - fraction : fraction;
        }
        const base = (piece.y || 0) + rise;
        if (player.y + .1 >= base) ground = Math.max(ground, base);
      }
      const height = useStationArt ? Math.max(0, player.y - ground) : player.y - ground;
      const staged=stationSequence(state) ? courier.root.position : null;
      courier.footShadow.position.set((staged?.x ?? -player.x) + (useStationArt ? .13 + height * .40 : 0),
        ground + (useStationArt ? .030 : .021), (staged?.z ?? state.distance) + (useStationArt ? .11 + height * .28 : 0));
      courier.footShadow.scale.x = 1.25 + height * .27;
      courier.footShadow.scale.y = .93 + height * .23;
      if (useStationArt) courier.footShadow.material.opacity = 1 - capped(height * .25, 0, .62);
      return ground;
    }

    const effects = new T.InstancedMesh(shape('rock'), mat('#ffffff', 'glow'), 132);
    effects.frustumCulled = false;
    effects.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(effects);
    const claimSparks = useStationArt ? new T.InstancedMesh(shape('star'),mat('#ffe3a2','glow'),8) : null;
    if (claimSparks) {
      claimSparks.frustumCulled=false;
      claimSparks.instanceMatrix.setUsage(T.DynamicDrawUsage);
      claimSparks.count=0;
      scene.add(claimSparks);
    }
    const effectTable = {
      pickup: [8, .45, 'glint', 1.4], shield: [12, .63, 'mint', 2.0], shieldUsed: [18, .62, 'mint', 2.6],
      magnet: [17, .63, 'mint', 2.7], magnetStarted: [17, .63, 'mint', 2.7],
      protectorReady: [12, .53, 'mint', 1.6], protectorOn: [14, .57, 'mint', 2.0],
      harvest: [10, .47, 'cream', 1.5],
      bump: [9, .47, 'gold', 1.6], crash: [19, .7, 'softFruit', 2.8],
      jump: [4, .35, 'sandstone', 1.1], land: [7, .43, 'sandstone', 1.3],
      slide: [5, .38, 'cream', 1.0], switch: [3, .28, 'sandstone', .9], finish: [17, .93, 'glint', 1.8]
    };
    const stationEffects = {
      pickup: [4,.22,'glint',.88], harvest:[5,.30,'cream',.94], bump:[14,.55,'gold',1.9],
      impact: [19, .57, 'softFruit', 2.45], crash: [22, .68, 'softFruit', 2.65],
    };
    const effectColors = Object.fromEntries(['glint', 'mint', 'gold', 'softFruit', 'sandstone', 'cream']
      .map(color => [color, new T.Color(palette[color])]));

    function drawEffects(state) {
      let count = 0;
      let flashes=0;
      if (patrolMark) {
        const pressure = state.chaseStrikes || 0;
        const advance = .13 * Math.sin(state.elapsed * 13);
        patrolMark.visible = pressure > 0 && state.player.y < .31 && !attendant?.root.visible;
        patrolMark.position.set(-state.player.x + (pressure === 1 ? .22 : .03), .096,
          state.distance - (pressure === 1 ? 2.60 : 1.88) + advance);
        patrolMark.material.opacity = pressure === 1 ? .87 + advance * .72 : 1;
      }
      for (const event of state.effects || []) {
        if (mountedPowerups && (event.type === 'shieldUsed' || event.type === 'protectorOn'
          || mountedPowerups.couldLoadWind && (event.type === 'magnet' || event.type === 'pickup' && event.attracted))) continue;
        const type = /^(flight|spring)Land$/.test(event.type) ? 'land' : event.type;
        const preset = useStationArt && stationEffects[type] || effectTable[type];
        if (!preset) continue;
        const [total, end, color, spread] = preset;
        const age = event.age || 0;
        if (age < 0 || age >= end) continue;
        const z = Number.isFinite(event.z) ? event.z : state.distance;
        const coin = useStationArt && event.type === 'pickup';
        const highFruit = coin && (state.springActive || state.shoesJumping || state.flightRemaining > 0);
        if (coin&&age<.14&&flashes<claimSparks.instanceMatrix.count) {
          const life=1-eased(age/.14);
          const radius=(.028+.086*life)*(highFruit?.77:1);
          dummy.position.set(-event.x,(event.y||.4)+.11*age,z+.05);
          dummy.quaternion.copy(camera.quaternion);
          dummy.rotateZ(z*.14);
          dummy.scale.set(radius*.78,radius,radius);
          dummy.updateMatrix();
          claimSparks.setMatrixAt(flashes++,dummy.matrix);
        }
        for (let index = 0; index < (highFruit?3:total) && count < effects.instanceMatrix.count; index += 1) {
          const turn = index * 2.4 + (event.z || 0) * .16;
          const distance = age * spread * (.63 + seed(index + 71) * .67);
          const radius=coin ? (.018+seed(index*13)*.031)*(1-age/end)+.003
            : (.037+seed(index*13)*.065)*(1-age/end)+.004;
          const y = (event.y || 0) + Math.max(0, age * (.45 + seed(index * 21) * 1.8) - age * age * 1.61);
          dummy.position.set(-event.x + Math.cos(turn) * distance, y + .045, z + Math.sin(turn) * distance);
          dummy.rotation.set(turn, turn * .34, turn * .5);
          dummy.scale.set(radius,radius*(coin&&index===0?1.3:1),radius*(coin?1:1.5));
          dummy.updateMatrix();
          effects.setMatrixAt(count, dummy.matrix);
          effects.setColorAt(count, effectColors[coin && index % 3 ? 'cream' : color]);
          count += 1;
        }
      }
      effects.count = count;
      effects.instanceMatrix.needsUpdate = true;
      if (effects.instanceColor) effects.instanceColor.needsUpdate = true;
      if (claimSparks) {
        claimSparks.count=flashes;
        if (flashes) claimSparks.instanceMatrix.needsUpdate=true;
      }
    }

    let width = 0;
    let height = 0;
    let density = 0;
    let disposed = false;
    let previousTime = 0;
    let cameraGround = 0;
    let cameraLateral = 0;
    let cameraClimb = 0;
    let cameraFlight = 0;
    let cameraTailOffset = 0;
    const cameraMetrics = {};
    const orchardFrustum = new T.Frustum();
    const viewProjection = new T.Matrix4();

    function resize() {
      const clientWidth = Math.max(1, canvas.clientWidth);
      const clientHeight = Math.max(1, canvas.clientHeight);
      const limit = customScene ? Math.min(1.6,Math.sqrt(850000/(clientWidth*clientHeight))) : endless ? 1.15 : 1.4;
      const pixelRatio = Math.min(window.devicePixelRatio || 1,limit);
      if (clientWidth === width && clientHeight === height && pixelRatio === density) return;
      width = clientWidth;
      height = clientHeight;
      density = pixelRatio;
      renderer.setPixelRatio(density);
      renderer.setSize(width, height, false);
      if (distanceUniforms) renderer.getDrawingBufferSize(distanceUniforms.canvasSize.value);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }

    const groundProjection = new T.Vector3();
    const courierSightline = new T.Ray();
    const vehicleBounds = new T.Box3();
    const sightlineHit = new T.Vector3();
    const trailingBounds = new T.Box3();

    function clearPassedObstructions(state, ground) {
      let hidden = 0;
      for (const item of state.objects) {
        if (item.type !== 'beam') continue;
        const group=active.get(item.id);
        if (!group) continue;
        group.visible=true;
        if (item.end >= state.distance-.26 || item.end < camera.position.z-.24) continue;
        const half=item.width*.5+.035;
        const base=item.y || 0;
        const top=base+item.height;
        trailingBounds.min.set(-item.x-half,base,item.start-.045);
        trailingBounds.max.set(-item.x+half,top+.045,item.end+.045);
        // A fully cleared prop can still stand between the follower camera and the next footfall.
        const cameraInside=camera.position.x>=trailingBounds.min.x-.12&&camera.position.x<=trailingBounds.max.x+.12
          && camera.position.y<=top+.18&&camera.position.z>=item.start-.36&&camera.position.z<=item.end+.08;
        courierSightline.origin.copy(camera.position);
        const targetX=-state.player.x;
        const blocks=(targetY,targetZ)=>{
          courierSightline.direction.set(targetX,targetY,targetZ).sub(camera.position);
          const depth=courierSightline.direction.lengthSq();
          courierSightline.direction.normalize();
          const hit=courierSightline.intersectBox(trailingBounds,sightlineHit);
          return hit && hit.distanceToSquared(camera.position)<depth;
        };
        if (cameraInside || blocks(state.player.y+.69,state.distance) || blocks(ground+.06,state.distance+1.1)) {
          group.visible=false;
          hidden++;
        }
      }
      return hidden;
    }

    function locomotiveHidesCourier(state, playerX) {
      const { player, distance } = state;
      const chestHeight = player.y + (player.action === 'slide' ? .45 : 1.02);
      courierSightline.origin.copy(camera.position);
      courierSightline.direction.set(playerX, chestHeight, distance).sub(camera.position);
      const depthSquared = courierSightline.direction.lengthSq();
      courierSightline.direction.normalize();
      return state.objects.some(vehicle => {
        if (!isVehicle(vehicle.type) || vehicle.end < camera.position.z || vehicle.start >= distance) return false;
        const half = vehicle.width / 2;
        const base = vehicle.y || 0;
        vehicleBounds.min.set(-vehicle.x - half, base, vehicle.start);
        vehicleBounds.max.set(-vehicle.x + half, base + vehicle.height, vehicle.end);
        const hit = courierSightline.intersectBox(vehicleBounds, sightlineHit);
        return hit !== null && hit.distanceToSquared(camera.position) < depthSquared - .05;
      });
    }

    function clearTrainTail(state, playerX, ground, dt, reset) {
      const { distance } = state;
      const x = camera.position.x, z = camera.position.z;
      let left = -Infinity, right = Infinity;
      for (const train of state.objects) {
        if (!isVehicle(train.type) || train.end <= z || train.end >= distance - .26) continue;
        const top = (train.y || 0) + train.height;
        if (camera.position.y > top + .18 && ground > top + .18) continue;
        const side = Math.sign(train.x || playerX);
        if (!side) continue;
        const flank = -side * train.x + train.width * .5 + .23;
        // Both the courier and the immediate landing point must clear the inner train flank.
        const near = fraction => (flank - side * playerX * fraction) / (1 - fraction);
        const end = train.end + .06 - z;
        const landing = end / (distance + 1.1 - z);
        const body = end / (distance - z);
        const front = Math.max(0, train.start - z) / (distance - z);
        const boundary = Math.max(near(front), near(landing), near(body));
        if (side > 0) left = Math.max(left, boundary);
        else right = Math.min(right, -boundary);
      }
      const release = reset ? 0 : cameraTailOffset * Math.exp(-dt * 12);
      const safe = left <= right ? capped(x + release, left, right) : x + release;
      cameraTailOffset = capped(safe - x, -1.95, 1.95);
      camera.position.x += cameraTailOffset;
      const turn = Math.min(1, Math.abs(cameraTailOffset) * .75);
      lookout.x = T.MathUtils.lerp(lookout.x, playerX, turn) - cameraTailOffset * .82;
    }

    function stationSequence(state) {
      const sequence=state.runSequence;
      if (!paintedStation || (sequence?.kind!=='station' && sequence?.kind!=='dispatch')) return null;
      return { side:sequence.side || -1, dispatch:sequence.kind==='dispatch' ? eased(sequence.progress) : 0 };
    }

    function updateV11Camera(state, ground, shake) {
      const playerX = -state.player.x;
      const playerHeight = state.player.y;
      const reset = state.elapsed < previousTime || state.phase === 'ready' || cameraMetrics.version !== 11;
      const dt = capped(state.elapsed - previousTime, 0, .12);
      previousTime = state.elapsed;
      const flying = paintedStation && state.flightRemaining > 0;
      if (reset) cameraFlight = Number(flying);
      else cameraFlight += (Number(flying)-cameraFlight)*(1-Math.exp(-dt*(flying ? 5.8 : 4.7)));
      const flight = paintedStation ? cameraFlight : 0;
      const followCourier = courseMode === 'market-thirty';
      const speedFraction = followCourier ? (state.speed - 15) / 30 : (state.speed - 6.3) / (12.2 - 6.3);
      const targetFov = (paintedStation ? 54 : 58) + (paintedStation ? 4 : 10)
        * capped(speedFraction, 0, 1) + 1.8*flight;
      if (reset) {
        cameraLateral = playerX;
        cameraGround = playerHeight;
      } else {
        cameraLateral = T.MathUtils.lerp(cameraLateral, playerX, 1-Math.exp(-(followCourier ? 12 : 6.5)*dt));
        cameraGround = T.MathUtils.lerp(cameraGround, playerHeight, Math.min(1, 4 * dt));
      }
      if (reset || Math.abs(camera.fov - targetFov) > .01) {
        camera.fov = reset ? targetFov : T.MathUtils.lerp(camera.fov, targetFov, Math.min(1, 2.5 * dt));
        camera.updateProjectionMatrix();
      }
      const follow=stationCameraFollow+.64*flight;
      const lead=stationCameraLead+2.40*flight;
      const floorHeight=paintedStation ? 3.05*stationCameraScale : stationCameraHeight;
      const floorAim=paintedStation ? .96*stationCameraScale : stationCameraAimHeight;
      camera.position.set(cameraLateral * .72 + Math.sin(shake * 89) * shake,
        floorHeight + cameraGround * (.45+.41*flight)+.48*flight, state.distance - follow);
      lookout.set(playerX * (.50-.12*flight), floorAim + playerHeight*(1-.35*flight)-.22*flight, state.distance + lead);
      if (followCourier) {
        camera.position.x = .91 * cameraLateral + Math.sin(shake * 89) * shake;
        // Follow an elevated track as a new floor; absorb the short hop above it.
        const onSurface = state.player.surface !== 'air' && !flying;
        if (reset) cameraClimb = ground;
        else if (onSurface) cameraClimb += (ground - cameraClimb) * (1-Math.exp(-7*dt));
        const base = cameraClimb * (1-flight);
        camera.position.y = floorHeight + base + (cameraGround-base)*(.33+.58*flight)+.28*flight;
        lookout.set(.83*cameraLateral, floorAim + base + (cameraGround-base)*(.48+.28*flight), state.distance+lead);
      }
      const intro=stationSequence(state);
      if (paintedStation && !intro) clearTrainTail(state, playerX, ground, dt, reset);
      if (intro) {
        cameraTailOffset = 0;
        const wait=1-intro.dispatch;
        camera.position.x=T.MathUtils.lerp(camera.position.x,-intro.side*.72,wait);
        camera.position.y=T.MathUtils.lerp(camera.position.y,2.24,wait);
        camera.position.z=T.MathUtils.lerp(camera.position.z,state.distance-4.22,wait);
        lookout.x=T.MathUtils.lerp(lookout.x,intro.side*.32,wait);
        lookout.y=T.MathUtils.lerp(lookout.y,1.18,wait);
        lookout.z=T.MathUtils.lerp(lookout.z,state.distance-.62,wait);
        camera.fov=T.MathUtils.lerp(camera.fov,48,wait);
        camera.updateProjectionMatrix();
      }
      const vehicleOcclusion = locomotiveHidesCourier(state, playerX);
      for (const {silhouette,source} of openingSilhouette) silhouette.visible = vehicleOcclusion && source.visible;
      camera.lookAt(lookout);
      camera.updateMatrixWorld();
      const trailingOccluders=paintedStation ? clearPassedObstructions(state,ground) : 0;
      const projected = groundProjection.set(playerX, ground, state.distance).project(camera);
      const span = Math.hypot(lookout.x - camera.position.x, lookout.z - camera.position.z);
      Object.assign(cameraMetrics, {
        version: 11, mode: intro ? 'station' : flight>.03 ? 'flight' : 'ground', flight,
        follow:state.distance-camera.position.z, pitch: Math.atan2(camera.position.y - lookout.y, span),
        ground, cameraGround, climb: cameraGround - ground, floorAnchor: (1 - projected.y) / 2,
        x: camera.position.x, y: camera.position.y, fov: camera.fov, targetFov,
        lookX: lookout.x, lookY: lookout.y, lookAhead:lookout.z-state.distance, vehicleOcclusion,trailingOccluders,
        trainTailOffset: cameraTailOffset,
      });
    }

    function updateLegacyCamera(state, ground, shake) {
      if (camera.fov !== baseFov) {
        camera.fov = baseFov;
        camera.updateProjectionMatrix();
      }
      const targetX = -state.player.x * (useStationArt ? .82 : .51);
      if (state.elapsed < previousTime || state.phase === 'ready') {
        cameraGround = ground;
        cameraLateral = targetX;
        cameraClimb = 0;
      }
      const dt = capped(state.elapsed - previousTime, 0, .12);
      previousTime = state.elapsed;
      const closeCamera = state.presentationVersion >= 9;
      const lowCamera = state.presentationVersion >= 10;
      let visibleSupport = ground;
      if (closeCamera && state.player.action === 'jump' && cameraGround > ground + .3) {
        // Keep the camera on the coach level across a real gap. Follow the runner down only on an exit.
        const nextDeck = state.objects.find(item => item.type === 'parked' && item.roofChain != null
          && item.start > state.distance && item.start - state.distance <= 2.72
          && Math.abs(item.x - state.player.x) <= item.width * .5
          && item.height <= state.player.y + .07);
        visibleSupport = nextDeck?.height ?? Math.max(ground, Math.min(cameraGround, state.player.y - .39));
      }
      cameraGround += (visibleSupport - cameraGround)
        * (1 - Math.exp(-dt * (closeCamera && visibleSupport < cameraGround ? 6.7 : 11)));
      if (useStationArt) cameraLateral += (targetX - cameraLateral) * (1 - Math.exp(-dt * 14));
      const camX = useStationArt ? cameraLateral : targetX;
      const flying = state.flightRemaining>0;
      const climb = flying ? capped((state.player.y-1.35)*.78,0,1.96)
        : state.springActive ? capped((state.player.y-1.52)*.58,0,1.64) : 0;
      const elevation = Math.min(4.2,endless?cameraGround+climb:state.player.y);
      const camHeight = (useStationArt?2.72:4.55)+elevation*(useStationArt?.86:.48);
      const speedRoom = eased((state.speed-6.3)/5.9)*.24;
      const followDistance = useStationArt ? 5.55+speedRoom+climb*(flying?.22:.40) : endless ? 8.45 : 7.5;
      camera.position.set(camX + Math.sin(shake * 89) * shake, camHeight, state.distance - followDistance);
      const leadDistance = useStationArt ? 12.6 : 10.4;
      lookout.set(camX*(useStationArt?.62:.2/.51),(useStationArt?.23+climb*.23:1.37)
        +elevation*(useStationArt?.77:.31),state.distance+leadDistance);
      if (useStationArt && state.presentationVersion >= 8) {
        const opening = state.openingLayout;
        const firstExit = opening?.firstExit ?? 17.5;
        const secondExit = opening?.secondExit ?? 29;
        const departure = eased((state.distance - firstExit) / Math.max(8, secondExit + 3.5 - firstExit));
        const lift = closeCamera && flying ? capped((state.player.y - .70) * .88, 0, 2.83) : climb;
        cameraClimb += (lift - cameraClimb) * (1 - Math.exp(-dt * (lift > cameraClimb ? 10 : 7)));
        const room = lowCamera ? cameraClimb*.56 + .25*capped(cameraGround,0,2.6)
          : closeCamera ? cameraClimb*.37 + .18*capped(cameraGround,0,2.6) : cameraClimb*.20;
        const follow = T.MathUtils.lerp(lowCamera ? 9.62 : 10.15,
          lowCamera ? 6.18 : closeCamera ? 8.10 : 11.20, departure) + speedRoom + room;
        const heightAboveTrack = T.MathUtils.lerp(lowCamera ? 3.46 : 4.20,
          lowCamera ? 2.38 : closeCamera ? 3.12 : 5.10, departure);
        const visualGround = cameraGround + cameraClimb * (closeCamera ? .95 : .83);
        const floorAnchor = T.MathUtils.lerp(lowCamera ? .772 : .758, closeCamera ? .836 : .843, departure);
        const laneDirection = Math.sign(state.player.x);
        const laneOpening = laneDirection === opening?.earlyLane ? firstExit : secondExit;
        const lateralRoom = T.MathUtils.lerp(.70, 2.5, eased((state.distance - laneOpening - follow * .40) / 5.4));
        const outside = eased((Math.abs(state.player.x) - .48) / 1.42);
        const clearOfTail = state.distance - laneOpening;
        let peel = opening && clearOfTail > 0 ? outside * (1 - eased((clearOfTail - 1.8) / 5.3)) : 0;
        let left = -Infinity, right = Infinity;
        let centerTail=false;
        if (lowCamera) {
          const cameraZ=state.distance-follow;
          for (const wall of state.objects) {
            if (!wall.trainWall || cameraZ<wall.start-.24 || cameraZ>wall.end+.24) continue;
            if (heightAboveTrack+visualGround<wall.height+.20) {
              const center=-wall.x;
              const inRight=-state.player.x>0 || Math.abs(state.player.x)<.14&&camX>0;
              if (center<0 || center===0&&inRight) left=Math.max(left,center+wall.width*.5+.18);
              else right=Math.min(right,center-wall.width*.5-.18);
            }
            const behind=state.distance-wall.end;
            if (wall.x===0 && behind>=0 && state.player.y<wall.height+.10
              && Math.abs(state.player.x)<wall.width*.56) centerTail=true;
            if (behind>=0 && state.player.y<wall.height+.10 && Math.sign(wall.x)===laneDirection) {
              peel=Math.max(peel,outside*(1-eased((behind-1.0)/(follow+1))));
            }
          }
        }
        const lateral = opening ? capped(camX,-lateralRoom,lateralRoom) : camX;
        const openingX=left<=right ? capped(lateral+laneDirection*.88*peel,left,right) : (left+right)*.5;
        for (const {silhouette,source} of openingSilhouette) silhouette.visible = (peel > .003 || centerTail) && source.visible;
        const fieldTangent = Math.tan(camera.fov * Math.PI / 360);
        const pitch = Math.atan2(heightAboveTrack, follow) - Math.atan((2 * floorAnchor - 1) * fieldTangent);
        camera.position.set(openingX + Math.sin(shake * 89) * shake, visualGround + heightAboveTrack, state.distance - follow);
        const lookAhead = lowCamera ? 13.5 : closeCamera ? 12 : 15;
        let lookSide = openingX*.78 - state.player.x*(lowCamera ? 1.54 : 1.34)*peel;
        if (lowCamera) {
          const span=follow+lookAhead;
          const intended=Math.atan2(lookSide-camera.position.x,span);
          const toPlayer=Math.atan2(-state.player.x-camera.position.x,follow);
          const room=Math.atan(.48*camera.aspect*fieldTangent);
          const framed=capped(intended,toPlayer-room,toPlayer+room);
          lookSide=camera.position.x+Math.tan(framed)*span;
        }
        lookout.set(lookSide, camera.position.y - Math.tan(pitch) * (follow + lookAhead), state.distance + lookAhead);
        Object.assign(cameraMetrics,{follow,pitch,ground,cameraGround,climb:cameraClimb,floorAnchor,
          y:camera.position.y,x:camera.position.x,fov:camera.fov});
      }
      camera.lookAt(lookout);
    }

    function render(state) {
      if (disposed) return;
      const version = state.presentationVersion ?? presentationVersion;
      if (state.presentationVersion == null) state = { ...state, presentationVersion: version };
      flightFruitContrast.value = paintedStation && state.flightRemaining > 0
        ? eased(state.flightElapsed / .36) * eased(state.flightRemaining / .44) : 0;
      stationFocus.value.set(useStationArt && version >= 11 ? 1 : 0, state.distance);
      resize();
      synchronize(state);
      const ground = pose(state);
      mountedPowerups?.draw(state);
      poseAttendant(state);
      let shake = 0;
      for (const effect of state.effects || []) {
        if (effect.type === 'crash') shake = Math.max(shake, .21 * Math.max(0, 1 - effect.age / .32));
        else if (effect.type === 'bump' || effect.type === 'shieldUsed') {
          const strength = mountedPowerups && effect.type === 'shieldUsed' ? .055 : .11;
          shake = Math.max(shake, strength * Math.max(0, 1 - effect.age / .21));
        }
      }
      if (useStationArt && version >= 11) updateV11Camera(state, ground, shake);
      else updateLegacyCamera(state, ground, shake);
      drawEffects(state);
      sky.position.copy(camera.position);
      if (hills) hills.position.z = state.distance * .9;
      if (marketArrival) {
        marketArrival.visible = Number.isFinite(state.goal) && state.distance > state.goal - 58;
        if (marketArrival.visible) marketArrival.position.z = state.goal;
      }
      if (useStationArt) {
        postCourse?.update(state);
        let nearTrees = 0;
        const detailDepth = state.distance < 36 ? 19 : NEAR_TREE_DEPTH;
        camera.updateMatrixWorld();
        orchardFrustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
        for (const entry of roadsideTrees) entry.depth = entry.tile.position.z + entry.z - state.distance;
        roadsideTrees.sort((a, b) => Math.abs(a.depth - 5) - Math.abs(b.depth - 5));
        let activeShadows = 0;
        if (crownMask && state.distance < 18) {
          const { x, z, height } = offscreenTree;
          shadowAnchors[activeShadows++].set(x, z, height, .62 * (1 - eased((state.distance - 12) / 7)));
        }
        if (crownMask && state.distance < 34) {
          shadowAnchors[activeShadows++].set(entryTree.x, entryTree.z, entryTree.height, 1 - eased((state.distance - 29) / 5));
        }
        for (const { tile, tree, low, detail, x, z, height, left, depth, stage } of roadsideTrees) {
          const worldZ = tile.position.z + z;
          const underHall = worldZ >= 34.0 && worldZ < 56.8;
          const initialTile = tile.position.z === 0;
          const activeTree = !underHall&&(stage==='all'||initialTile===(stage==='opening'))
            &&(postCourse?.allowsTree(x,worldZ)??true);
          if ((!left||postCourse&&state.distance>=101)&&activeTree&&crownMask&&depth>-16&&depth<30&&activeShadows<shadowAnchors.length) {
            const fade = eased((depth + 16) / 5) * (1 - eased((depth - 23) / 7));
            shadowAnchors[activeShadows++].set(x, tile.position.z + z, height, fade);
          }
          tree.visible = activeTree && depth > -10 && depth < (left && !postCourse ? 52 : 65) && (!left || tile.position.z >= 108);
          if (paintedStation && Math.abs(x) < 9.0) {
            tree.position.x = Math.sign(x) * 1.42 * cameraFlight * (1 - eased((depth - 19) / 17));
          }
          if (detail) {
            let inView = false;
            if (tree.visible && depth < detailDepth && nearTrees < NEAR_TREE_BUDGET) {
              detail.updateWorldMatrix(true, true);
              inView = detail.children.some(mesh => orchardFrustum.intersectsObject(mesh));
            }
            detail.visible = inView;
            if (detail.visible) nearTrees++;
            low.visible = !detail.visible;
          }
        }
        for (let index = activeShadows; index < shadowAnchors.length; index++) shadowAnchors[index].w = 0;
        for (const tile of routeTiles) {
          const start = tile.position.z - state.distance;
          tile.userData.groundShadows.visible = start < 48 && start + tileSpan > -10;
        }
        for (const section of stationSections) {
          const [from, to] = section.userData.range;
          section.visible = state.distance + 81 >= from && state.distance - 15 <= to;
          const siding=section.userData.sidingDraw;
          if(siding && section.visible) {
            // Near the last car, the other vehicles in the same draw would all be behind
            // the camera. Switch the identical static transforms as one pair of flags.
            const separate=camera.position.z >= siding.lastStart-3;
            siding.cars.visible=separate;
            siding.combined.visible=!separate;
          }
        }
        for (const shed of stationSheds) {
          const z = shed.position.z;
          shed.visible = z + 3.1 > camera.position.z && z - 3.1 < state.distance + 52;
        }
        if (distanceUniforms) {
          const horizontal = Math.hypot(lookout.x - camera.position.x, lookout.z - camera.position.z);
          distanceUniforms.horizon.value = .5 + (camera.position.y - lookout.y)
            / (horizontal * 2 * Math.tan(camera.fov * Math.PI / 360));
          distanceUniforms.width.value = capped(camera.aspect / .82, .46, .92);
          distanceUniforms.lateral.value = -camera.position.x * .009;
        }
      }
      renderer.render(scene, camera);
    }

    function dispose() {
      if (disposed) return;
      disposed = true;
      for (const batch of batches) batch.dispose();
      effects.dispose();
      claimSparks?.dispose();
      mountedPowerups?.dispose();
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      for (const texture of textures) texture.dispose();
      renderer.dispose();
      scene.clear();
      active.clear();
      obstaclePool.clear();
      courier.mixer?.stopAllAction();
      attendant?.mixer.stopAllAction();
    }

    function getMetrics() {
      const { calls, triangles } = renderer.info.render;
      return { calls, triangles, backend, webgl2: renderer.capabilities.isWebGL2, width: canvas.width, height: canvas.height,
        pixelRatio:density, antialias, antialiasSamples, sceneStyle:marketScene?'market':tramScene?'tram':'orchard',
        scenePalette:tramScene ? tramPaletteNames[tramPaletteIndex] : null,
        shedsInRange: stationSheds.filter(shed => shed.visible && shed.parent.visible).length,
        attendantVisible: Boolean(attendant?.root.visible),
        attendantGap: attendant?.root.visible ? attendant.gap : null,
        powerups:mountedPowerups?.getMetrics(),rider:courier.laneStep?.rider,
        gearCue:courier.laneStep?.gearCue,posture:courier.laneStep?.poseMetrics(),heroScale:courier.pivot.scale.toArray(),postCourse:postCourse?.getMetrics(),
        postCoursePool:postCourse?.getPoolMetrics(),camera:{...cameraMetrics} };
    }

    const projectedPickup = new T.Vector3();
    function projectPickup(event) {
      if (![event.x, event.y, event.z].every(Number.isFinite)) return null;
      projectedPickup.set(-event.x,event.y,event.z).project(camera);
      if (Math.max(Math.abs(projectedPickup.x), Math.abs(projectedPickup.y), Math.abs(projectedPickup.z)) > 1) return null;
      return { x: (projectedPickup.x + 1) * .5, y: (1 - projectedPickup.y) * .5 };
    }

    async function warmupPowerups() {
      const samples=mountedPowerups?.warmupObjects();
      if (!samples?.length) return;
      const preview=new T.Scene();
      preview.fog=scene.fog;
      preview.environment=scene.environment;
      preview.add(fill.clone(),sun.clone(),...samples);
      const view=new T.PerspectiveCamera(45,1,.1,8);
      view.position.set(0,.4,3);
      view.lookAt(0,.4,0);
      await renderer.compileAsync(preview,view);
      // Exercise the actual screen variants without drawing a visible preview frame.
      const viewport=renderer.getViewport(new T.Vector4());
      const scissor=renderer.getScissor(new T.Vector4());
      const scissorTest=renderer.getScissorTest();
      try {
        renderer.setViewport(0,0,1,1);
        renderer.setScissor(0,0,1,1);
        renderer.setScissorTest(true);
        renderer.render(preview,view);
      } finally {
        renderer.setViewport(viewport);
        renderer.setScissor(scissor);
        renderer.setScissorTest(scissorTest);
      }
    }

    return { render, dispose, getMetrics, projectPickup, warmupPowerups: mountedPowerups?.handGear ? warmupPowerups : undefined,
      footfallSpacing: useStationArt ? STATION_STEP_METRES : 0 };
  }

  window.LycheeTrialRenderers = window.LycheeTrialRenderers || {};
  window.LycheeTrialRenderers['3d'] = { create };
  window.LycheeTrialRenderers['3d-endless'] = { create: (canvas, options) => create(canvas, true, options) };
}());
