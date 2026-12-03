(() => {
  'use strict';

  const arcTime = .32, burstTime = .49;
  const limit = (n, range = 1) => Math.max(0, Math.min(range, n));
  const ease = n => { const t = limit(n); return t * t * (3 - 2 * t); };
  const localSite = ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
  const prototype = localSite && new URLSearchParams(location.search).get('gear') === 'prototype';
  const tripo = !prototype && document.body.dataset.gearKit === 'tripo';
  const advanced = prototype || tripo;
  const required = tripo ? {
    board:'fruitwood-board.glb',spring:'fruit-pit-spring.glb',flight:'twin-rotor-basket.glb',
  } : {};
  const ready = prototype ? import(new URL('new-powerup-art.js',document.currentScript.src).href) : Promise.resolve();
  // Derived Tripo files retain their native shape, pivots and materials. Only this fit is in game units.
  const fitSpec = {board:{yaw:-Math.PI/2, axis:'z', size:1.34},spring:{yaw:Math.PI/2, axis:'y', size:1.19},
    flight:{yaw:-Math.PI/2, axis:'x', size:1.39}};

  function create(T, models, scene, trackImported, fruitScale=1, { edition=8, presentationVersion=edition } = {}) {
    const stationSample = ['station-sample', 'market-five', 'market-thirty'].includes(document.body.dataset.courseMode);
    const joinedMotion = edition >= 9;
    const gearBalance = edition >= 10;
    const handGear = edition >= 14 && presentationVersion >= 17;
    const templates = new Map();
    const couldLoadWind = handGear || Boolean(models?.wind?.scene);
    const couldLoadShell = Boolean(models?.pauldron?.scene);
    const forward = new T.Vector3(0, 0, 1);
    function finish(color, roughness=.55) {
      return new T.MeshStandardMaterial({color,roughness});
    }
    function hose(points,radius,material) {
      const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
      return new T.Mesh(new T.TubeGeometry(path,12,radius,7,false),material);
    }
    function magnetFork() {
      const part = new T.Group();
      const shape = new T.Shape();
      shape.moveTo(-.41,.31); shape.lineTo(-.41,-.04);
      shape.absarc(0,-.04,.41,Math.PI,2*Math.PI,false); shape.lineTo(.41,.31);
      shape.lineTo(.205,.31); shape.lineTo(.205,-.04);
      shape.absarc(0,-.04,.205,0,-Math.PI,true); shape.lineTo(-.205,.31); shape.closePath();
      const lacquer=finish(0xe85038,.45), ivory=finish(0xffedc4), mint=finish(0x42bcb0);
      const fork=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:.14,bevelEnabled:true,bevelThickness:.021,
        bevelSize:.017,bevelSegments:2,curveSegments:16}),lacquer);
      fork.position.z=-.065;
      part.add(fork);
      for(const side of [-1,1]) {
        const pole=new T.Mesh(new T.BoxGeometry(.216,.128,.184),side<0?ivory:mint);
        pole.position.set(side*.307,.299,.004); part.add(pole);
        if (handGear) {
          const marker = new T.Object3D();
          marker.name = side < 0 ? 'magnetLeftPole' : 'magnetRightPole';
          marker.position.set(side*.307,.354,.013);
          part.add(marker);
        }
      }
      if (handGear) {
        const handle = new T.Mesh(new T.CapsuleGeometry(.047,.19,4,12),finish(0x683c31,.82));
        handle.position.y = -.50;
        part.add(handle);
        const grip = new T.Object3D(); grip.name = 'magnetGrip'; grip.position.y = -.49;
        part.add(grip);
      }
      return part;
    }
    function fitSkateDeck(original) {
      const wood=finish(0xe7a15b,.65), tread=finish(0xc8493b,.60), stripe=finish(0xf3be60,.52);
      for (const [end,sign] of [['frontDeck',1],['rearDeck',-1]]) {
        const half=original.getObjectByName(end);
        const shell=original.getObjectByName(end+'_surface');
        if (!half || !shell) continue;
        // Strip the prototyping cargo rack above the original Tripo rolling chassis.
        const old=shell.geometry, index=old.index, p=old.attributes.position, keep=[];
        for(let i=0;i<index.count;i+=3) {
          const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);
          // Keep the Tripo chassis entirely below the new deck's wooden underside.
          if(Math.max(p.getY(a),p.getY(b),p.getY(c))<.009) keep.push(a,b,c);
        }
        shell.geometry=old.clone(); shell.geometry.setIndex(keep);
        const deck=new T.Group();
        deck.position.copy(half.position).multiplyScalar(-1);
        half.add(deck);
        const makeHalf=(length,width,depth,height,mat)=>{
          const outline=new T.Shape();
          const seam=sign*.0015;
          outline.moveTo(seam,-width); outline.lineTo(sign*length*.74,-width);
          outline.quadraticCurveTo(sign*length,-width,sign*length,0);
          outline.quadraticCurveTo(sign*length,width,sign*length*.74,width);
          outline.lineTo(seam,width); outline.closePath();
          const plank=new T.Mesh(new T.ExtrudeGeometry(outline,{depth,bevelEnabled:false,curveSegments:6}),mat);
          plank.name=mat===tread?'grip-'+end:'wood-'+end;
          plank.rotation.x=-Math.PI/2; plank.position.y=height; deck.add(plank);
        };
        makeHalf(.486,.155,.019,.011,wood);
        makeHalf(.458,.134,.004,.031,tread);
        for (const x of [.055,.107]) {
          const trim=new T.Mesh(new T.BoxGeometry(.018,.005,.244),stripe);
          trim.name='grip-mark-'+end;
          trim.position.set(sign*x,.036,0); trim.rotation.y=.27; deck.add(trim);
        }
      }
      const mark=original.getObjectByName('riderDeck');
      if (mark) mark.position.y=.035;
    }
    function flightPack() {
      const pack = new T.Group();
      const clothIndices=models.hero.parser.json.meshes[0].extras.flightPackFabric;
      let courierBody;
      models.hero.scene.traverse(part=>{
        if(part.isSkinnedMesh && !part.material.name.startsWith('Courier')) courierBody=part;
      });
      const cut=courierBody.geometry.clone();
      cut.setIndex(clothIndices);
      const fabric=cut.toNonIndexed(); cut.dispose();
      fabric.deleteAttribute('skinIndex'); fabric.deleteAttribute('skinWeight');
      fabric.center(); fabric.computeBoundingBox();
      const dims=fabric.boundingBox.getSize(new T.Vector3());
      const cloth=new T.Mesh(fabric,courierBody.material);
      cloth.scale.set(.50/dims.x,.48/dims.y,.19/dims.z);
      cloth.rotation.y=Math.PI; cloth.position.set(0,.37,0); pack.add(cloth);
      const leafMetal=finish(0x709b35), coral=finish(0xff733c,.43), ivory=finish(0xffdf91), dark=finish(0x295b58);
      if (handGear) {
        const shell = new T.Mesh(new T.SphereGeometry(1,20,15),finish(0xa93232,.44));
        shell.scale.set(.228,.343,.181);
        shell.position.set(0,.45,-.05);
        shell.rotation.x = -.13;
        pack.add(shell);
      }
      for (const [side,name] of [[-1,'leftRotor'],[1,'rightRotor']]) {
        const rotor = models.flight.scene.getObjectByName(name+'_surface');
        if (!rotor) throw Error('飞行背包缺少双桨原件');
        if (handGear) {
          const chamber = new T.Group();
          chamber.position.set(side*.196,.377,-.072);
          chamber.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(side*.085,-.91,-.38).normalize());
          const sleeve = new T.Mesh(new T.CylinderGeometry(.114,.096,.33,18),finish(0x754d34));
          const collar = new T.Mesh(new T.CylinderGeometry(.140,.118,.097,20,1,true),ivory);
          const rim = new T.Mesh(new T.TorusGeometry(.122,.021,7,22),coral);
          collar.position.y=.169; rim.position.y=.222; rim.rotation.x=Math.PI/2;
          const throat = new T.Mesh(rotor.geometry.clone(),rotor.material);
          throat.geometry.center(); throat.geometry.computeBoundingBox();
          const source = throat.geometry.boundingBox.getSize(new T.Vector3());
          throat.scale.set(.145/source.x,.033/source.y,.145/source.z);
          throat.position.y=.184;
          const opening = new T.Object3D();
          opening.name = side < 0 ? 'leftNozzle' : 'rightNozzle';
          opening.position.y = .226;
          chamber.add(sleeve,collar,rim,throat,opening); pack.add(chamber);
          pack.add(hose([[side*.114,.617,.101],[side*.157,.695,.107],[side*.207,.576,.028],
            [side*.222,.391,.018]],.032,dark));
          continue;
        }
        const arm=new T.Group(); arm.name=side<0?'leftArm':'rightArm'; arm.position.set(side*.248,.415,-.093);
        const ring=new T.Mesh(new T.TorusGeometry(.192,.038,8,24),coral);
        const drum=new T.Mesh(new T.CylinderGeometry(.19,.16,.104,22),dark);
        drum.rotation.x=Math.PI/2; drum.position.z=.065;
        const hub=new T.Mesh(new T.SphereGeometry(.043,10,8),ivory); hub.position.z=-.032;
        const axle=new T.Group(); axle.name=name;
        const bladeGeometry=rotor.geometry.clone();
        bladeGeometry.center(); bladeGeometry.computeBoundingBox();
        const bladeSize=bladeGeometry.boundingBox.getSize(new T.Vector3());
        bladeGeometry.scale(.344/bladeSize.x,.041/bladeSize.y,.344/bladeSize.z);
        bladeGeometry.rotateX(Math.PI/2);
        const blades=new T.Mesh(bladeGeometry,rotor.material);
        axle.add(blades); axle.position.z=-.017;
        arm.add(ring,drum,axle,hub); pack.add(arm);
        pack.add(hose([[side*.145,.60,.001],[side*.167,.69,.128],[side*.197,.63,.217],
                       [side*.215,.405,.231],[side*.163,.181,.154],[side*.136,.167,.049]],.039,leafMetal));
        const clasp=new T.Mesh(new T.BoxGeometry(.094,.065,.054),ivory);
        clasp.position.set(side*.207,.414,.23);pack.add(clasp);
      }
      const anchor = new T.Object3D(); anchor.name='riderBack'; anchor.position.set(0,.48,handGear ? .105 : .092);pack.add(anchor);
      return pack;
    }
    function trackShoes() {
      const hero = models.hero.scene;
      hero.updateMatrixWorld(true);
      let worn;
      hero.traverse(node => {
        if (node.isSkinnedMesh && node.material.name === 'CourierJumpShoes') worn = node;
      });
      if (!worn) throw Error('找不到信使的弹跳鞋');
      const geometry = worn.geometry.toNonIndexed();
      geometry.deleteAttribute('skinIndex');
      geometry.deleteAttribute('skinWeight');
      geometry.applyMatrix4(worn.matrixWorld);
      geometry.center();
      geometry.rotateY(Math.PI);
      geometry.scale(2.12, 2.12, 2.12);
      geometry.computeBoundingBox();
      geometry.translate(0,-geometry.boundingBox.min.y,0);
      return new T.Mesh(geometry,worn.material);
    }
    function scoreToken() {
      const medal = new T.Group();
      const casting = models['kit:coin']?.scene.clone(true);
      if (casting) {
        casting.scale.set(.85,.85,.20);
        casting.position.set(0,-.425,-.10);
        medal.add(casting);
      }
      const paint = new T.MeshStandardMaterial({color:0xfff3bb,roughness:.46});
      const enamel = new T.MeshStandardMaterial({color:0x066961,roughness:.47});
      const face = new T.Mesh(new T.CylinderGeometry(.31,.31,.045,24),enamel);
      face.rotation.x = Math.PI/2;
      face.position.z = -.111;
      medal.add(face);
      // A raised operator remains readable when the physical token turns away from the camera.
      const two = new T.Shape();
      two.moveTo(-.03,.092); two.quadraticCurveTo(.046,.219,.168,.134);
      two.quadraticCurveTo(.247,.055,.088,-.071); two.lineTo(.199,-.071);
      two.lineTo(.199,-.139); two.lineTo(-.001,-.139); two.lineTo(-.001,-.077);
      two.quadraticCurveTo(.174,.050,.123,.089); two.quadraticCurveTo(.081,.123,.033,.066); two.closePath();
      const lettering = new T.Group();
      lettering.add(new T.Mesh(new T.ExtrudeGeometry(two,{depth:.015,bevelEnabled:false,curveSegments:8}),paint));
      for (const angle of [-Math.PI/4,Math.PI/4]) {
        const stroke = new T.Mesh(new T.BoxGeometry(.040,.142,.023),paint);
        stroke.position.x = -.129; stroke.rotation.z = angle; lettering.add(stroke);
      }
      lettering.rotation.y = Math.PI;
      lettering.position.z = -.141;
      medal.add(lettering);
      return medal;
    }
    function model(type) {
      if (!templates.has(type)) {
        const object = new T.Group();
        const asset = type === 'magnet' ? models?.wind : models?.pauldron;
        if (edition >= 13 && type === 'coin') {
          const fruit=models.fruit.scene.clone(true);
          fruit.scale.set(1.20,1.04,1.20);
          if (presentationVersion >= 17) {
            const materials=new Set();
            fruit.traverse(part=>{
              if (part.isMesh && part.material.isMeshStandardMaterial) materials.add(part.material);
            });
            for (const material of materials) {
              const baseCompile=material.onBeforeCompile;
              material.onBeforeCompile=function(shader,renderer) {
                baseCompile.call(this,shader,renderer);
                shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
                  `#include <emissivemap_fragment>
                  float collectibleEdge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.35);
                  totalEmissiveRadiance+=vec3(.38,.15,.055)*collectibleEdge;`);
              };
              material.customProgramCacheKey=()=> 'orchard-playable-fruit-rim';
            }
          }
          object.add(fruit);
        } else if (edition >= 13 && type === 'shoes') {
          object.add(trackShoes());
        } else if (edition >= 13 && type === 'multiplier') {
          object.add(scoreToken());
        } else if (edition >= 13 && type === 'flight') {
          object.add(flightPack());
        } else if (handGear && type === 'magnet') {
          object.add(magnetFork());
        } else if (type === 'magnet' || type === 'shield') {
          if (!asset) return null;
          const body = asset.scene.clone(true);
          if (type === 'shield') {
            body.rotation.set(-.12, -.55, .05);
            object.add(body);
            const curve = new T.CatmullRomCurve3([[-.34,-.05,-.26],[-.18,-.20,-.40],
              [.04,-.25,-.44],[.23,-.20,-.38],[.36,-.08,-.26]].map(coords => new T.Vector3(...coords)));
            object.add(new T.Mesh(new T.TubeGeometry(curve,14,.038,5,false),
              new T.MeshStandardMaterial({color:0xffbb64,roughness:.65})));
          } else {
            const axis = new T.Vector3(.301,.822,-.483).normalize();
            const center = new T.Vector3(.001,.277,-.057);
            const housing = new T.Group();
            const rotor = new T.Group();
            rotor.name = 'leafRotor';
            rotor.position.copy(center).addScaledVector(axis,-.035);
            rotor.quaternion.setFromUnitVectors(forward,axis);
            const interior = new T.Mesh(new T.CylinderGeometry(.355,.17,.34,24,1,true),
              new T.MeshStandardMaterial({color:0x9c6233,side:T.DoubleSide}));
            interior.position.copy(center).addScaledVector(axis,-.19);
            interior.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis);
            const mouth = new T.Object3D();
            mouth.name = 'intakeMouth';
            mouth.position.copy(center).addScaledVector(axis,.025);
            const outline = new T.Shape();
            outline.moveTo(.015,0);
            outline.quadraticCurveTo(.16,-.11,.30,.04);
            outline.quadraticCurveTo(.21,.15,.015,0);
            const leafGeometry = new T.ShapeGeometry(outline);
            const leafMaterial = new T.MeshStandardMaterial({color:0x79c53e,side:T.DoubleSide,roughness:.7});
            for (let i=0;i<3;i++) {
              const leaf = new T.Mesh(leafGeometry,leafMaterial);
              leaf.rotation.z = i*Math.PI*2/3;
              rotor.add(leaf);
            }
            rotor.add(new T.Mesh(new T.SphereGeometry(.063,12,8),new T.MeshStandardMaterial({color:0xe4a335})));
            housing.add(body,interior,rotor,mouth);
            housing.quaternion.setFromUnitVectors(axis,new T.Vector3(.15,.28,-.95).normalize());
            if (edition>=13) {
              housing.scale.setScalar(.38);
              housing.position.set(0,-.24,-.042);
              object.add(magnetFork(),mouth);
              mouth.position.set(0,.26,-.09);
            }
            object.add(housing);
          }
        } else {
          const source = tripo ? models?.[type]?.scene : null;
          const original = source ? source.clone(true) : prototype ? window.LycheeRunnerPowerupArt?.make(T,type) : null;
          if (!original) return null;
          if (source) {
            if (edition>=13 && type==='board') fitSkateDeck(original);
            if (stationSample && type === 'coin') {
              const fruitMaterials = new Map();
              const brighten = (material) => {
                if (!fruitMaterials.has(material)) {
                  const skin = material.clone();
                  skin.color.multiplyScalar(1.13);
                  if (skin.emissive !== undefined) {
                    skin.emissive.set('#d93f35');
                    skin.emissiveIntensity = .17;
                  }
                  fruitMaterials.set(material, skin);
                }
                return fruitMaterials.get(material);
              };
              original.traverse(piece => {
                if (!piece.isMesh) return;
                piece.material = Array.isArray(piece.material) ? piece.material.map(brighten) : brighten(piece.material);
              });
            }
            const fit = new T.Group();
            fit.add(original);
            fit.rotation.y = fitSpec[type].yaw;
            const bounds = new T.Box3().setFromObject(fit,true);
            const size = bounds.getSize(new T.Vector3())[fitSpec[type].axis];
            if (!Number.isFinite(size) || size < .001) throw Error('果运道具尺寸无效 '+type);
            const scale = fitSpec[type].size / size;
            const center = bounds.getCenter(new T.Vector3());
            fit.scale.setScalar(scale);
            fit.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
            object.add(fit);
          } else object.add(original);
        }
        trackImported(object);
        templates.set(type, object);
      }
      return templates.get(type).clone(true);
    }

    function pickup(type) {
      if (type === 'coin' && edition < 13) return null;
      const unit = model(type);
      if (!unit) return null;
      if (type === 'shield') {
        const pair = new T.Group();
        for (const side of [-1,1]) {
          const half = unit.clone(true);
          half.position.x = side*.24;
          half.scale.set(.58*side,.73,.64);
          half.rotation.z = -side*.25;
          pair.add(half);
        }
        return pair;
      }
      if (type === 'magnet') unit.scale.setScalar(.94);
      return unit;
    }

    function add(type) {
      const object = model(type);
      if (object) { object.visible = false; scene.add(object); }
      return object;
    }

    function soleContactVertices(skin) {
      // Indexed primitives in this GLB share their position buffer with the rest of the courier.
      const geometry = skin.geometry;
      const { position, skinIndex, skinWeight } = geometry.attributes;
      const used = Array.from(new Set(geometry.index?.array ?? Array.from({length:position.count}, (_,i)=>i)));
      return ['L','R'].map(side => {
        const weights = ['_Foot','_ToeBase'].map(name =>
          skin.skeleton.bones.findIndex(bone => bone.name === side+name));
        const bottom = [];
        let low = Infinity;
        for (const index of used) {
          let amount = 0;
          for (let slot=0;slot<4;slot++)
            if (weights.includes(skinIndex.getComponent(index,slot))) amount += skinWeight.getComponent(index,slot);
          if (amount < .5) continue;
          bottom.push(index);
          low = Math.min(low,position.getY(index));
        }
        const patch = bottom.filter(index => position.getY(index) < low+.010);
        if (!patch.length) return null;
        const center = new T.Vector3(), point = new T.Vector3();
        for (const index of patch) center.add(point.fromBufferAttribute(position,index));
        center.divideScalar(patch.length);
        let closest = patch[0], best = Infinity;
        for (const index of patch) {
          const d = point.fromBufferAttribute(position,index).distanceToSquared(center);
          if (d < best) { best = d; closest = index; }
        }
        return closest;
      });
    }

    function attach(courier) {
      const intake = add('magnet'), board = add('board'), basket = add('flight'), spring = add('spring');
      const propParts = new Map();
      for (const item of [intake, board, basket, spring].filter(Boolean)) {
        const nodes = {};
        item.traverse(node => { if (node.name) nodes[node.name] = node; });
        propParts.set(item,nodes);
      }
      if (board && propParts.get(board).cargo) propParts.get(board).cargo.visible = false;
      const boardRest = new T.Vector3(0,.31,0), backRest = new T.Vector3();
      const deckMarker = board && propParts.get(board).riderDeck;
      if (deckMarker) board.worldToLocal(deckMarker.getWorldPosition(boardRest));
      const deckCenter = boardRest.z * .36;
      const feet = [new T.Vector3(boardRest.x-.053,boardRest.y,deckCenter+.273),
        new T.Vector3(boardRest.x+.052,boardRest.y,deckCenter-.252)];
      const deckProbeHits = [];
      if (board) {
        board.updateWorldMatrix(true,true);
        const probe = new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,.20);
        for (const foot of feet) {
          probe.ray.origin.copy(foot);
          probe.ray.origin.y += .105;
          const hit = probe.intersectObject(board,true).find(candidate => {
            for (let node=candidate.object; node!==board; node=node.parent) if (!node.visible) return false;
            return Math.abs(candidate.point.y-boardRest.y)<.085;
          });
          if (hit) foot.y = hit.point.y;
          deckProbeHits.push(hit?.object.name||null);
        }
      }
      const deck = { contacts:feet.map(()=>new T.Vector3()), normal:new T.Vector3(), rotation:new T.Quaternion(),
        heights:feet.map(foot=>foot.y) };
      const backMarker = basket && propParts.get(basket).riderBack;
      if (backMarker) basket.worldToLocal(backMarker.getWorldPosition(backRest));
      const springParts = spring && propParts.get(spring);
      const baseCoil = springParts?.coil?.scale.y || 1;
      const baseSpringTop = springParts?.springTop?.position.y ?? .65;
      const springGap = Math.max(.18,baseSpringTop-(springParts?.coil?.position.y ?? .23));
      const hip = courier.root.getObjectByName('Hip');
      const chest = courier.root.getObjectByName('Spine02');
      const hand = handGear && courier.root.getObjectByName('R_Hand');
      const palmGrip = handGear && courier.root.getObjectByName('R_PalmGrip');
      const forearm = handGear && courier.root.getObjectByName('R_Forearm');
      const upperArm = handGear && courier.root.getObjectByName('R_Upperarm');
      const chestBind = new T.Quaternion();
      chest?.getWorldQuaternion(chestBind).invert();
      const shoulders = ['L_Upperarm','R_Upperarm'].map((name,index) => {
        const joint = courier.root.getObjectByName(name);
        const bind = new T.Quaternion();
        joint?.getWorldQuaternion(bind).invert();
        return { object:add('shield'), joint, bind, side:index ? -1 : 1, spot:new T.Vector3() };
      });
      const shards = Array.from({length:8}, (_,i) => {
        const shape = new T.Mesh(new T.IcosahedronGeometry(1,0), new T.MeshStandardMaterial({
          color:i%3 ? 0xb72e31 : 0xffcc9b,flatShading:true,
        }));
        shape.visible = false;
        trackImported(shape);
        scene.add(shape);
        return shape;
      });
      const fruitTemplate = edition >= 13 ? model('coin') : window.LycheePickupArt?.make(T,'coin');
      if (fruitTemplate) trackImported(fruitTemplate);
      const fruits = [];
      const spareFruits = handGear && fruitTemplate ? Array.from({length:6},()=>fruitTemplate.clone(true)) : [];
      const boostSkin = presentationVersion >= 16 && courier.shoeParts?.jump;
      const contactVertices = boostSkin ? soleContactVertices(boostSkin) : [];
      const shoeContact = new T.Vector3();
      const boardPieces = board ? ['frontDeck','rearDeck'].map(name => {
        const assembly = propParts.get(board)[name];
        if (!assembly) return null;
        assembly.updateWorldMatrix(true,true);
        const switchable = assembly.clone(true);
        assembly.matrixWorld.decompose(switchable.position,switchable.quaternion,switchable.scale);
        const half = new T.Group();
        half.add(switchable);
        half.visible = false;
        scene.add(half);
        return half;
      }) : [];
      const anchor = new T.Vector3(), offset = new T.Vector3(), mouth = new T.Vector3(), grip = new T.Vector3();
      const body = new T.Quaternion(), rotation = new T.Quaternion();
      const transfer = new T.Vector3(), pickupRotation = new T.Quaternion(), up = new T.Vector3(0,1,0);
      const palm = new T.Vector3(), elbow = new T.Vector3(), magnetAim = new T.Vector3();
      const heldTilt = new T.Quaternion().setFromEuler(new T.Euler(.17,-.39,.47));
      const polePositions = [new T.Vector3(),new T.Vector3()];
      const harnessPoint = new T.Vector3(), harnessOffset = new T.Vector3(0,-.115,-.12);
      const visual = { hold:0, gripGap:null, wrist:[0,0,0], palm:[0,0,0], pull:null, backGap:null, lean:0, pitch:0 };
      const jets = basket && handGear ? makeJetTrails() : [];
      const airFruitGuides = basket && handGear && !stationSample ? makeAirFruitGuides() : [];
      const shellBurst = shoulders.map(()=>new T.Vector3());
      let shellBurstTick = null;
      let lastTime = 0, windAngle = 0, flightAngle = 0;
      let windWasOn = false, magnetPickup = null;

      function ageOf(state,event) { return Math.max(0,(state.tick-event.tick)/120); }

      function mountFromTrack(object,item,amount,arc,state,facing,grounded = false) {
        if (!item || amount>=1) return;
        const t = state.elapsed-ageOf(state,item);
        const yaw = document.body.dataset.courseMode==='market-thirty' ? 0 : facing+Math.sin((t+item.z*.18)*1.65)*.25;
        const baseY = grounded ? (item.trackFloor || 0)+.013 : item.y + Math.sin(item.z*.2+t*4.2)*.063;
        object.position.lerp(transfer.set(-item.x,baseY,item.z),1-amount);
        object.position.y += Math.sin(amount*Math.PI)*arc;
        object.quaternion.slerp(pickupRotation.setFromAxisAngle(up,yaw),1-amount);
      }

      function makeJetTrails() {
        const geometry = new T.CylinderGeometry(.006,.092,1,12,1,true).translate(0,.5,0);
        const material = new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,
          blending:T.AdditiveBlending,uniforms:{energy:{value:0}},
          vertexShader:`varying vec2 flow; void main(){flow=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
          fragmentShader:`uniform float energy; varying vec2 flow;
            void main(){float tail=1.0-smoothstep(.08,1.,flow.y);
              vec3 hue=mix(vec3(.37,.92,.55),vec3(1.,.79,.25),flow.y);
              gl_FragColor=vec4(hue,tail*energy*.54);}`});
        return ['leftNozzle','rightNozzle'].map(name=>{
          const jet = new T.Mesh(geometry,material);
          const nozzle = propParts.get(basket)[name];
          jet.visible=false;
          scene.add(jet); trackImported(jet);
          return { jet,nozzle };
        });
      }

      function makeAirFruitGuides() {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 64;
        const ctx = canvas.getContext('2d');
        ctx.lineCap = 'round';
        const painted = presentationVersion >= 17;
        ctx.beginPath();
        if (painted) {
          for (const sign of [-1,1]) {
            const start = sign < 0 ? Math.PI*.66 : -Math.PI*.30;
            ctx.moveTo(32+Math.cos(start)*24,32+Math.sin(start)*24);
            ctx.arc(32,32,24,start,start+Math.PI*.64);
          }
        } else ctx.arc(32,25,23,Math.PI*.16,Math.PI*.84);
        ctx.lineWidth=painted?8.5:8; ctx.strokeStyle='rgba(62,48,32,.80)'; ctx.stroke();
        ctx.lineWidth=painted?4.6:4; ctx.strokeStyle='#fff1ba'; ctx.stroke();
        const map = new T.CanvasTexture(canvas);
        map.colorSpace = T.SRGBColorSpace;
        const material = new T.SpriteMaterial({map,transparent:true,depthWrite:false,depthTest:painted,fog:false});
        return Array.from({length:4},()=>{
          const marker = new T.Sprite(material);
          const size=painted?.69:.51;
          marker.scale.set(size,size,1);
          marker.visible=false; marker.renderOrder=10;
          scene.add(marker);
          return marker;
        });
      }

      function updateAirFruitGuides(state) {
        let count=0;
        const painted=presentationVersion>=17;
        if (state.flightRemaining > 0) for (const fruit of state.objects) {
          if (count === airFruitGuides.length) break;
          if (fruit.type !== 'coin' || fruit.flightBand === undefined || fruit.collected || fruit.start <= state.distance+.75
            || fruit.start >= state.distance+(painted?20:15)) continue;
          const marker=airFruitGuides[count++];
          const y=fruit.y+Math.sin(fruit.start*.2+state.elapsed*4.2)*.063;
          marker.position.set(-fruit.x,y,fruit.start-(painted?.21:.035));
          marker.visible=true;
        }
        for (let i=count;i<airFruitGuides.length;i++) airFruitGuides[i].visible=false;
      }

      function liftFromPickup(object, item, amount, arc, elapsed, lateral = 0, grounded = false) {
        if (!joinedMotion || !item || amount >= 1) return;
        const sourceY = grounded ? .013 : item.y+Math.sin(item.z*.2+(elapsed-item.age)*4.2)*.063;
        transfer.set(-item.x + lateral,sourceY,item.z);
        object.position.lerp(transfer,1-amount);
        object.position.y += Math.sin(amount*Math.PI)*arc;
      }

      function prepareBoard(state, lean) {
        if (!board) return null;
        const {player,distance,effects=[]} = state;
        const mount = effects.findLast(e=>e.type==='protectorOn'&&e.protectionType==='board')
          || (gearBalance ? effects.findLast(e=>e.type==='flightLand'||e.type==='springLand') : null);
        const exit = effects.findLast(e=>e.type==='protectorOff'&&e.protectionType==='board');
        const active = state.shield && state.protectionType === 'board'
          && (!gearBalance || player.action!=='flight'&&!state.springActive);
        const enter = active && mount ? 1-ease((state.tick-mount.tick)/120/.19) : 0;
        const slide = !active && exit ? ease(((state.tick-exit.tick)/120-.19)/.25) : 0;
        const moving = active ? lean : 0;
        board.visible = active || Boolean(exit&&slide<1);
        board.position.set(-player.x-.94*boardRest.x-.47*enter-.74*slide,
          player.y+.023+.032*Math.abs(moving),distance-.94*deckCenter+.22*enter-1.12*slide);
        const balance = active ? presentationVersion >= 17 ? Math.sin(state.elapsed*2.9)*.030
          : Math.sin(distance * 3.7) * (gearBalance ? .024 : .011) : 0;
        board.rotation.set(-.025*Math.abs(moving)+(joinedMotion ? .11*enter : 0),
          -moving*.23+(joinedMotion ? .30*enter : 0),moving*.29+balance-.13*enter-.26*slide);
        board.scale.setScalar(.94*(1-.52*slide-(joinedMotion ? .35*enter : 0)));
        board.updateWorldMatrix(true,false);
        board.getWorldQuaternion(deck.rotation);
        deck.normal.set(0,1,0).applyQuaternion(deck.rotation);
        for (const [index,foot] of feet.entries()) deck.contacts[index].copy(foot).applyMatrix4(board.matrixWorld);
        return deck;
      }

      const magneticCatchTime = .21;
      const magneticReleaseTime = .36;

      function prepareWind(state) {
        if (!intake) return null;
        const {player,distance,effects=[]}=state;
        const mounted=effects.findLast(item=>item.type==='magnet');
        const off=effects.findLast(item=>item.type==='windOff');
        const settle=mounted?ease(mounted.age/(joinedMotion ? .23 : .20)):1;
        const live=state.magnetRemaining>0;
        if (handGear) {
          if (state.elapsed === 0 || state.elapsed < lastTime) { windWasOn=false; magnetPickup=null; }
          if (live && !windWasOn) magnetPickup=mounted || null;
          windWasOn=live;
          const pickupAge=magnetPickup ? ageOf(state,magnetPickup) : 1;
          const catchAmount=ease(pickupAge/magneticCatchTime);
          visual.hold = live ? catchAmount : off ? 1-ease(ageOf(state,off)/magneticReleaseTime) : 0;
          if (!hand || !upperArm || (!live && !off)) return null;
          upperArm.getWorldPosition(magnetAim);
          courier.root.getWorldQuaternion(body);
          const reaching=live ? ease(pickupAge/.16)*(1-ease((pickupAge-.15)/.16)) : 0;
          const load=live ? Math.sin(Math.PI*ease((pickupAge-.17)/.24)) : 0;
          const release=live ? 0 : 1-visual.hold;
          const gait=Math.sin(distance*2.15)*Number(player.action==='run');
          const steer=player.lean||0;
          offset.set(-.238-.048*reaching-.020*load-.028*release,
            -.272-.071*reaching-.068*load-.112*release+gait*.019*catchAmount,
            .143+.112*reaching-.041*load-.053*release+.031*gait+.022*steer).applyQuaternion(body);
          return magnetAim.add(offset);
        }
        const fade=!live&&off?1-ease(off.age/.34):Number(live);
        courier.pivot.getWorldQuaternion(body);
        if (hip) hip.getWorldPosition(anchor);
        else anchor.set(-player.x,player.y+.78,distance);
        offset.set(-.27-(1-settle)*.13,.015-(1-settle)*.12-(joinedMotion?(1-fade)*.21:0),
          -.18-(joinedMotion?(1-fade)*.12:0)).applyQuaternion(body);
        intake.position.copy(anchor).add(offset);
        intake.quaternion.copy(body);
        if (joinedMotion && mounted && settle<1) {
          intake.quaternion.slerp(pickupRotation.setFromAxisAngle(up,.18),1-settle);
          liftFromPickup(intake,mounted,settle,.16,state.elapsed);
          intake.position.x -= Math.sin(settle*Math.PI)*.29;
        }
        if (joinedMotion) intake.rotateY((1-fade)*.62);
        intake.scale.setScalar((joinedMotion ? .48+.46*(1-settle) : .48*(1+.16*(1-settle)))*fade);
        intake.visible=fade>.003;
        if (!intake.visible) return null;
        propParts.get(intake).intakeMouth.getWorldPosition(mouth);
        return intake.localToWorld(grip.set(-.03,.17,.14));
      }

      function drawHeldMagnet(state, off) {
        const active = state.magnetRemaining > 0;
        const hold = magnetPickup ? ease(ageOf(state,magnetPickup)/magneticCatchTime) : 1;
        const fade = active ? 1 : off ? 1-ease(ageOf(state,off)/magneticReleaseTime) : 0;
        intake.visible = !!hand && !!forearm && fade>.003;
        visual.gripGap = null;
        if (!hand || !forearm) return;
        hand.getWorldPosition(palm); forearm.getWorldPosition(elbow);
        palm.toArray(visual.wrist);
        if (palmGrip) palmGrip.getWorldPosition(palm);
        else palm.addScaledVector(offset.subVectors(palm,elbow).normalize(),.052);
        palm.toArray(visual.palm);
        if (!intake.visible) return;
        const parts = propParts.get(intake);
        if (chest) chest.getWorldQuaternion(rotation).multiply(chestBind);
        else courier.root.getWorldQuaternion(rotation);
        intake.quaternion.copy(rotation).multiply(heldTilt);
        intake.scale.setScalar((.43+.51*(1-hold))*fade);
        offset.copy(parts.magnetGrip.position).multiply(intake.scale).applyQuaternion(intake.quaternion);
        intake.position.copy(palm).sub(offset);
        mountFromTrack(intake,magnetPickup,hold,.068,state,.18);
        const handoverAge=magnetPickup ? ageOf(state,magnetPickup) : 1;
        const outside=ease(handoverAge/.066)*(1-ease((handoverAge-.087)/.123));
        intake.position.x-=.72*outside;
        intake.position.z+=.45*outside;
        intake.scale.multiplyScalar(1-.19*outside);
        parts.magnetGrip.getWorldPosition(grip);
        visual.gripGap = grip.distanceTo(palm);
        parts.magnetLeftPole.getWorldPosition(polePositions[0]);
        parts.magnetRightPole.getWorldPosition(polePositions[1]);
      }

      function draw(state) {
        const {player,elapsed,distance,effects=[]} = state;
        const event = (type, protection) => effects.findLast(item =>
          item.type === type && (!protection || item.protectionType === protection));
        const dt = limit(elapsed-lastTime,.12);
        if (airFruitGuides.length) updateAirFruitGuides(state);
        if (elapsed < lastTime) {
          windAngle = flightAngle = 0;
          shellBurstTick = null;
        }
        lastTime = elapsed;
        courier.pivot.getWorldQuaternion(body);
        const origin = (bone, height) => {
          if (bone) bone.getWorldPosition(anchor);
          else anchor.set(-player.x,player.y+height,distance);
        };

        if (intake) {
          const off=event('windOff'), equipped=event('magnet');
          if (handGear) drawHeldMagnet(state,off);
          else {
            const spinup=joinedMotion&&equipped ? .20+.80*ease(equipped.age/.27) : 1;
            windAngle+=dt*(state.magnetRemaining>0?spinup*(5+19*ease(state.magnetRemaining/.90)):off?5*(1-ease(off.age/.34)):0);
            propParts.get(intake).leafRotor.rotation.z = windAngle;
          }
        }

        const hit = event('shieldUsed','shield');
        const shellOn = event('protectorOn','shield'), shellOff = event('protectorOff','shield');
        const shellActive = state.shield && state.protectionType === 'shield';
        const shellFade = shellActive ? 1 : shellOff ? 1 - ease(shellOff.age/.36) : 0;
        for (const {object,joint,bind,side,spot} of shoulders) {
          if (!object) continue;
          origin(joint,1.24);
          const attach = shellOn ? 1 - ease(shellOn.age/.24) : 0;
          const release=joinedMotion ? 1-shellFade : 0;
          offset.set(side*(.028+attach*.30+release*.18),-.019+attach*.13-release*.08,-.043-release*.16).applyQuaternion(body);
          spot.copy(anchor).add(offset);
          object.position.copy(spot);
          if (joint) joint.getWorldQuaternion(rotation).multiply(bind);
          else rotation.copy(body);
          object.quaternion.copy(rotation);
          object.rotateZ(side*(.14+attach*.48+release*.38));
          liftFromPickup(object,shellOn,1-attach,.32,elapsed,side*.24);
          const readyScale=joinedMotion ? attach : 0;
          object.scale.set((.32+.26*readyScale)*side*shellFade,(.23+.50*readyScale)*shellFade,
            (.32+.32*readyScale)*shellFade);
          object.visible = shellFade > .003;
        }
        for (const [index,shard] of shards.entries()) {
          shard.visible = Boolean(hit && hit.age < burstTime);
          if (!shard.visible) continue;
          const t = hit.age, side = index % 2 ? -1 : 1;
          const shoulder = shoulders[side > 0 ? 0 : 1].spot;
          const scattering = .65 + (index % 4) * .23;
          shard.position.set(-hit.x + side*(.22+scattering*t), hit.y+Math.max(.93, shoulder.y-player.y)
            + (.52+.26*(index%3))*t - 4.4*t*t, hit.z+.67*(distance-hit.z)-.08-(.69+index*.08)*t);
          if (joinedMotion) {
            if (shellBurstTick !== hit.tick) {
              shellBurstTick = hit.tick;
              shoulders.forEach((pad,slot)=>shellBurst[slot].copy(pad.spot));
            }
            const source=shellBurst[side > 0 ? 0 : 1];
            shard.position.set(source.x+side*(.06+scattering*t),
              source.y+(.48+.24*(index%3))*t-4.1*t*t,source.z+.63*(distance-hit.z)-(.59+index*.08)*t);
          }
          const size = .105*(1-ease(t/burstTime));
          shard.scale.set(size*1.33,size*.60,size);
          shard.rotation.set(t*(index+2),index+t*8,index*.7);
        }

        let count = 0;
        let shoesUpdated = false;
        visual.pull = null;
        if (fruitTemplate) for (const item of effects) {
          const arriving = state.rulesVersion >= 12;
          if (item.type !== (arriving ? 'pullStart' : 'pickup') || !item.attracted) continue;
          const duration = arriving ? item.duration : arcTime;
          const age = arriving ? (state.tick - item.tick) / 120 : item.age;
          if (age >= duration || state.phase === 'failed') continue;
          const toSole = item.pullSource === 'shoes';
          if (!toSole && !intake) continue;
          if (arriving && effects.some(e => e.type==='pullCancel' && e.objectIds.includes(item.objectId))) continue;
          const pole = handGear && !toSole ? item.objectId % 2 : null;
          let destination = pole == null ? mouth : polePositions[pole];
          if (toSole) {
            const index = contactVertices[item.objectId % 2];
            if (index == null) shoeContact.set(-player.x, player.y + .055, distance);
            else {
              if (!shoesUpdated) {
                courier.root.updateMatrixWorld(true);
                shoesUpdated = true;
              }
              boostSkin.getVertexPosition(index,shoeContact);
              boostSkin.localToWorld(shoeContact);
            }
            destination = shoeContact;
          }
          if (!fruits[count]) {
            fruits[count] = spareFruits.pop() || fruitTemplate.clone(true);
            scene.add(fruits[count]);
          }
          const fruit = fruits[count++], progress = limit(age/duration), curve = ease(progress);
          fruit.visible = true;
          const sourceY = item.y+Math.sin(item.z*.2+(elapsed-age)*4.2)*.063;
          const arch = Math.sin(Math.PI*progress);
          const side = item.objectId % 2 ? 1 : -1;
          fruit.position.set(-item.x*(1-curve)+destination.x*curve + (toSole ? side*.11*arch : 0),
            sourceY*(1-curve)+destination.y*curve+(toSole ? .09 : .37)*arch,
            item.z*(1-curve)+destination.z*curve-(toSole ? .30 : .17)*arch);
          fruit.rotation.y = curve*3;
          fruit.scale.setScalar(fruitScale*(1-.80*curve));
          if (pole != null && (!visual.pull || progress > visual.pull.progress)) {
            visual.pull = { id:item.objectId,pole,progress,miss:fruit.position.distanceTo(destination) };
          }
        }
        for (let i=count;i<fruits.length;i++) fruits[i].visible = false;

        if (board) {
          const broken = event('shieldUsed','board');
          for (const [name,wheel] of Object.entries(propParts.get(board))) {
            if (name.startsWith('wheel') && (!tripo || !wheel.isMesh)) wheel.rotation[tripo?'z':'x'] = distance * 11;
          }
          for (const [index,half] of boardPieces.entries()) {
            if (!half) continue;
            half.visible = Boolean(broken && broken.age < .49);
            if (!half.visible) continue;
            const side = index ? -1 : 1, t = broken.age;
            half.position.set(-broken.x-.94*boardRest.x+side*t*2.1,broken.y+.046+2.2*t-4*t*t,
              broken.z-.94*boardRest.z+.66*(distance-broken.z));
            half.rotation.set(t*5,side*t*5,-side*t*7);
            half.scale.setScalar(.94*(1-ease(t/.49)));
          }
        }
        if (spring) {
          const launch = event('spring');
          const phase = launch ? ease(launch.age/.27) : 1;
          spring.visible = Boolean(launch && phase < 1);
          if (launch) {
            const {coil,springTop} = propParts.get(spring);
            const compression = (joinedMotion ? .55 : .39) * (1 - ease(launch.age / .13));
            spring.position.set(-launch.x,.014,launch.z);
            spring.scale.setScalar(1-.48*phase);
            if (joinedMotion) spring.scale.y *= .61 + .39*ease(launch.age/.115);
            if (coil) coil.scale.y = baseCoil*(1-compression);
            if (springTop) springTop.position.y = baseSpringTop-springGap*compression;
          }
        }
        if (basket) {
          const active = state.flightRemaining > 0, landing = event('flightLand'), takeoff=event('flight');
          const flightAge = handGear && takeoff ? ageOf(state,takeoff) : state.flightElapsed;
          const shrink = active ? ease(flightAge/.22) : landing ? 1-ease((handGear ? ageOf(state,landing) : landing.age)/.33) : 0;
          const speed = active ? ease(state.flightRemaining/.97) * ease(state.flightElapsed/.42) : 0;
          origin(chest,1.25);
          if (chest) chest.getWorldQuaternion(rotation).multiply(chestBind);
          else rotation.copy(body);
          const stow=joinedMotion&&!active ? 1-shrink : 0;
          basket.quaternion.copy(rotation);
          const scale = joinedMotion && active ? 1-.28*shrink : .72*shrink;
          basket.scale.setScalar(scale);
          if (handGear) {
            harnessPoint.copy(harnessOffset).applyQuaternion(rotation).add(anchor);
            offset.copy(backRest).multiplyScalar(-scale).applyQuaternion(rotation);
            basket.position.copy(harnessPoint).add(offset);
          } else {
            offset.set(0,(backMarker?-.075:-.42)+.16*stow,(backMarker?-.16:-.29)-.28*stow)
              .addScaledVector(backRest,-.72*shrink).applyQuaternion(rotation);
            basket.position.copy(anchor).add(offset);
          }
          if (handGear && active) mountFromTrack(basket,takeoff,shrink,.18,state,.17,true);
          else if (joinedMotion && active) liftFromPickup(basket,takeoff,shrink,.34,elapsed,0,true);
          basket.visible = active && joinedMotion || shrink > .003;
          if (handGear) {
            visual.backGap = basket.visible ? backMarker.getWorldPosition(offset).distanceTo(harnessPoint) : null;
            offset.copy(up).applyQuaternion(rotation);
            visual.lean = Math.atan2(offset.x,offset.y);
            visual.pitch = Math.atan2(offset.z,offset.y);
            const mountedThrust = presentationVersion >= 17 && visual.backGap !== null
              ? speed * (1-ease((visual.backGap-.018)/.09)) : speed;
            for (const [index,{jet,nozzle}] of jets.entries()) {
              jet.visible = active && mountedThrust > .025;
              if (!jet.visible) continue;
              nozzle.getWorldPosition(jet.position);
              nozzle.getWorldQuaternion(jet.quaternion);
              jet.scale.set(.63+.23*mountedThrust,.25+.62*mountedThrust+.05*Math.sin(elapsed*31+index*1.8),.63+.23*mountedThrust);
              jet.material.uniforms.energy.value = mountedThrust;
            }
          }
          flightAngle += dt*(7+19*speed);
          const {leftRotor,rightRotor,leftArm,rightArm} = propParts.get(basket);
          const axis=edition>=13?'z':'y';
          if (leftRotor) leftRotor.rotation[axis] = flightAngle;
          if (rightRotor) rightRotor.rotation[axis] = -flightAngle;
          if (tripo && edition<13) for (const rotor of [leftRotor,rightRotor]) {
            if (rotor) rotor.scale.x = rotor.scale.z = .24+.76*speed;
          }
          if (leftArm) leftArm.rotation.z = -.53*(1-speed);
          if (rightArm) rightArm.rotation.z = .53*(1-speed);
        }
      }

      function getMetrics() {
        const gripMetrics = handGear ? {
          gripGap:visual.gripGap,wrist:visual.wrist.slice(),palm:visual.palm.slice(),hold:visual.hold,
          magnetPosition:intake?.visible ? intake.position.toArray() : null,
          packPosition:basket?.visible ? basket.position.toArray() : null,
          poles:intake?.visible ? polePositions.map(pole=>pole.toArray()) : [], pull:visual.pull,
          backGap:visual.backGap,backLean:visual.lean,backPitch:visual.pitch,
          airMarkers:airFruitGuides.filter(marker=>marker.visible).map(marker=>marker.position.toArray()),
          jets:jets.filter(({jet})=>jet.visible).map(({jet,nozzle})=>({
            length:jet.scale.y,startGap:nozzle.getWorldPosition(transfer).distanceTo(jet.position),
            axisGap:nozzle.getWorldQuaternion(pickupRotation).angleTo(jet.quaternion),
          })),
        } : null;
        return {wind:Boolean(intake?.visible),shoulders:shoulders.filter(part=>part.object?.visible).length,
          fragments:shards.filter(part=>part.visible).length,fruits:fruits.filter(part=>part.visible).length,
          board:Boolean(board?.visible),boardFragments:boardPieces.filter(part=>part?.visible).length,
          spring:Boolean(spring?.visible),flight:Boolean(basket?.visible),kit:tripo?'tripo':prototype?'prototype':'approved',
          shoes:courier.shoeParts?.jump?.visible ? 'boost' : courier.shoeParts?.street?.visible ? 'street' : null,
          deckProbeHits, deckHeight:deck.heights, gripMetrics,
          boardPose:board?.visible ? {
            position:board.position.toArray(), roll:board.rotation.z, yaw:board.rotation.y,
            contacts:deck.contacts.map(point=>point.toArray()), scale:board.scale.x,
            wheels:Object.entries(propParts.get(board)).filter(([name])=>name.startsWith('wheel'))
              .map(([name,node])=>({name,isMesh:Boolean(node.isMesh),spin:node.rotation[tripo?'z':'x']})),
          } : null };
      }
      function dispose() {
        const material=airFruitGuides[0]?.material;
        material?.map.dispose(); material?.dispose();
      }
      function warmupObjects() {
        if (!handGear) return [];
        return [intake,basket,fruitTemplate,jets[0]?.jet,airFruitGuides[0]].filter(Boolean).map((source)=>{
          const sample=source.clone(true);
          sample.visible=true;
          sample.position.set(0,.30,0);
          return sample;
        });
      }
      return { draw,prepareBoard,prepareWind,getMetrics,dispose,warmupObjects,hasBoard:Boolean(board),boardFootHeight:.023+.94*boardRest.y,couldLoadWind,couldLoadShell,handGear,
        get hold() { return visual.hold; } };
    }
    return { pickup, attach };
  }
  window.LycheePowerupArt = { create, advanced, required, ready };
})();
