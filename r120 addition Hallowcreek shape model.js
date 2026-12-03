    // =====================================================================
    //  r120: HALLOWCREEK: THE SHAPE's new model (./result_4_ozcdFl.glb)
    //  - Loaded from ./result_4_ozcdFl.glb?v=<now> with GLTFLoader, next to index.html (nothing embedded). Its own
    //    Blender rig: Body, Head, UpperArm_L/R, Forearm_L/R (the whole arm, shoulder to wrist), Hand_L/R and three
    //    two-bone fingers per hand. No animation clips: posed in code. Colour texture sRGB, matte, never culled, no
    //    shadows, never hit by rays (its 167k-vertex skin would be slow to test).
    //  - Hallowcreek ONLY: on every THE SHAPE copy that is on Hallowcreek (the AI, you as the MONSTER, other players'
    //    monsters, and the police cutscene's THE SHAPE), this model is drawn in place of shape.glb's body and stand-in
    //    arms. Everything underneath keeps running exactly as before and unseen: monster.glb, the shape.glb copy and its
    //    arm solver, the knife, the AI, the head limits, the first-person arms on your controllers, the cutscene.
    //    The new model just follows that copy: parented to its root (so its place, yaw, size, visibility, hiding in the
    //    cutscene and layers are the same), his eyes on that copy's eyes, his Head turned by the same eased, limited
    //    head turn, each Forearm aimed from the shoulder at the same fist (within SHAPE_SHOULDER_MAX of rest, stretched
    //    0.85x to 1.3x to reach it, the hand kept its own size), the wrist turned towards the fist's direction, and the
    //    fingers curled by that monster's Trigger / Grip / thumb (and closed round the knife in your hand).
    //  - Camp, the graveyard, the mine, the dev room and the waiting room keep shape.glb as THE SHAPE skin, as before.
    //  - If result_4_ozcdFl.glb can't be loaded, Hallowcreek keeps shape.glb's THE SHAPE (a console warning says why).
    // =====================================================================
    const SHAPE4_URL = './result_4_ozcdFl.glb';
    const SHAPE4_EYE = new THREE.Vector3(-0.038, 0.87, -0.02);              // (measured: just behind the mask's eye holes)
    const SHAPE4_WRIST_MAX = 0.7, SHAPE4_REACH_MIN = 0.85, SHAPE4_REACH_MAX = 1.3, SHAPE4_CURL = [0.6, 0.9];   // (wrist rad from rest; arm stretch; finger curl rad: base, tip)
    const SHAPE4 = { ready: false, failed: false, src: null, minY: 0, height: 1, fingers: null };
    const SHAPE4_HIDDEN = new THREE.MeshBasicMaterial({ visible: false });   // (shape.glb's body and stand-in arms, while this model stands in)
    const _s4V1 = new THREE.Vector3(), _s4V2 = new THREE.Vector3(), _s4V3 = new THREE.Vector3(), _s4V4 = new THREE.Vector3(), _s4V5 = new THREE.Vector3();
    const _s4Q1 = new THREE.Quaternion(), _s4Q2 = new THREE.Quaternion(), _s4Q3 = new THREE.Quaternion(), _s4X = new THREE.Vector3(1, 0, 0);
    // ---------- loading ----------
    function shape4Load() {
      const url = SHAPE4_URL + '?v=' + Date.now();
      let resolved = url; try { resolved = new URL(url, location.href).href; } catch (e) { }
      new GLTFLoader().load(url, (gltf) => {
        try { shape4Prepare(gltf); console.log('[Shape4GLB] result_4_ozcdFl.glb loaded: THE SHAPE on Hallowcreek'); }
        catch (e) { SHAPE4.failed = true; console.error('[Shape4GLB] could not set up result_4_ozcdFl.glb (Hallowcreek keeps shape.glb)', e); }
      }, undefined, (err) => {
        SHAPE4.failed = true;
        const msg = (err && (err.message || (err.target && err.target.status ? 'HTTP ' + err.target.status : ''))) || String(err);
        console.warn('[Shape4GLB] result_4_ozcdFl.glb not loaded (Hallowcreek keeps shape.glb):', msg, resolved);
      });
    }
    // which way a finger bone closes: about its own X, the way that brings its tip towards the wrist
    function shape4CurlSign(b, len, wrist) {
      const r = b.quaternion.clone(); let best = 1, bd = Infinity;
      for (const s of [1, -1]) {
        b.quaternion.copy(r).multiply(_s4Q1.setFromAxisAngle(_s4X, s * 0.6)); b.updateMatrixWorld(true);
        const d = b.localToWorld(_s4V1.set(0, len, 0)).distanceTo(wrist);
        if (d < bd) { bd = d; best = s; }
      }
      b.quaternion.copy(r); b.updateMatrixWorld(true);
      return best;
    }
    function shape4Prepare(gltf) {
      const sc = gltf.scene;
      if (!sc) throw new Error('result_4_ozcdFl.glb has no scene');
      let skinned = null;
      sc.traverse((o) => {
        if (o.isMesh) {
          o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false;
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
            if (m.map) { m.map.colorSpace = THREE.SRGBColorSpace; m.map.anisotropy = 4; m.map.needsUpdate = true; }
            if ('roughness' in m) m.roughness = 0.75;                        // (matte: the mask and hair never glare under the flashlight)
            if ('metalness' in m) m.metalness = 0.0;
            m.needsUpdate = true;
          }
          if (o.isSkinnedMesh && !skinned) skinned = o;
        }
      });
      if (!skinned) throw new Error('no skinned mesh in result_4_ozcdFl.glb');
      sc.updateMatrixWorld(true);
      const byName = {}; sc.traverse((o) => { if (o.isBone) byName[o.name] = o; });
      for (const n of ['Body', 'Head', 'Forearm_L', 'Forearm_R', 'Hand_L', 'Hand_R']) if (!byName[n]) throw new Error('result_4_ozcdFl.glb: bone ' + n + ' missing');
      const geo = skinned.geometry; geo.computeBoundingBox();
      SHAPE4.minY = geo.boundingBox.min.y; SHAPE4.height = Math.max(1e-3, geo.boundingBox.max.y - geo.boundingBox.min.y);
      // the fingers of each hand: thumb (tip nearest his middle), inner, outer; each a base and a tip bone
      const bodyX = byName.Body.getWorldPosition(new THREE.Vector3()).x;
      SHAPE4.fingers = { L: [], R: [] };
      for (const sd of ['L', 'R']) {
        const H = byName['Hand_' + sd], wrist = H.getWorldPosition(new THREE.Vector3());
        const chains = H.children.filter((c) => c.isBone).map((base) => ({ base, tip: base.children.find((c) => c.isBone) || null }));
        for (const ch of chains) ch.out = Math.abs((ch.tip || ch.base).getWorldPosition(new THREE.Vector3()).x - bodyX);
        chains.sort((a, b) => a.out - b.out);
        chains.forEach((ch, i) => {
          const role = i === 0 ? 'thumb' : i === 1 ? 'inner' : 'outer';
          const lenB = ch.tip ? Math.max(0.02, ch.tip.position.length()) : 0.1;
          const sign = ch.tip ? shape4CurlSign(ch.tip, lenB * 0.6, wrist) : shape4CurlSign(ch.base, lenB, wrist);   // (one sign per finger: the tip shows it clearest)
          SHAPE4.fingers[sd].push({ name: ch.base.name, role, sign, max: SHAPE4_CURL[0] });
          if (ch.tip) SHAPE4.fingers[sd].push({ name: ch.tip.name, role, sign, max: SHAPE4_CURL[1] });
        });
      }
      SHAPE4.src = gltf; SHAPE4.ready = true;
    }
    // ---------- one copy, riding on a shape.glb copy S (its root: 1 tall, hem at 0, +Z his front) ----------
    function shape4Instance(S) {
      const sc = skeletonClone(SHAPE4.src.scene);
      const g = new THREE.Group(); g.name = 'shape4'; g.add(sc); S.root.add(g);
      const eyeFrac = (SHAPE4_EYE.y - SHAPE4.minY) || 0.8;
      const eye = S.eyeRoot || new THREE.Vector3(0, eyeFrac / SHAPE4.height, 0);
      const k = THREE.MathUtils.clamp(eye.y / eyeFrac, 0.85 / SHAPE4.height, 1.15 / SHAPE4.height);   // (his eyes at that copy's eyes)
      g.scale.setScalar(k);
      g.position.set(eye.x - SHAPE4_EYE.x * k, -SHAPE4.minY * k, eye.z - SHAPE4_EYE.z * k);
      const byName = {}, meshes = [], bones = [];
      sc.traverse((o) => {
        if (o.isBone) { byName[o.name] = o; bones.push(o); }
        if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false; o.raycast = () => { }; o.userData.s4 = true; o.userData.kcSkip = true; meshes.push(o); }
      });
      S.root.updateMatrixWorld(true);
      for (const b of bones) b.userData.rest = { p: b.position.clone(), q: b.quaternion.clone() };
      const arm = (sd) => {
        const F = byName['Forearm_' + sd], H = byName['Hand_' + sd];
        const fingers = (SHAPE4.fingers[sd] || []).map((f) => ({ ...f, b: byName[f.name] })).filter((f) => f.b);
        const knuckle = fingers.length ? fingers[0].b.getWorldPosition(new THREE.Vector3()) : H.localToWorld(new THREE.Vector3(0, 0.1, 0));
        const grip = H.getWorldPosition(new THREE.Vector3()).lerp(knuckle, 0.7);          // (the middle of his grip)
        return { F, H, fingers, gLocal: F.worldToLocal(grip.clone()), kLocal: H.worldToLocal(knuckle.clone()) };
      };
      return { g, sc, byName, meshes, bones, head: byName.Head, arms: { L: arm('L'), R: arm('R') } };
    }
    // shape.glb's own copy: drawn or not (its materials swapped for an invisible one, put back exactly as they were)
    function shape4HideOld(S, hide) {
      if (hide) {
        if (S.s4Old) return;
        const list = [];
        S.root.traverse((o) => { if (o.isMesh && !o.userData.s4) { list.push([o, o.material]); o.material = SHAPE4_HIDDEN; } });
        S.s4Old = list;
      } else if (S.s4Old) { for (const [o, m] of S.s4Old) o.material = m; S.s4Old = null; }
    }
    // ---------- posing: onto the copy S, as shape.glb's copy was posed this frame ----------
    function shape4Pose(S, I) {
      const A = S.s4;
      for (const b of A.bones) { b.quaternion.copy(b.userData.rest.q); b.scale.set(1, 1, 1); }
      S.root.updateMatrixWorld(true);
      const lm = S.mesh ? S.mesh.layers.mask : 1;                              // (the same layers as that copy: your eyes never see your own)
      for (const m of A.meshes) m.layers.mask = lm;
      S.root.getWorldQuaternion(_s4Q1);                                        // his body
      // the head: the same eased, limited turn shape.glb's head was given
      if (A.head && S.headTurn) {
        const H = A.head; H.parent.getWorldQuaternion(_s4Q2);
        const rest = _s4Q3.copy(_s4Q2).multiply(H.userData.rest.q);
        const fin = _s4Q1.clone().multiply(S.headTurn).multiply(_s4Q1.clone().invert()).multiply(rest);
        H.quaternion.copy(_s4Q2.invert().multiply(fin)); H.updateMatrixWorld(true);
      }
      // the arms: each Forearm from the shoulder at the same fist, the wrist towards it, the fingers by the controller
      for (const sd of ['L', 'R']) {
        const R = A.arms[sd]; if (!R || !R.F || !R.H) continue;
        const N = S.newArms && S.newArms[sd];
        if (N && N.hand) {
          N.hand.updateMatrixWorld(true);
          const fist = N.hand.localToWorld(_s4V1.set(0, 0, 0.03));
          const fz = _s4V2.set(0, 0, 1).applyQuaternion(N.hand.getWorldQuaternion(_s4Q2));
          const sh = R.F.getWorldPosition(_s4V3);
          const cur = R.F.localToWorld(_s4V4.copy(R.gLocal)).sub(sh), r0 = cur.length();
          const des = _s4V5.subVectors(fist, sh), d = des.length();
          shapeAim(R.F, cur.clone(), des.clone(), SHAPE_SHOULDER_MAX);
          const k = r0 > 1e-6 ? THREE.MathUtils.clamp(d / r0, SHAPE4_REACH_MIN, SHAPE4_REACH_MAX) : 1;
          R.F.scale.setScalar(k); R.H.scale.setScalar(1 / k); R.F.updateMatrixWorld(true);
          const hw = R.H.getWorldPosition(_s4V3), kn = R.H.localToWorld(_s4V4.copy(R.kLocal)).sub(hw);
          shapeAim(R.H, kn.clone(), fz.clone(), SHAPE4_WRIST_MAX);
        }
        let ct = 0, cg = 0, cb = 0;
        try { const C = I && I.curlS && I.curlS[sd]; if (C) { ct = +C.trig || 0; cg = +C.grip || 0; cb = +C.thumb || 0; } } catch (e) { }
        try { if (I && I === monMe && sd === 'R' && MCH.state === 'hand') ct = cg = cb = 1; } catch (e) { }
        const amt = { thumb: Math.max(cb, cg), inner: Math.max(ct, cg), outer: cg };
        for (const f of R.fingers) {
          const c = THREE.MathUtils.clamp(amt[f.role] || 0, 0, 1); if (c <= 0.001) continue;
          f.b.quaternion.copy(f.b.userData.rest.q).multiply(_s4Q2.setFromAxisAngle(_s4X, f.sign * f.max * c));
        }
        R.F.updateMatrixWorld(true);
      }
    }
    function shape4Apply(S, I, onHallowcreek) {
      if (!S || !S.root) return;
      const on = !!onHallowcreek && SHAPE4.ready;
      if (on && !S.s4) S.s4 = shape4Instance(S);
      shape4HideOld(S, on);
      if (!S.s4) return;
      S.s4.g.visible = on;
      if (on && S.root.visible) shape4Pose(S, I);
    }
    function shape4Update() {
      if (!SHAPE4.ready && !SHAPE4.failed) return;
      if (typeof SHAPE === 'undefined' || !SHAPE.ready) return;
      if (shapeCopies.ai) shape4Apply(shapeCopies.ai, monAI, ai.map === 'hallowcreek');
      if (shapeCopies.me) shape4Apply(shapeCopies.me, monMe, currentMap === 'hallowcreek');
      for (const r of netPeers().values()) if (r && r.shapeGlb) shape4Apply(r.shapeGlb, r.monGlb, !!(r.st && r.st.m === 'hallowcreek'));
      if (HPC.shape && HPC.shape.S) shape4Apply(HPC.shape.S, null, true);    // (the police cutscene is Hallowcreek's)
    }
    {
      const baseNetS4 = updateNet;
      updateNet = function (dt) {
        const r = baseNetS4(dt);
        try { shape4Update(); } catch (e) { if (!SHAPE4.warned) { SHAPE4.warned = true; console.warn('[Shape4GLB] update', e); } }
        return r;
      };
    }
    // the POV monitor: his head shrunk away for its one view, as shape.glb's was
    {
      const baseRender4 = renderer.render.bind(renderer);
      renderer.render = function (sc, cam) {
        let hd = null;
        try {
          if (sc === scene && cam === monsterPovCamera && povState.src && povState.src.inst) {
            const T = povState.src.inst.shapeTwin;
            if (T && T.s4 && T.s4.g.visible && T.s4.head) hd = T.s4.head;
          }
        } catch (e) { hd = null; }
        if (!hd) return baseRender4(sc, cam);
        const hs0 = hd.scale.clone();
        hd.scale.setScalar(0.001); hd.updateMatrixWorld(true);
        try { return baseRender4(sc, cam); }
        finally { hd.scale.copy(hs0); hd.updateMatrixWorld(true); }
      };
    }
    shape4Load();
    // (for the tests)
    window.__shape4 = { S: SHAPE4, update: () => shape4Update() };

