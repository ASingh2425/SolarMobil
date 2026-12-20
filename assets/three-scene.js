/**
 * SolarMobil — Refined Three.js 3D Solar-Aero Atmosphere
 * Minimal, low-opacity architectural horizon mesh + subtle solar particle field + gentle 3D card tilt.
 */
(function () {
    'use strict';

    const prefersReducedMotion =
        window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function createGlowSpriteTexture() {
        const size = 64;
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');
        const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
        g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
        g.addColorStop(0.25, 'rgba(74, 222, 128, 0.55)');
        g.addColorStop(0.65, 'rgba(34, 197, 94, 0.12)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, size, size);
        return new THREE.CanvasTexture(c);
    }

    function initBackgroundScene() {
        if (typeof THREE === 'undefined') return;

        // Replace any existing #background-canvas so no prior 2D context blocks WebGL
        const oldCanvas = document.getElementById('background-canvas');
        const canvas = document.createElement('canvas');
        canvas.id = 'three-webgl-canvas';
        canvas.setAttribute('aria-hidden', 'true');

        if (oldCanvas && oldCanvas.parentNode) {
            oldCanvas.parentNode.replaceChild(canvas, oldCanvas);
        } else {
            document.body.prepend(canvas);
        }

        let renderer;
        try {
            renderer = new THREE.WebGLRenderer({
                canvas: canvas,
                antialias: true,
                alpha: true,
                powerPreference: 'high-performance'
            });
        } catch (err) {
            console.warn('WebGL unavailable, skipping 3D background:', err);
            return;
        }

        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        renderer.setPixelRatio(pixelRatio);
        renderer.setSize(window.innerWidth, window.innerHeight, false);

        const scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2(0x070908, 0.042);

        const camera = new THREE.PerspectiveCamera(
            48,
            window.innerWidth / window.innerHeight,
            0.1,
            120
        );
        camera.position.set(0, 2.2, 18);

        // Soft studio lighting
        const ambient = new THREE.AmbientLight(0xd1fae5, 0.35);
        scene.add(ambient);

        const keyLight = new THREE.DirectionalLight(0x4ade80, 1.1);
        keyLight.position.set(8, 12, 10);
        scene.add(keyLight);

        const rig = new THREE.Group();
        scene.add(rig);

        // 1. Subtle architectural solar-aero contour mesh along lower horizon
        const canopyGeo = new THREE.PlaneGeometry(34, 20, 48, 28);
        const pos = canopyGeo.attributes.position;
        const baseZ = new Float32Array(pos.count);

        for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const y = pos.getY(i);
            const camber =
                Math.cos(x * 0.16) * 1.1 -
                (y * y) * 0.018 +
                Math.sin(x * 0.24 + y * 0.2) * 0.32;
            pos.setZ(i, camber);
            baseZ[i] = camber;
        }
        canopyGeo.computeVertexNormals();

        const canopySolidMat = new THREE.MeshStandardMaterial({
            color: 0x060d09,
            metalness: 0.85,
            roughness: 0.35,
            transparent: true,
            opacity: 0.55,
            side: THREE.DoubleSide
        });
        const canopySolid = new THREE.Mesh(canopyGeo, canopySolidMat);
        canopySolid.rotation.x = -Math.PI * 0.41;
        canopySolid.position.set(0, -4.8, -6);
        rig.add(canopySolid);

        const canopyWireMat = new THREE.MeshBasicMaterial({
            color: 0x22c55e,
            wireframe: true,
            transparent: true,
            opacity: 0.09
        });
        const canopyWire = new THREE.Mesh(canopyGeo, canopyWireMat);
        canopyWire.rotation.copy(canopySolid.rotation);
        canopyWire.position.copy(canopySolid.position);
        canopyWire.position.y += 0.02;
        rig.add(canopyWire);

        // 2. Refined deep-space micro-particle field (atmospheric depth only)
        const particleCount = 650;
        const pPositions = new Float32Array(particleCount * 3);
        const pColors = new Float32Array(particleCount * 3);
        const cEmerald = new THREE.Color(0x4ade80);
        const cMuted = new THREE.Color(0x6ee7b7);
        const cWhite = new THREE.Color(0xe2e8f0);

        for (let i = 0; i < particleCount; i++) {
            const i3 = i * 3;
            pPositions[i3] = (Math.random() - 0.5) * 48;
            pPositions[i3 + 1] = (Math.random() - 0.5) * 28;
            pPositions[i3 + 2] = (Math.random() - 0.5) * 34 - 6;

            const pick = i % 6 === 0 ? cWhite : i % 2 === 0 ? cMuted : cEmerald;
            pColors[i3] = pick.r;
            pColors[i3 + 1] = pick.g;
            pColors[i3 + 2] = pick.b;
        }

        const particleGeo = new THREE.BufferGeometry();
        particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
        particleGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3));

        const particleMat = new THREE.PointsMaterial({
            size: 0.12,
            map: createGlowSpriteTexture(),
            vertexColors: true,
            transparent: true,
            opacity: 0.42,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        const particles = new THREE.Points(particleGeo, particleMat);
        rig.add(particles);

        // Pointer & Scroll state
        const target = { mx: 0, my: 0, scroll: 0 };
        const current = { mx: 0, my: 0, scroll: 0 };

        window.addEventListener(
            'mousemove',
            (e) => {
                target.mx = (e.clientX / window.innerWidth - 0.5) * 2;
                target.my = (e.clientY / window.innerHeight - 0.5) * 2;
            },
            { passive: true }
        );

        const updateScrollTarget = () => {
            const maxScroll = Math.max(
                1,
                document.documentElement.scrollHeight - window.innerHeight
            );
            target.scroll = Math.min(1, Math.max(0, window.scrollY / maxScroll));
        };
        window.addEventListener('scroll', updateScrollTarget, { passive: true });
        updateScrollTarget();

        window.addEventListener('resize', () => {
            const w = window.innerWidth;
            const h = window.innerHeight;
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            renderer.setSize(w, h, false);
        });

        const clock = new THREE.Clock();
        let rafId = null;

        function renderFrame() {
            if (!document.hidden) {
                const t = prefersReducedMotion ? 0 : clock.getElapsedTime();

                current.mx += (target.mx - current.mx) * 0.04;
                current.my += (target.my - current.my) * 0.04;
                current.scroll += (target.scroll - current.scroll) * 0.05;

                if (!prefersReducedMotion) {
                    for (let i = 0; i < pos.count; i++) {
                        const x = pos.getX(i);
                        const y = pos.getY(i);
                        pos.setZ(i, baseZ[i] + Math.sin(t * 0.55 + x * 0.25 + y * 0.2) * 0.16);
                    }
                    pos.needsUpdate = true;
                }

                camera.position.x = current.mx * 0.85;
                camera.position.y = 2.2 - current.my * 0.5 - current.scroll * 0.9;
                camera.position.z = 18 - current.scroll * 3.0;
                camera.lookAt(current.mx * 0.25, -1.2 - current.scroll * 0.4, -6);

                particles.rotation.y = t * 0.015 + current.scroll * 0.18;
                particles.rotation.x = current.my * 0.03;

                renderer.render(scene, camera);
            }
            rafId = requestAnimationFrame(renderFrame);
        }

        renderFrame();

        document.addEventListener('visibilitychange', () => {
            if (!document.hidden && rafId === null) {
                renderFrame();
            }
        });
    }

    function init3DCardTilt() {
        if (prefersReducedMotion) return;
        const isCoarsePointer =
            window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
        if (isCoarsePointer) return;

        const cards = document.querySelectorAll('.card, .team-card, .data-slab');
        cards.forEach((card) => {
            card.addEventListener('mousemove', (e) => {
                const rect = card.getBoundingClientRect();
                const x = e.clientX - rect.left;
                const y = e.clientY - rect.top;
                const px = x / rect.width;
                const py = y / rect.height;

                const rotateY = (px - 0.5) * 5;
                const rotateX = (0.5 - py) * 5;

                card.style.setProperty('--mx', `${x}px`);
                card.style.setProperty('--my', `${y}px`);
                card.style.transform = `perspective(1000px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-4px) scale(1.015)`;
            });

            card.addEventListener('mouseleave', () => {
                card.style.transform = '';
            });
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        initBackgroundScene();
        init3DCardTilt();
    });
})();
