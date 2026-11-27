/**
 * AMS 销售看板 - 突破特效 3D WebGL (Three.js) 豪华电影级引擎
 * 
 * 核心技术与剧情式时间轴：
 * 1. 【Three.js 核心三维空间架构】：
 *    - WebGLRenderer 硬件加速，ACESFilmic 色调映射与 AdditiveBlending 高光辉光
 *    - PerspectiveCamera 电影级运镜推拉 (Dolly In / Orbit Drift)
 * 2. 【阶段 1 (0.0s ~ 1.4s)】：数字由 0 快速机动滚入加进来，粒子流从 3D 纵深空间凝聚入位，伴随科技升调音效
 * 3. 【阶段 2 (1.4s ~ 2.5s)】：整组数字在 3D 空间进行 360 度立体翻转与镜头推进特写，伴随呼啸气浪声
 * 4. 【阶段 3 (2.5s)】：定格震击，向外炸裂真 3D 黄金冲击波环，正上方浮现 "AMS 2026 总销量突破 xxx！"
 * 5. 【阶段 4 (2.6s)】：正下方显现标志性 "Aosom 2026" 钻石/霓虹质感大字 (对齐参考图 1 与图 2)
 * 6. 【阶段 5 (2.5s+)】：真 3D 空间全方位立体烟花雨 (前后左右立体炸裂) + 派对彩灯摇曳 + 金箔星屑漫天飞舞
 * 7. 多档位主题支持：5,000 (喜庆紫粉金霓虹) / 10,000 (璀璨钻石黑金) / 实时战报
 * 
 * 设计原则：KISS, SOLID, DRY, 离线运行, 60FPS+ 硬件加速, 完美释放显存
 */

// ==========================================================
// 里程碑突破特效配置 (用户可随时在此处或控制台快速修改)
// ==========================================================
// 里程碑突破阶梯规则：1w -> 2w -> 此后每加 1w (10000) 播放一次 (移除 5000 阈值)
// 会话级控制：首次进入达成的最高档位(如5w)仅播放一次5w，后续每迈过新的一万档播放一次
// ==========================================================
window.MILESTONE_CONFIG = {
  // 规则描述
  rule: 'step_1w',
  sessionOnce: true
};

window.resetMilestoneSession = function() {
  try {
    sessionStorage.removeItem('ams_last_celebrated_milestone');
    Object.keys(sessionStorage).forEach(k => {
      if (k.startsWith('ams_')) sessionStorage.removeItem(k);
    });
    if (window.celebrationEngine) {
      window.celebrationEngine.lastProcessedMilestone = 0;
      window.celebrationEngine.celebratedMilestones.clear();
    }
    console.log('[Milestone] 会话触发状态已重置');
  } catch (e) {}
};

class MilestoneCelebrationEngine {
  constructor() {
    this.overlay = null;
    this.canvas = null;
    this.isActive = false;

    // Three.js 核心对象
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.animFrameId = null;

    // 屏幕尺寸与比例
    this.width = window.innerWidth;
    this.height = window.innerHeight;

    // 3D 场景对象组
    this.galaxyPoints = null;
    this.digitGroup = null;
    this.shockwaveMesh = null;
    this.fireworkGroup = null;
    this.confettiGroup = null;
    this.particleTexture = null;
    this.digitParticleTexture = null;

    // 粒子与物理数据
    this.digitParticleData = [];
    this.fireworkRockets = [];
    this.fireworkSparks = [];
    this.confettiData = [];

    // 剧情状态机
    this.startTime = 0;
    this.currentTime = 0;
    this.currentTier = '10k';
    this.currentMilestone = null;
    this.autoCloseTimer = null;
    this.fireworkInterval = null;
    this.cameraShake = 0;
    this.hasRevealedTitle = false;

    // 滚动数字状态
    this.rollTargetValue = 10000;
    this.rollCurrentValue = 0;

    // 里程碑触发历史
    this.celebratedMilestones = new Set();
    this.lastProcessedOrders = 0;
    this.lastProcessedSales = 0;

    // 音频合成器
    this.audioCtx = null;

    this.initDOM();
    this.bindEvents();
  }

  /**
   * 初始化 DOM 结构
   */
  initDOM() {
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', () => {
        this.initDOM();
        this.bindEvents();
      });
      return;
    }

    let overlay = document.getElementById('milestoneCelebrationOverlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'milestoneCelebrationOverlay';
      overlay.innerHTML = `
        <canvas id="milestoneCelebrationCanvas"></canvas>
        
        <!-- 节日派对彩灯串 (对齐参考图 1 右上角彩灯) -->
        <div class="celebration-fairy-lights">
          <svg class="fairy-wire-svg" viewBox="0 0 1200 45" preserveAspectRatio="none">
            <path d="M0,8 Q150,38 300,8 T600,8 T900,8 T1200,8" />
          </svg>
          <div class="fairy-bulb bulb-blue"></div>
          <div class="fairy-bulb bulb-pink"></div>
          <div class="fairy-bulb bulb-gold"></div>
          <div class="fairy-bulb bulb-cyan"></div>
          <div class="fairy-bulb bulb-blue"></div>
          <div class="fairy-bulb bulb-gold"></div>
          <div class="fairy-bulb bulb-pink"></div>
          <div class="fairy-bulb bulb-cyan"></div>
        </div>

        <!-- 顶部战报横幅 (阶段 3 震撼浮现) -->
        <div class="celebration-top-banner">
          <div class="celebration-badge-pill">
            <span class="sparkle-icon">✦</span>
            <span id="celebrationBadgeText">AMS 2026 GLOBAL MILESTONE</span>
            <span class="sparkle-icon">✦</span>
          </div>
          <h2 class="celebration-main-title" id="celebrationMainTitle">AMS 2026 总销量突破 5,000！</h2>
          <p class="celebration-subtitle" id="celebrationSubtitle">全球电商黑五作战中心实时战报播报</p>
        </div>

        <!-- 中部粒子数字与 Aosom 2026 字标 (对齐参考图核心构图) -->
        <div class="celebration-center-focus">
          <!-- 3D 数字由 Three.js WebGL 渲染，此处为下方标志性大字标 -->
          <div class="celebration-brand-caption" id="celebrationBrandCaption">Aosom 2026</div>
        </div>

        <!-- 右上角悬浮关闭按钮与底部轻量提示 (纯粹沉浸式 3D 特效体验) -->
        <button type="button" class="celebration-floating-close-btn" id="celebrationFloatingCloseBtn" title="点击或按ESC关闭">✕</button>
        <div class="celebration-floating-hint">点击屏幕任意位置或按 ESC 即可退出</div>
      `;
      document.body.appendChild(overlay);
    }

    this.overlay = overlay;
    this.canvas = document.getElementById('milestoneCelebrationCanvas');
  }

  /**
   * 绑定事件监听
   */
  bindEvents() {
    window.addEventListener('resize', () => {
      this.onResize();
    });

    if (!this.overlay) return;

    // 点击屏幕任意位置快速退出
    this.overlay.addEventListener('click', () => {
      this.close();
    });

    // 右上角关闭按钮
    document.getElementById('celebrationFloatingCloseBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });

    // ESC 键退出，按 'M' 键快速演示触发突破特效，按 '5' 键测试 5,000，按 '1' 键测试 10,000
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isActive) {
        this.close();
      } else if ((e.key === 'm' || e.key === 'M') && !this.isActive) {
        this.launchTier('live');
      } else if (e.key === '1' && !this.isActive) {
        window.triggerMilestoneFx(10000);
      } else if (e.key === '2' && !this.isActive) {
        window.triggerMilestoneFx(20000);
      }
    });
  }

  onResize() {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    if (this.camera && this.renderer) {
      this.camera.aspect = this.width / this.height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(this.width, this.height);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    }
  }

  /**
   * 生成发光圆形精灵纹理 (实现加色光晕与柔和边缘)
   */
  getOrCreateParticleTexture() {
    if (this.particleTexture) return this.particleTexture;

    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.22, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.85)');
    grad.addColorStop(0.78, 'rgba(255, 255, 255, 0.3)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    ctx.fill();

    this.particleTexture = new THREE.CanvasTexture(canvas);
    return this.particleTexture;
  }

  /**
   * 生成专用于数字点阵的高锐度钻石星芒粒子贴图 (实打实清晰，杜绝毛糙与模糊)
   */
  getOrCreateDigitParticleTexture() {
    if (this.digitParticleTexture) return this.digitParticleTexture;

    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const c = size / 2;

    // 1. 实心高亮圆形核心：纯粹星钻核心，兼顾粒子点阵质感与笔画清晰度
    const grad = ctx.createRadialGradient(c, c, 0, c, c, c * 0.85);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.95)');
    grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.65)');
    grad.addColorStop(0.85, 'rgba(255, 255, 255, 0.15)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(c, c, c * 0.85, 0, Math.PI * 2);
    ctx.fill();

    // 2. 细腻星钻十字微芒 (强化纯粒子立体星钻质感)
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.beginPath();
    ctx.moveTo(c, 4);
    ctx.quadraticCurveTo(c, c, size - 4, c);
    ctx.quadraticCurveTo(c, c, c, size - 4);
    ctx.quadraticCurveTo(c, c, 4, c);
    ctx.quadraticCurveTo(c, c, c, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    this.digitParticleTexture = new THREE.CanvasTexture(canvas);
    return this.digitParticleTexture;
  }

  /**
   * 初始化 Three.js WebGL 场景与渲染器
   */
  initThreeScene() {
    if (this.renderer) return;

    this.width = window.innerWidth;
    this.height = window.innerHeight;

    // 1. 场景
    this.scene = new THREE.Scene();

    // 2. 摄像机 (透视视角)
    this.camera = new THREE.PerspectiveCamera(50, this.width / this.height, 1, 3000);
    this.camera.position.set(0, 0, 720);

    // 3. WebGL 渲染器
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(this.width, this.height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.45;

    // 4. 环境光源
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.9);
    this.scene.add(ambientLight);

    const goldPoint = new THREE.PointLight(0xfbbf24, 2.5, 900);
    goldPoint.position.set(0, 0, 300);
    this.scene.add(goldPoint);

    // 5. 3D 倾斜星系粒子旋涡
    this.buildGalaxyMesh();

    // 6. 数字粒子组
    this.digitGroup = new THREE.Group();
    this.scene.add(this.digitGroup);

    // 7. 3D 冲击波环网格
    this.buildShockwaveMesh();

    // 8. 烟花与碎片组
    this.fireworkGroup = new THREE.Group();
    this.scene.add(this.fireworkGroup);

    this.confettiGroup = new THREE.Group();
    this.scene.add(this.confettiGroup);
  }

  /**
   * 构建 3D 倾斜星系粒子旋涡 (完全复刻参考图)
   */
  buildGalaxyMesh() {
    const count = 4800;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    const galaxyData = [];
    const colorV = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const majorRadius = 320 + Math.random() * 280;
      const minorRadius = 45 + Math.pow(Math.random(), 1.4) * 150;
      const baseAngle = Math.random() * Math.PI * 2;
      const tubeAngle = Math.random() * Math.PI * 2;
      const spinSpeed = (0.2 + Math.random() * 0.35) * (Math.random() < 0.1 ? -1 : 1);
      const tubeSpeed = (0.35 + Math.random() * 0.55);

      // 色彩配比：外缘魅紫、玫瑰粉红、核心金黄、青白耀斑
      const rnd = Math.random();
      if (rnd < 0.38) {
        colorV.setRGB(0.66, 0.33, 0.97); // #a855f7
      } else if (rnd < 0.68) {
        colorV.setRGB(0.93, 0.28, 0.60); // #ec4899
      } else if (rnd < 0.88) {
        colorV.setRGB(0.98, 0.75, 0.14); // #fbbf24
      } else {
        colorV.setRGB(0.99, 0.94, 0.54); // #fef08a
      }

      colors[i * 3 + 0] = colorV.r;
      colors[i * 3 + 1] = colorV.g;
      colors[i * 3 + 2] = colorV.b;

      galaxyData.push({
        majorRadius,
        minorRadius,
        baseAngle,
        tubeAngle,
        spinSpeed,
        tubeSpeed
      });
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
      size: 3.2,
      map: this.getOrCreateParticleTexture(),
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false
    });

    this.galaxyPoints = new THREE.Points(geometry, material);
    // 3D 绕 X 轴倾斜 32 度，并向后偏移对齐
    this.galaxyPoints.rotation.x = 0.54;
    this.galaxyPoints.position.set(0, -25, -60);
    this.galaxyData = galaxyData;

    this.scene.add(this.galaxyPoints);
  }

  /**
   * 构建 3D 黄金/冰晶冲击波环
   */
  buildShockwaveMesh() {
    const ringGeo = new THREE.RingGeometry(10, 16, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending
    });

    this.shockwaveMesh = new THREE.Mesh(ringGeo, ringMat);
    this.shockwaveMesh.position.set(0, -30, 10);
    this.scene.add(this.shockwaveMesh);
  }

  /**
   * 将文字/数字栅格化为真 3D 空间发光粒子点阵
   */
  buildDigitParticles(text, tier = '5k') {
    // 清空现存数字粒子组 (保护共享贴图避免误释放)
    while (this.digitGroup.children.length > 0) {
      const obj = this.digitGroup.children[0];
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (obj.material.map && obj.material.map !== this.particleTexture && obj.material.map !== this.digitParticleTexture) {
          obj.material.map.dispose();
        }
        obj.material.dispose();
      }
      this.digitGroup.remove(obj);
    }
    this.digitParticleData = [];

    // 高清点阵离线画布：大幅拓展分辨率，字形饱满雄浑、气势磅礴
    const w = 1600;
    const h = 360;
    let fontSize = 175;
    if (text.length >= 6) fontSize = 155;
    if (text.length >= 8) fontSize = 136;
    if (text.length >= 11) fontSize = 115;
    if (text.length >= 14) fontSize = 95;
    const fontY = h / 2;

    const offCanvas = document.createElement('canvas');
    const offCtx = offCanvas.getContext('2d');
    offCanvas.width = w;
    offCanvas.height = h;

    offCtx.fillStyle = '#000000';
    offCtx.fillRect(0, 0, w, h);
    // 优先采用笔画极度浑厚、开孔通透开阔的 Arial Black 与 Montserrat，确保 0, 4, 8, $, 逗号极其清晰
    offCtx.font = `900 ${fontSize}px "Arial Black", "Montserrat", "Impact", -apple-system, sans-serif`;
    offCtx.textAlign = 'center';
    offCtx.textBaseline = 'middle';

    // 渲染文字 (纯正粗黑体，字面饱满清晰，笔画分明)
    offCtx.fillStyle = '#ffffff';
    offCtx.fillText(text, w / 2, fontY);

    const imgData = offCtx.getImageData(0, 0, w, h);
    const data = imgData.data;

    // 纯粒子晶格采样：步长 2.3，颗粒分明且边缘清晰，纯正纯粒子特效质感
    const step = 2.3;
    const scaleFactor = 0.88;

    const pointsList = [];
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const idx = (Math.floor(y) * w + Math.floor(x)) * 4;
        if (data[idx] > 80) {
          // 目标 3D 坐标：微幅 Z 轴散布 (±0.9)，消除失焦与视差模糊，字迹刀锋般锐利
          const tx = (x - w / 2) * scaleFactor;
          const ty = -(y - h / 2) * scaleFactor + 45;
          const tz = (Math.random() - 0.5) * 1.8;

          // 初始凝聚位置：从三维星系深空各角度飞入
          const angle = Math.random() * Math.PI * 2;
          const dist = 400 + Math.random() * 600;
          const sx = tx + Math.cos(angle) * dist;
          const sy = ty + Math.sin(angle) * dist;
          const sz = (Math.random() - 0.5) * 550;

          pointsList.push({
            x: sx,
            y: sy,
            z: sz,
            tx,
            ty,
            tz,
            vx: 0,
            vy: 0,
            vz: 0,
            isDispersing: false
          });
        }
      }
    }

    const count = pointsList.length;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    const colorV = new THREE.Color();
    for (let i = 0; i < count; i++) {
      positions[i * 3 + 0] = pointsList[i].x;
      positions[i * 3 + 1] = pointsList[i].y;
      positions[i * 3 + 2] = pointsList[i].z;

      // 纯粒子高反差星钻色彩配比 (白芯彩晕，轮廓清晰鲜明、通透突出)
      if (tier === '10k' || tier === 'live') {
        const r = Math.random();
        if (r < 0.45) {
          // 45% 钻石白高亮晶核 (骨骼清晰立体、突出醒目)
          colorV.setRGB(1.35, 1.35, 1.35);
        } else if (r < 0.73) {
          // 28% 澄澈冰钻亮青蓝 (星钻剔透质感)
          colorV.setRGB(0.70, 1.25, 1.75);
        } else if (r < 0.93) {
          // 20% 霓虹赛博电光蓝 (丰富层次与立体粒子感)
          colorV.setRGB(0.35, 1.05, 1.90);
        } else {
          // 7% 水晶高光微芒
          colorV.setRGB(0.25, 0.85, 1.75);
        }
      } else {
        const r = Math.random();
        if (r < 0.45) {
          // 45% 纯白钻石高亮晶核
          colorV.setRGB(1.35, 1.35, 1.35);
        } else if (r < 0.73) {
          // 28% 晨曦晨光金
          colorV.setRGB(1.50, 1.40, 0.65);
        } else if (r < 0.93) {
          // 20% 璀璨明艳真金
          colorV.setRGB(1.60, 1.15, 0.25);
        } else {
          // 7% 暖金流光微晕
          colorV.setRGB(1.40, 0.80, 0.15);
        }
      }

      colors[i * 3 + 0] = colorV.r;
      colors[i * 3 + 1] = colorV.g;
      colors[i * 3 + 2] = colorV.b;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
      size: 5.4, // 精确适中的粒子直径，呈现极致璀璨且清晰可辨的纯粒子星钻点阵
      map: this.getOrCreateDigitParticleTexture(),
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false
    });

    const digitMesh = new THREE.Points(geometry, material);
    this.digitGroup.add(digitMesh);
    this.digitParticleData = pointsList;
    this.digitMesh = digitMesh;
  }

  /**
   * 初始化 3D 彩色金箔雪花 (飘落彩纸)
   */
  buildConfetti() {
    while (this.confettiGroup.children.length > 0) {
      const obj = this.confettiGroup.children[0];
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
      this.confettiGroup.remove(obj);
    }
    this.confettiData = [];

    const count = 90;
    const geo = new THREE.PlaneGeometry(8, 5);
    const colors = [0xf43f5e, 0x38bdf8, 0xfbbf24, 0xa855f7, 0xffffff, 0x2dd4bf];

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[Math.floor(Math.random() * colors.length)],
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85
      });
      const mesh = new THREE.Mesh(geo, mat);

      const x = (Math.random() - 0.5) * this.width * 0.9;
      const y = 350 + Math.random() * 300;
      const z = (Math.random() - 0.5) * 300;

      mesh.position.set(x, y, z);
      this.confettiGroup.add(mesh);

      this.confettiData.push({
        mesh,
        vx: (Math.random() - 0.5) * 1.5,
        vy: -(1.5 + Math.random() * 2.2),
        rotX: (Math.random() - 0.5) * 0.08,
        rotY: (Math.random() - 0.5) * 0.08,
        rotZ: (Math.random() - 0.5) * 0.08
      });
    }
  }

  /**
   * 启动指定档位突破特效 (5,000 / 10,000 / 实时最新)
   */
  launchTier(tier = '5k') {
    this.currentTier = tier;
    const isEn = window.i18n && window.i18n.currentLang === 'en';
    const data = window.dataService ? window.dataService.getData() : null;

    let targetNum = 5000;
    let targetAmountStr = '5,000';
    let titleText = isEn ? 'AMS 2026 TOTAL ORDERS SURPASSED 5,000!' : 'AMS 2026 总销量突破 5,000！';
    let subtitleText = isEn ? 'Aosom 2026 Global Ops Milestone Record' : '全球电商黑五作战中心实时战报播报';

    if (tier === '10k') {
      targetNum = 10000;
      targetAmountStr = '10,000';
      titleText = isEn ? 'AMS 2026 TOTAL ORDERS SURPASSED 10,000!' : 'AMS 2026 总销量突破 10,000！';
    } else if (tier === 'live') {
      if (data && data.amsTotalSales) {
        targetNum = Math.round(data.amsTotalSales);
        targetAmountStr = '$' + targetNum.toLocaleString('en-US');
        titleText = isEn ? `AMS 2026 REVENUE CRACKED ${targetAmountStr} USD!` : `AMS 2026 全店铺总销售额突破 ${targetAmountStr} 美元！`;
      } else {
        targetNum = 26500;
        targetAmountStr = '26,500';
        titleText = isEn ? 'AMS 2026 TOTAL ORDERS SURPASSED 26,500!' : 'AMS 2026 总销量突破 26,500！';
      }
    }

    this.launch({
      tier,
      targetNum,
      amount: targetAmountStr,
      title: titleText,
      subtitle: subtitleText,
      stats: data
    });
  }

  /**
   * 核心启动大招
   */
  launch(config = {}) {
    this.initThreeScene();

    this.currentMilestone = config;
    this.currentTier = config.tier || '5k';
    this.isActive = true;
    this.startTime = performance.now();
    this.hasRevealedTitle = false;

    // 解析目标数值
    const rawAmount = String(config.amount || '5,000');
    const cleanNum = parseInt(rawAmount.replace(/[^0-9]/g, ''), 10) || 5000;
    this.rollTargetValue = cleanNum;
    this.rollCurrentValue = 0;

    // 样式重置
    this.overlay.className = '';
    this.overlay.classList.add('active');
    this.overlay.classList.add(`theme-${this.currentTier}`);

    // 清理旧定时器
    if (this.autoCloseTimer) {
      clearTimeout(this.autoCloseTimer);
      this.autoCloseTimer = null;
    }
    if (this.fireworkInterval) {
      clearInterval(this.fireworkInterval);
      this.fireworkInterval = null;
    }

    // 文本更新
    const mainTitleEl = document.getElementById('celebrationMainTitle');
    const subtitleEl = document.getElementById('celebrationSubtitle');
    const badgeTextEl = document.getElementById('celebrationBadgeText');
    const brandCaptionEl = document.getElementById('celebrationBrandCaption');

    if (mainTitleEl) mainTitleEl.innerText = config.title;
    if (subtitleEl) subtitleEl.innerText = config.subtitle;
    if (badgeTextEl) {
      badgeTextEl.innerText = this.currentTier === '10k' ? '✦ AMS 2026 DIAMOND MILESTONE ✦' : '✦ AMS 2026 REAL-TIME BREAKTHROUGH ✦';
    }
    if (brandCaptionEl) {
      brandCaptionEl.innerText = 'Aosom 2026';
    }

    // 重构 3D 数字粒子点阵
    this.buildDigitParticles(rawAmount, this.currentTier);
    this.buildConfetti();
    this.fireworkRockets = [];
    this.fireworkSparks = [];
    this.cameraShake = 0;

    // 重置 3D 摄像机与冲击波
    this.camera.position.set(0, 0, 720);
    this.digitGroup.rotation.set(0, 0, 0);
    this.digitGroup.position.set(0, 0, 0);
    this.digitGroup.scale.set(1, 1, 1);
    if (this.shockwaveMesh) {
      this.shockwaveMesh.scale.set(0.1, 0.1, 1);
      this.shockwaveMesh.material.opacity = 0;
    }

    this.playCelebrationSound();

    if (this.animFrameId) cancelAnimationFrame(this.animFrameId);
    this.renderLoop();

    // 升级为 18 秒电影级烟花盛典自动优雅退场（期间点击任意位置可随时关闭）
    this.autoCloseTimer = setTimeout(() => {
      if (this.isActive) this.close();
    }, 18000);
  }

  /**
   * 触发阶段 3：旋转结束 -> 冲击波爆发 -> 震撼浮现标题
   */
  triggerGrandReveal() {
    if (this.hasRevealedTitle) return;
    this.hasRevealedTitle = true;

    this.overlay.classList.add('stage-revealed');
    this.cameraShake = 14;

    // 3D 冲击波环激活
    if (this.shockwaveMesh) {
      this.shockwaveMesh.scale.set(0.1, 0.1, 1);
      this.shockwaveMesh.material.opacity = 1;
      this.shockwaveMesh.material.color.setHex(this.currentTier === '10k' ? 0x38bdf8 : 0xfbbf24);
    }

    this.playExplosionSound();
    this.playFanfareChord();
    this.scheduleContinuousFireworks();
  }

  /**
   * 优雅退出
   */
  close() {
    if (!this.isActive) return;

    if (this.autoCloseTimer) {
      clearTimeout(this.autoCloseTimer);
      this.autoCloseTimer = null;
    }
    if (this.fireworkInterval) {
      clearInterval(this.fireworkInterval);
      this.fireworkInterval = null;
    }

    // 纯数字粒子向全 3D 空间爆散
    this.digitParticleData.forEach(p => {
      p.isDispersing = true;
      const angle = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI;
      const speed = 6 + Math.random() * 10;
      p.vx = Math.cos(angle) * Math.cos(phi) * speed;
      p.vy = Math.sin(phi) * speed;
      p.vz = Math.sin(angle) * Math.cos(phi) * speed;
    });

    this.overlay.classList.remove('active');
    this.overlay.classList.remove('stage-revealed');

    setTimeout(() => {
      this.isActive = false;
      if (this.animFrameId) {
        cancelAnimationFrame(this.animFrameId);
        this.animFrameId = null;
      }
      if (this.renderer) {
        this.renderer.clear();
      }
    }, 450);
  }

  /**
   * 3D 现代立体空间烟花盛宴编排 (多花型齐射 + 纵深交错)
   */
  scheduleContinuousFireworks() {
    if (this.fireworkInterval) {
      clearInterval(this.fireworkInterval);
      this.fireworkInterval = null;
    }

    // 揭晓瞬间：6 发左右对称 + 前后纵深礼炮齐射点燃全场
    const openingSalvo = [
      [-320, 170, -60, 'saturn'],
      [320, 170, -60, 'saturn'],
      [-180, 230, 50, 'chrysanthemum'],
      [180, 230, 50, 'chrysanthemum'],
      [0, 260, -110, 'cluster'],
      [0, 140, 80, 'willow']
    ];
    openingSalvo.forEach(([x, y, z, pattern], idx) => {
      setTimeout(() => {
        if (this.isActive) this.launchFirework(x, y, z, pattern);
      }, idx * 70);
    });

    const patterns = ['chrysanthemum', 'saturn', 'willow', 'cluster'];
    let tick = 0;

    this.fireworkInterval = setInterval(() => {
      // 15.8s 后停止新发射，让最后几朵烟花在 18s 退场前完整绽放凋零
      if (!this.isActive || this.currentTime >= 15.8) {
        clearInterval(this.fireworkInterval);
        this.fireworkInterval = null;
        return;
      }

      tick++;
      const pattern = patterns[tick % patterns.length];

      // 每 3 拍触发一次双发对称齐射，营造现代烟花秀节奏感
      if (tick % 3 === 0) {
        const spanX = 180 + Math.random() * 190;
        const ty = 130 + Math.random() * 150;
        const tz = (Math.random() - 0.5) * 240;
        this.launchFirework(-spanX, ty, tz, pattern);
        this.launchFirework(spanX, ty + (Math.random() - 0.5) * 40, tz, pattern);
      } else {
        const tx = (Math.random() - 0.5) * 720;
        const ty = 110 + Math.random() * 210;
        const tz = (Math.random() - 0.5) * 340;
        this.launchFirework(tx, ty, tz, pattern);
      }
    }, 420);
  }

  getFireworkPalette() {
    const palettes = this.currentTier === '10k'
      ? [
          [0xffffff, 0xbae6fd, 0x38bdf8, 0x00f5d4, 0xfbbf24],
          [0x00f5d4, 0x38bdf8, 0x818cf8, 0xe0f2fe],
          [0xfbbf24, 0xfef08a, 0xffffff, 0x38bdf8]
        ]
      : [
          [0xfbbf24, 0xf59e0b, 0xfb7185, 0xa855f7, 0xffffff],
          [0x00f5d4, 0xa855f7, 0xec4899, 0xfef08a],
          [0xfbbf24, 0xfef08a, 0xf43f5e, 0xffffff]
        ];
    return palettes[Math.floor(Math.random() * palettes.length)];
  }

  launchFirework(targetX, targetY, targetZ, pattern = null) {
    const startX = targetX + (Math.random() - 0.5) * 140;
    const startY = -420;
    const startZ = targetZ + (Math.random() - 0.5) * 100;
    const patterns = ['chrysanthemum', 'saturn', 'willow', 'cluster'];

    this.fireworkRockets.push({
      x: startX,
      y: startY,
      z: startZ,
      targetX,
      targetY,
      targetZ,
      speed: 17 + Math.random() * 5,
      palette: this.getFireworkPalette(),
      pattern: pattern || patterns[Math.floor(Math.random() * patterns.length)]
    });

    this.playRocketSound();
  }

  /**
   * 向烟花粒子池安全追加粒子 (带总量上限保护以维持 60FPS)
   */
  pushSpark(spark) {
    if (this.fireworkSparks.length >= 4600) return;
    this.fireworkSparks.push(spark);
  }

  explodeFirework(x, y, z, palette, pattern = 'chrysanthemum', isSubBurst = false) {
    const pickColor = () => palette[Math.floor(Math.random() * palette.length)];

    // 爆裂中心瞬态核心闪光粒子
    if (!isSubBurst) {
      for (let i = 0; i < 14; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(Math.random() * 2 - 1);
        const speed = 1.2 + Math.random() * 2.2;
        this.pushSpark({
          x, y, z,
          vx: speed * Math.sin(phi) * Math.cos(theta),
          vy: speed * Math.sin(phi) * Math.sin(theta),
          vz: speed * Math.cos(phi),
          gravity: 0.01,
          friction: 0.92,
          alpha: 1,
          decay: 0.045,
          colorHex: 0xffffff,
          isCore: true,
          twinkle: false,
          hasTrail: false
        });
      }
    }

    if (pattern === 'saturn') {
      // 3D 倾斜土星光环 + 中心星核
      const tiltX = (Math.random() - 0.5) * 1.1;
      const tiltZ = (Math.random() - 0.5) * 1.1;
      const cosX = Math.cos(tiltX), sinX = Math.sin(tiltX);
      const cosZ = Math.cos(tiltZ), sinZ = Math.sin(tiltZ);
      const ringColor = palette[0];
      const coreColor = palette[palette.length - 1];

      const ringCount = 64;
      for (let i = 0; i < ringCount; i++) {
        const angle = (i / ringCount) * Math.PI * 2;
        const speed = 7.2 + Math.random() * 1.1;
        const vx0 = Math.cos(angle) * speed;
        const vy0 = 0;
        const vz0 = Math.sin(angle) * speed;

        // 应用 3D 旋转矩阵
        const y1 = vy0 * cosX - vz0 * sinX;
        const z1 = vy0 * sinX + vz0 * cosX;
        const x2 = vx0 * cosZ - y1 * sinZ;
        const y2 = vx0 * sinZ + y1 * cosZ;

        this.pushSpark({
          x, y, z,
          vx: x2, vy: y2, vz: z1,
          gravity: 0.035,
          friction: 0.96,
          alpha: 1,
          decay: 0.014 + Math.random() * 0.008,
          colorHex: i % 4 === 0 ? 0xffffff : ringColor,
          isCore: true,
          twinkle: true,
          hasTrail: i % 2 === 0
        });
      }

      for (let i = 0; i < 45; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(Math.random() * 2 - 1);
        const speed = 2.0 + Math.random() * 3.5;
        this.pushSpark({
          x, y, z,
          vx: speed * Math.sin(phi) * Math.cos(theta),
          vy: speed * Math.sin(phi) * Math.sin(theta),
          vz: speed * Math.cos(phi),
          gravity: 0.04,
          friction: 0.955,
          alpha: 1,
          decay: 0.018 + Math.random() * 0.01,
          colorHex: coreColor,
          isCore: false,
          twinkle: true,
          hasTrail: false
        });
      }
    } else if (pattern === 'willow') {
      // 香槟金垂丝瀑布：低初速、长拖尾、缓慢优雅下坠
      const sparkCount = 95;
      for (let i = 0; i < sparkCount; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(Math.random() * 2 - 1);
        const speed = 2.6 + Math.random() * 4.8;
        this.pushSpark({
          x, y, z,
          vx: speed * Math.sin(phi) * Math.cos(theta),
          vy: speed * Math.sin(phi) * Math.sin(theta) + 1.2,
          vz: speed * Math.cos(phi),
          gravity: 0.075,
          friction: 0.975,
          alpha: 1,
          decay: 0.009 + Math.random() * 0.007,
          colorHex: i % 3 === 0 ? 0xfef08a : 0xfbbf24,
          isCore: i % 3 === 0,
          twinkle: true,
          hasTrail: i % 2 === 0
        });
      }
    } else {
      // 'chrysanthemum' 双层菊花 或 'cluster' 二次爆裂千轮菊
      const outerCount = isSubBurst ? 22 : 105;
      const innerColor = palette[0];
      const outerColor = palette[1 % palette.length];

      for (let i = 0; i < outerCount; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(Math.random() * 2 - 1);
        const isInnerLayer = !isSubBurst && i < 35;
        const speed = isSubBurst
          ? (2.2 + Math.random() * 3.2)
          : (isInnerLayer ? (2.5 + Math.random() * 3.2) : (5.5 + Math.random() * 5.2));

        const canSubBurst = !isSubBurst && pattern === 'cluster' && i >= 35 && i % 9 === 0;

        this.pushSpark({
          x, y, z,
          vx: speed * Math.sin(phi) * Math.cos(theta),
          vy: speed * Math.sin(phi) * Math.sin(theta),
          vz: speed * Math.cos(phi),
          gravity: isSubBurst ? 0.05 : 0.052,
          friction: 0.962,
          alpha: 1,
          decay: isSubBurst ? (0.024 + Math.random() * 0.012) : (0.011 + Math.random() * 0.01),
          colorHex: isInnerLayer ? innerColor : (i % 5 === 0 ? pickColor() : outerColor),
          isCore: !isSubBurst && (i % 3 === 0),
          twinkle: true,
          hasTrail: !isSubBurst && !isInnerLayer && (i % 2 === 0),
          subBurstDelay: canSubBurst ? (0.38 + Math.random() * 0.22) : 0,
          subBurstAge: 0,
          palette
        });
      }
    }

    if (!isSubBurst) {
      this.cameraShake = Math.max(this.cameraShake, 4.5);
      this.playExplosionSound();
    }
  }

  /**
   * 原生 Web Audio API 音频合成
   */
  initAudio() {
    if (!this.audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        this.audioCtx = new AudioContext();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
  }

  playCelebrationSound() {
    try {
      this.initAudio();
      if (!this.audioCtx) return;
      const ctx = this.audioCtx;
      const now = ctx.currentTime;
      for (let i = 0; i < 8; i++) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(320 + i * 90, now + i * 0.12);
        gain.gain.setValueAtTime(0.04, now + i * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.09);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.12);
        osc.stop(now + i * 0.12 + 0.1);
      }
    } catch (e) {}
  }

  playFanfareChord() {
    try {
      if (!this.audioCtx) return;
      const ctx = this.audioCtx;
      const now = ctx.currentTime;
      const freqs = [523.25, 659.25, 783.99, 1046.50];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.1);
        gain.gain.setValueAtTime(0, now + idx * 0.1);
        gain.gain.linearRampToValueAtTime(0.2, now + idx * 0.1 + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.1 + 1.6);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.1);
        osc.stop(now + idx * 0.1 + 1.8);
      });
    } catch (e) {}
  }

  playRocketSound() {
    try {
      if (!this.audioCtx) return;
      const ctx = this.audioCtx;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.32);
      gain.gain.setValueAtTime(0.03, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.35);
    } catch (e) {}
  }

  playExplosionSound() {
    try {
      if (!this.audioCtx) return;
      const ctx = this.audioCtx;
      const now = ctx.currentTime;
      const bufferSize = ctx.sampleRate * 0.45;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(750, now);
      filter.frequency.exponentialRampToValueAtTime(50, now + 0.4);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.42);
    } catch (e) {}
  }

  /**
   * Three.js 核心 60FPS 渲染大循环
   */
  renderLoop() {
    if (!this.isActive || !this.renderer) return;

    this.currentTime = (performance.now() - this.startTime) / 1000;
    const t = this.currentTime;

    // 阶段 3 自动触发器：2.5秒定格并震撼揭晓
    if (t >= 2.5 && !this.hasRevealedTitle) {
      this.triggerGrandReveal();
    }

    // 1. 更新 3D 星系粒子旋涡
    this.update3DGalaxy(t);

    // 2. 更新 3D 数字粒子 (滚入 + 3D 旋转翻转 + 镜头推拉)
    this.updateStagedDigitParticles(t);

    // 3. 更新 3D 冲击波环
    this.updateShockwave();

    // 4. 更新 3D 空间立体烟花
    this.updateFireworks();

    // 5. 更新 3D 飘落金箔
    this.updateConfetti();

    // 6. 执行 WebGL 渲染
    this.renderer.render(this.scene, this.camera);

    this.animFrameId = requestAnimationFrame(() => this.renderLoop());
  }

  /**
   * 更新 3D 星系粒子旋涡
   */
  update3DGalaxy(t) {
    if (!this.galaxyPoints || !this.galaxyData) return;

    const positions = this.galaxyPoints.geometry.attributes.position.array;
    const count = this.galaxyData.length;

    for (let i = 0; i < count; i++) {
      const p = this.galaxyData[i];
      const angle = p.baseAngle + p.spinSpeed * t * 0.7;
      const tubeAngle = p.tubeAngle + p.tubeSpeed * t;

      const R = p.majorRadius;
      const r = p.minorRadius * (1 + 0.12 * Math.sin(t * 1.8 + i * 0.1));

      // 环面 3D 参数方程
      positions[i * 3 + 0] = (R + r * Math.cos(tubeAngle)) * Math.cos(angle);
      positions[i * 3 + 1] = (R + r * Math.cos(tubeAngle)) * Math.sin(angle);
      positions[i * 3 + 2] = r * Math.sin(tubeAngle);
    }

    this.galaxyPoints.geometry.attributes.position.needsUpdate = !0;
    this.galaxyPoints.rotation.z += 0.0015;
  }

  /**
   * 更新 3D 剧情数字点阵与电影级摄像机推拉
   */
  updateStagedDigitParticles(t) {
    if (!this.digitMesh || !this.digitParticleData.length) return;

    const positions = this.digitMesh.geometry.attributes.position.array;
    const count = this.digitParticleData.length;

    let spinAngleY = 0;
    let spinAngleX = 0;
    let scaleVal = 1.0;

    if (t < 1.4) {
      // 【阶段 1】：数字从 0 滚入加进来 (0.0s - 1.4s)
      const progress = Math.min(1, t / 1.3);
      scaleVal = 0.82 + progress * 0.18;
      // 摄像机镜头缓缓推近
      this.camera.position.z = 740 - progress * 40;
    } else if (t >= 1.4 && t < 2.5) {
      // 【阶段 2】：整个数字在 3D 空间翻转 360 度 (1.4s - 2.5s)
      const spinProgress = (t - 1.4) / 1.1; // 0 -> 1

      // 围绕 Y 轴完成 360 度 (2*PI) 旋转翻转
      spinAngleY = Math.sin(spinProgress * Math.PI / 2) * Math.PI * 2;
      spinAngleX = Math.sin(spinProgress * Math.PI) * 0.35;

      // 摄像机特写推近到 Z=620，震撼感拉满！
      this.camera.position.z = 700 - Math.sin(spinProgress * Math.PI) * 90;
      scaleVal = 1.0 + Math.sin(spinProgress * Math.PI) * 0.18;
    } else {
      // 【阶段 3 & 4】：定格与微幅宏伟呼吸悬浮
      spinAngleY = 0;
      spinAngleX = 0;
      scaleVal = 1.0;
      this.camera.position.z = 710;
    }

    // 应用 3D 群组空间旋转
    this.digitGroup.rotation.y = spinAngleY;
    this.digitGroup.rotation.x = spinAngleX;
    this.digitGroup.scale.set(scaleVal, scaleVal, scaleVal);

    // 阶段 3 & 4：整组数字平滑悬浮呼吸，保证单个粒子坐标 100% 锁死定格，无任何独立抖动模糊与毛刺
    if (t >= 2.5) {
      this.digitGroup.position.y = Math.sin((t - 2.5) * 1.5) * 5;
      this.digitGroup.position.x = Math.cos((t - 2.5) * 1.1) * 2.5;
    } else {
      this.digitGroup.position.y = 0;
      this.digitGroup.position.x = 0;
    }

    // 电影级镜头微震动衰减
    if (this.cameraShake > 0.05) {
      this.camera.position.x = (Math.random() - 0.5) * this.cameraShake;
      this.camera.position.y = (Math.random() - 0.5) * this.cameraShake;
      this.cameraShake *= 0.86;
    } else {
      this.camera.position.x = 0;
      this.camera.position.y = 0;
      this.cameraShake = 0;
    }

    for (let i = 0; i < count; i++) {
      const p = this.digitParticleData[i];

      if (!p.isDispersing) {
        // 弹簧阻尼飞入与吸附
        const dx = p.tx - p.x;
        const dy = p.ty - p.y;
        const dz = p.tz - p.z;

        p.vx += dx * 0.095;
        p.vy += dy * 0.095;
        p.vz += dz * 0.095;

        p.vx *= 0.78;
        p.vy *= 0.78;
        p.vz *= 0.78;

        p.x += p.vx;
        p.y += p.vy;
        p.z += p.vz;

        // 彻底移除独立随机抖动，每个粒子精确定位在目标晶格上，字迹刀锋般锐利、清晰突出
        positions[i * 3 + 0] = p.x;
        positions[i * 3 + 1] = p.y;
        positions[i * 3 + 2] = p.z;
      } else {
        // 退出时的全空间爆散
        p.x += p.vx;
        p.y += p.vy;
        p.z += p.vz;
        p.vy -= 0.06; // 3D 重力下坠
        p.vx *= 0.98;
        p.vz *= 0.98;

        positions[i * 3 + 0] = p.x;
        positions[i * 3 + 1] = p.y;
        positions[i * 3 + 2] = p.z;
      }
    }

    this.digitMesh.geometry.attributes.position.needsUpdate = !0;
  }

  /**
   * 更新 3D 冲击波环
   */
  updateShockwave() {
    if (!this.shockwaveMesh || this.shockwaveMesh.material.opacity <= 0.01) return;

    this.shockwaveMesh.scale.x += 18;
    this.shockwaveMesh.scale.y += 18;
    this.shockwaveMesh.material.opacity *= 0.93;

    if (this.shockwaveMesh.material.opacity < 0.02) {
      this.shockwaveMesh.material.opacity = 0;
    }
  }

  /**
   * 更新 3D 空间立体烟花 (火箭尾迹 + 双层流光拖尾 + 二次爆裂 + 闪烁星屑)
   */
  updateFireworks() {
    // 1. 更新发射火箭并生成升空光束尾迹
    for (let i = this.fireworkRockets.length - 1; i >= 0; i--) {
      const r = this.fireworkRockets[i];
      const dx = r.targetX - r.x;
      const dy = r.targetY - r.y;
      const dz = r.targetZ - r.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

      if (dist < r.speed || r.y >= r.targetY) {
        this.explodeFirework(r.targetX, r.targetY, r.targetZ, r.palette, r.pattern, false);
        this.fireworkRockets.splice(i, 1);
        continue;
      }

      const nx = dx / dist;
      const ny = dy / dist;
      const nz = dz / dist;
      r.x += nx * r.speed;
      r.y += ny * r.speed;
      r.z += nz * r.speed;

      // 喷射火箭尾迹火花
      for (let k = 0; k < 2; k++) {
        this.pushSpark({
          x: r.x + (Math.random() - 0.5) * 3,
          y: r.y + (Math.random() - 0.5) * 3,
          z: r.z + (Math.random() - 0.5) * 3,
          vx: -nx * 1.8 + (Math.random() - 0.5) * 1.4,
          vy: -ny * 1.8 + (Math.random() - 0.5) * 1.4,
          vz: -nz * 1.8 + (Math.random() - 0.5) * 1.4,
          gravity: 0.02,
          friction: 0.92,
          alpha: 0.9,
          decay: 0.055 + Math.random() * 0.03,
          colorHex: k === 0 ? 0xffffff : r.palette[0],
          isCore: false,
          twinkle: false,
          hasTrail: false
        });
      }
    }

    // 2. 更新爆裂火花、动态拖尾与二次爆裂
    while (this.fireworkGroup.children.length > 0) {
      const obj = this.fireworkGroup.children[0];
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
      this.fireworkGroup.remove(obj);
    }

    const liveSparks = [];
    const newTrails = [];
    const frameDt = 1 / 60;

    for (let i = 0; i < this.fireworkSparks.length; i++) {
      const s = this.fireworkSparks[i];
      s.vx *= s.friction;
      s.vy *= s.friction;
      s.vz *= s.friction;
      s.vy -= s.gravity;

      s.x += s.vx;
      s.y += s.vy;
      s.z += s.vz;
      s.alpha -= s.decay;

      // 触发二次爆裂 (千轮菊)
      if (s.subBurstDelay > 0) {
        s.subBurstAge += frameDt;
        if (s.subBurstAge >= s.subBurstDelay) {
          s.subBurstDelay = 0;
          this.explodeFirework(s.x, s.y, s.z, s.palette, 'chrysanthemum', true);
        }
      }

      // 飞行流光残影
      if (s.hasTrail && s.alpha > 0.35 && Math.random() < 0.45 && this.fireworkSparks.length + newTrails.length < 4600) {
        newTrails.push({
          x: s.x,
          y: s.y,
          z: s.z,
          vx: s.vx * 0.15,
          vy: s.vy * 0.15,
          vz: s.vz * 0.15,
          gravity: 0.015,
          friction: 0.9,
          alpha: s.alpha * 0.65,
          decay: 0.045,
          colorHex: s.colorHex,
          isCore: false,
          twinkle: false,
          hasTrail: false
        });
      }

      if (s.alpha > 0.02) {
        liveSparks.push(s);
      }
    }

    for (let i = 0; i < newTrails.length; i++) {
      liveSparks.push(newTrails[i]);
    }
    this.fireworkSparks = liveSparks;

    // 3. 分两层渲染：高亮核心层(含升空火箭弹头) + 细腻流光拖尾层
    const coreList = [];
    const trailList = [];

    for (let i = 0; i < this.fireworkRockets.length; i++) {
      const r = this.fireworkRockets[i];
      coreList.push({ x: r.x, y: r.y, z: r.z, alpha: 1.0, colorHex: 0xffffff, twinkle: false });
    }
    for (let i = 0; i < liveSparks.length; i++) {
      const s = liveSparks[i];
      if (s.isCore) coreList.push(s);
      else trailList.push(s);
    }

    this.renderSparkBatch(coreList, 6.8);
    this.renderSparkBatch(trailList, 3.0);
  }

  /**
   * 批量构建并渲染一组烟花粒子
   */
  renderSparkBatch(list, pointSize) {
    if (!list.length) return;
    const count = list.length;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const colorV = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const s = list[i];
      positions[i * 3 + 0] = s.x;
      positions[i * 3 + 1] = s.y;
      positions[i * 3 + 2] = s.z;

      let brightness = s.alpha;
      if (s.twinkle && s.alpha < 0.65) {
        brightness *= 0.55 + 0.45 * Math.sin(this.currentTime * 28 + i * 1.7);
      }

      colorV.setHex(s.colorHex);
      colors[i * 3 + 0] = colorV.r * brightness;
      colors[i * 3 + 1] = colorV.g * brightness;
      colors[i * 3 + 2] = colorV.b * brightness;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: pointSize,
      map: this.getOrCreateParticleTexture(),
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false
    });

    const sparkPoints = new THREE.Points(geo, mat);
    this.fireworkGroup.add(sparkPoints);
  }

  /**
   * 更新 3D 金箔雪花
   */
  updateConfetti() {
    if (this.currentTime < 1.4) return;

    for (let i = 0; i < this.confettiData.length; i++) {
      const c = this.confettiData[i];
      const m = c.mesh;

      m.position.y += c.vy;
      m.position.x += c.vx + Math.sin(this.currentTime * 2 + i) * 0.8;
      m.rotation.x += c.rotX;
      m.rotation.y += c.rotY;
      m.rotation.z += c.rotZ;

      if (m.position.y < -380) {
        m.position.y = 350 + Math.random() * 80;
        m.position.x = (Math.random() - 0.5) * this.width * 0.9;
      }
    }
  }

  /**
   * 阶梯阈值计算：
   * 1. 阈值从 1w (10,000) 起步，低于 1w 不播放动画 (彻底移除 5,000 阈值)
   * 2. 达到或突破 1w、2w、3w、4w、5w 等 (每加 1w 播放一次)
   * 若店铺首次进入金额就是 5w (50,000)，则计算出的最高达成里程碑就是 50000，只播放一次 5w 的动画！
   */
  calculateHighestMilestone(val) {
    const num = Math.floor(Number(val) || 0);
    if (num < 10000) return 0;
    return Math.floor(num / 10000) * 10000;
  }

  /**
   * 自动数据阈值监听：
   * - 严格限制：仅在后端接口真实返回数据 (isRealApi === true) 且有效时才触发；
   * - 在本次会话中，初次加载计算出当前最高达成里程碑 (例如 5w)，仅播放这一个最高里程碑；
   * - 播放后记录到会话 (sessionStorage)；
   * - 后续轮询时，只有当金额再次突破新的 1w 台阶 (例如由 5w 涨到 6w) 时，才会再次播放对应的新里程碑；
   * - 若金额未跨过新的一万档，则绝不重复播放，除非新开会话。
   */
  checkMilestones(data) {
    // 严禁在非真实接口数据、离线状态或数据不完整时触发突破特效
    if (!data || !data.isRealApi) return;
    const sales = Number(data.amsTotalSales || 0);
    const targetMilestone = this.calculateHighestMilestone(sales);
    if (targetMilestone <= 0) return;

    const sessionKey = 'ams_last_celebrated_milestone';
    let lastCelebrated = 0;
    try {
      const stored = sessionStorage.getItem(sessionKey);
      if (stored !== null) {
        lastCelebrated = parseInt(stored, 10) || 0;
      }
    } catch (e) {
      lastCelebrated = this.lastProcessedMilestone || 0;
    }

    // 智能自愈修正：如果当前真实总金额远低于记录的档位（例如之前被本地测试数据或假数据污染），自动清空无效记录
    if (sales < lastCelebrated) {
      lastCelebrated = 0;
      try {
        sessionStorage.removeItem(sessionKey);
      } catch (e) {}
    }

    // 只有当达成的最高里程碑严格大于上次已播放过的里程碑时才触发
    if (targetMilestone > lastCelebrated) {
      try {
        sessionStorage.setItem(sessionKey, String(targetMilestone));
      } catch (e) {}
      this.lastProcessedMilestone = targetMilestone;

      // 启动突破特效
      this.launchSalesMilestone(sales, targetMilestone, data);
    }

    this.lastProcessedSales = sales;
  }

  /**
   * 按达成里程碑启动真 3D 突破大招
   */
  launchSalesMilestone(sales, milestone, data) {
    const isEn = window.i18n && window.i18n.currentLang === 'en';
    const milestoneNum = Number(milestone);
    const milestoneStr = '$' + milestoneNum.toLocaleString('en-US');
    const salesNum = Number(sales);
    const salesStr = '$' + salesNum.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const tier = '10k';

    this.launch({
      tier,
      targetNum: milestoneNum,
      amount: milestoneStr,
      title: isEn ? `AMS 2026 TOTAL REVENUE SURPASSED ${milestoneStr} USD!` : `AMS 2026 全店铺总销售额突破 ${milestoneStr} 美元！`,
      subtitle: isEn ? `Global Ops Real-Time Record · Current Total: ${salesStr} USD` : `全球电商作战中心实时战报 · 当前总营收 ${salesStr} USD`,
      stats: data
    });
  }
}

// 全局单例实例化
window.celebrationEngine = new MilestoneCelebrationEngine();

/**
 * 快捷全局 API
 */
window.celebrateMilestone = function(options) {
  if (window.celebrationEngine) {
    window.celebrationEngine.launch(options);
  }
};

window.closeMilestoneCelebration = function() {
  if (window.celebrationEngine) {
    window.celebrationEngine.close();
  }
};

/**
 * 演示触发器 (支持传入模拟金额，如 50000 演示 5w 突破，或不传参自动取当前最高达成里程碑)
 */
window.triggerMilestoneFx = function(targetAmount = null) {
  if (!window.celebrationEngine) return;

  const data = window.dataService ? window.dataService.getData() : null;
  const sales = data ? Number(data.amsTotalSales || 0) : 50000;

  if (!targetAmount) {
    const milestone = window.celebrationEngine.calculateHighestMilestone(sales) || 50000;
    window.celebrationEngine.launchSalesMilestone(sales, milestone, data);
    return;
  }

  const num = parseInt(String(targetAmount).replace(/[^0-9]/g, ''), 10) || 50000;
  window.celebrationEngine.launchSalesMilestone(sales, num, data);
};
