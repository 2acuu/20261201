// 宣告全域變數，用於儲存 Three.js 的場景、攝影機、渲染器與移動物件陣列
let scene, camera, renderer; // 場景、透視攝影機、WebGL 渲染器
let viewSize = 24; // 控制縮放視野的基準變數（配合擴充為 6 塊平台略微拉遠視野）
let yawAngle = Math.PI / 4; // 水平旋轉角度（預設約 45 度，從右前方偏右側斜視）
let pitchAngle = 0.72; // 垂直仰角弧度（約 41 度，保持穩定斜俯視視角）
let walkers = []; // 儲存所有走路路人的陣列
let cyclists = []; // 儲存所有騎腳踏車路人的陣列

// 宣告日夜模式切換、路燈與夜晚星空/月亮所需的變數
let isNightMode = false; // 記錄目前是否處於夜晚模式（預設為白天 false）
let hemiLight, dirLight, waterMesh; // 儲存半球光、太陽光與水面網格以便動態調整顏色與亮度
let streetLampLights = []; // 儲存所有路燈的點光源與燈泡材質以便日夜切換亮度
let nightStars = []; // 儲存夜晚模式中漂浮的星星物件與動畫參數
let moonGroup = null; // 儲存夜晚模式中顯示的月亮群組

// 宣告新增主題平台動態物件陣列（溫泉蒸氣、遊樂場蹺蹺板與公園小寵物）
let steamParticles = []; // 儲存溫泉泡湯池上升的蒸氣球體
let seesawPlank = null; // 儲存兒童遊樂場蹺蹺板木板以便上下搖擺
let parkPets = []; // 儲存寵物公園內自由奔跑搖尾巴的小寵物

// 宣告玩家可控制角色與外觀/配件/顏色選項清單
let playerAgent = null; // 儲存玩家角色物件、關節群組、寵物與動作狀態
const shirtPalette = [0xff6b6b, 0x4ecdc4, 0xffbe0b, 0x457b9d, 0xb784a7, 0x2a9d8f]; // 可切換上衣色盤
const hairPalette = [0x3d2b1f, 0x1e1e24, 0x8d5524, 0xd4a373, 0x6c5ce7]; // 可切換髮色色盤
const hatPalette = [0xffb703, 0xe63946, 0x2a9d8f, 0xf1faee, 0x8338ec]; // 可切換帽子色盤
const bagPalette = [0x6c5ce7, 0x457b9d, 0xf4a261, 0x2a9d8f, 0xe63946]; // 可切換圓形背包色盤
const petPalette = [0xf4a261, 0xffffff, 0x8d5524, 0xd8bfd8, 0x3a3a3a]; // 可切換寵物毛色色盤
let shirtIdx = 0; // 目前上衣顏色索引
let hairIdx = 0; // 目前頭髮顏色索引
let hatIdx = 0; // 目前帽子顏色索引
let bagIdx = 0; // 目前圓形背包顏色索引
let petIdx = 0; // 目前寵物毛色索引

// 建立膠囊幾何體的相容輔助函式（優先使用 CapsuleGeometry，舊版則以圓柱與球體組裝）
function createCapsuleGeometry(radius, length, capSegments = 8, radialSegments = 12) { // 參數：半徑、柱身長度、端點分段、圓周分段
  if (typeof THREE.CapsuleGeometry === 'function') { // 檢查目前 Three.js 版本是否內建 CapsuleGeometry
    return new THREE.CapsuleGeometry(radius, length, capSegments, radialSegments); // 直接回傳原生膠囊幾何體
  } // 結束原生類別檢查
  const group = new THREE.Group(); // 若為舊版 Three.js，建立群組模擬膠囊外觀
  const matDummy = new THREE.MeshBasicMaterial(); // 建立暫用材質
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, radialSegments), matDummy); // 中央圓柱段
  const topCap = new THREE.Mesh(new THREE.SphereGeometry(radius, radialSegments, capSegments), matDummy); // 上端半球
  topCap.position.y = length / 2; // 將上端球體移至圓柱頂端
  const botCap = new THREE.Mesh(new THREE.SphereGeometry(radius, radialSegments, capSegments), matDummy); // 下端半球
  botCap.position.y = -length / 2; // 將下端球體移至圓柱底端
  group.add(cyl, topCap, botCap); // 組合三段幾何體
  return group; // 回傳組合群組
} // 結束 createCapsuleGeometry 函式

// 將幾何體或相容膠囊群組轉為可加入場景的網格或群組物件
function makeCapsulePart(radius, length, material) { // 參數：膠囊半徑、中間長度、材質
  const geoOrGroup = createCapsuleGeometry(radius, length, 8, 12); // 建立膠囊幾何體或群組
  if (geoOrGroup instanceof THREE.Group) { // 若為相容群組
    geoOrGroup.traverse((child) => { // 走訪群組內所有子網格
      if (child.isMesh) { // 確認為網格物件
        child.material = material; // 套用目標材質
        child.castShadow = true; // 開啟投射陰影
        child.receiveShadow = true; // 開啟接收陰影
      } // 結束網格判斷
    }); // 結束走訪
    return geoOrGroup; // 回傳組裝後的膠囊群組
  } // 結束群組分支
  const mesh = new THREE.Mesh(geoOrGroup, material); // 使用原生 CapsuleGeometry 建立 Mesh
  mesh.castShadow = true; // 開啟投射陰影
  mesh.receiveShadow = true; // 開啟接收陰影
  return mesh; // 回傳膠囊 Mesh
} // 結束 makeCapsulePart 函式

// 建立黃黑斜條紋 Canvas 貼圖的函式
function createHazardTexture() { // 定義產生警告斜條紋貼圖的函式
  const canvas = document.createElement('canvas'); // 建立一個隱藏的 HTML5 畫布元素
  canvas.width = 128; // 設定畫布寬度為 128 像素
  canvas.height = 128; // 設定畫布高度為 128 像素
  const ctx = canvas.getContext('2d'); // 取得 2D 繪圖環境

  ctx.fillStyle = '#FFD700'; // 設定底色為亮黃色
  ctx.fillRect(0, 0, 128, 128); // 將整張畫布填滿亮黃色

  ctx.fillStyle = '#222222'; // 設定斜條紋顏色為深炭黑色
  for (let i = -128; i < 256; i += 32) { // 使用迴圈每隔 32 像素繪製一條斜線
    ctx.beginPath(); // 開始新的繪圖路徑
    ctx.moveTo(i, 0); // 移動到上方起點
    ctx.lineTo(i + 16, 0); // 往右畫 16 像素寬度
    ctx.lineTo(i - 112, 128); // 往左下方斜切到底部
    ctx.lineTo(i - 128, 128); // 往左畫 16 像素寬度
    ctx.closePath(); // 封閉四邊形路徑
    ctx.fill(); // 填滿深炭黑色斜條紋
  } // 結束斜條紋繪製迴圈

  const texture = new THREE.CanvasTexture(canvas); // 將畫布轉換為 Three.js 貼圖物件
  texture.wrapS = THREE.RepeatWrapping; // 設定水平方向為重複平鋪模式
  texture.wrapT = THREE.RepeatWrapping; // 設定垂直方向為重複平鋪模式
  texture.repeat.set(6, 1); // 設定水平重複 6 次、垂直重複 1 次
  return texture; // 回傳製作完成的黃黑斜條紋貼圖
} // 結束 createHazardTexture 函式

// 初始化 Three.js 3D 場景的主函式
function initThreeScene(p5Canvas) { // 接收 p5.js 畫布並建立 3D 世界
  scene = new THREE.Scene(); // 建立新的 Three.js 場景物件
  scene.background = new THREE.Color(0xdaf0ff); // 設定背景為清新的淡天空藍
  scene.fog = new THREE.FogExp2(0xdaf0ff, 0.01); // 加入淡藍色指數霧氣增加景深感

  const aspect = window.innerWidth / window.innerHeight; // 計算目前視窗的長寬比
  camera = new THREE.PerspectiveCamera(40, aspect, 0.1, 1000); // 建立視角 40 度的透視攝影機
  updateCameraPosition(); // 根據初始 viewSize 與旋轉角度設定攝影機位置

  renderer = new THREE.WebGLRenderer({ canvas: p5Canvas.elt, antialias: true }); // 綁定 p5 畫布並開啟反鋸齒
  renderer.setSize(window.innerWidth, window.innerHeight); // 設定渲染器尺寸為全螢幕
  renderer.setPixelRatio(window.devicePixelRatio); // 配合高解析度螢幕設定像素比
  renderer.shadowMap.enabled = true; // 啟用陰影貼圖功能
  renderer.shadowMap.type = THREE.PCFSoftShadowMap; // 設定為柔和邊緣陰影模式

  setupLights(); // 呼叫函式建立環境光與太陽光
  buildEnvironment(); // 呼叫函式建立水面、6 塊方形平台與黃色欄杆橋樑
  populateProps(); // 呼叫函式在原有平台上放置低多邊形樹、長椅與發光路燈
  buildPetParkZone(-7, 7); // 建立左前方「寵物公園」主題平台設施
  buildHotSpringZone(19, -6); // 建立右後方「溫泉泡湯池」主題平台設施
  buildPlaygroundZone(19, 7); // 建立右前方「兒童遊樂場」主題平台設施
  createMovingAgents(); // 呼叫函式建立移動的路人與單車騎士
  createPlayerCharacter(); // 呼叫函式建立玩家可控制角色
  createNightSkyElements(); // 呼叫函式建立夜晚模式使用的漂浮星星與月亮
  applyDayNightTheme(); // 依據初始模式套用對應的白天或夜晚光照與顯示狀態
} // 結束 initThreeScene 函式

// 建立夜晚模式漂浮星星與月亮的函式
function createNightSkyElements() { // 建立低多邊形星星與月亮物件
  moonGroup = new THREE.Group(); // 建立月亮群組方便統一控制位置與可見度
  const moonMat = new THREE.MeshStandardMaterial({ // 建立月亮自發光材質
    color: 0xfff8dc, // 柔和象牙乳白顏色
    emissive: 0xffe699, // 淡暖金自發光色調
    emissiveIntensity: 1.5, // 適度發光讓月亮在夜空清晰柔和
    flatShading: true // 維持低多邊形稜角風格
  }); // 結束月亮材質設定
  const moonMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(1.55, 1), moonMat); // 建立低多邊形月亮球體
  moonGroup.add(moonMesh); // 將月亮加入群組
  moonGroup.position.set(-14, 16, -18); // 將月亮放置在左後方高空位置
  moonGroup.visible = false; // 預設白天模式先隱藏月亮
  scene.add(moonGroup); // 將月亮群組加入場景

  const starColors = [0xffffff, 0xfff3b0, 0xd8bfd8, 0xbfefff]; // 定義星光白、暖黃、淡紫與淡藍星色
  for (let i = 0; i < 48; i++) { // 建立 48 顆漂浮星星增添夜空層次
    const starColor = starColors[i % starColors.length]; // 輪流選用星辰顏色
    const starMat = new THREE.MeshStandardMaterial({ // 建立每顆星星的自發光材質
      color: starColor, // 設定星星本體顏色
      emissive: starColor, // 設定同色系自發光
      emissiveIntensity: 1.4, // 設定初始自發光強度
      flatShading: true // 維持低多邊形風格
    }); // 結束星星材質設定
    const starRadius = 0.09 + (i % 4) * 0.035; // 讓星星大小略有變化
    const starMesh = new THREE.Mesh(new THREE.OctahedronGeometry(starRadius, 0), starMat); // 使用八面體作為低多邊形星星

    const angle = (i / 48) * Math.PI * 2; // 環繞場景分布的角度
    const radius = 10 + ((i * 7) % 20); // 距離場景中心的半徑
    const baseX = 5 + Math.cos(angle) * radius; // 計算星星基準 X 座標
    const baseY = 2.4 + ((i * 13) % 95) * 0.1; // 設定星星漂浮高度
    const baseZ = Math.sin(angle) * radius; // 計算星星基準 Z 座標

    starMesh.position.set(baseX, baseY, baseZ); // 設定星星初始位置
    starMesh.visible = false; // 預設白天模式先隱藏星星
    scene.add(starMesh); // 將星星加入場景

    nightStars.push({ // 將星星與漂浮參數存入陣列
      mesh: starMesh, // 星星網格物件
      baseX, // 基準 X 座標
      baseY, // 基準 Y 高度
      baseZ, // 基準 Z 座標
      floatSpeed: 0.7 + (i % 5) * 0.22, // 每顆星星各自的漂浮速度
      floatAmp: 0.25 + (i % 3) * 0.15, // 垂直漂浮振幅
      orbitRadius: 0.35 + (i % 4) * 0.18, // 水平緩慢漂移半徑
      phase: i * 0.65 // 錯開相位讓漂浮動作自然不整齊
    }); // 結束星星資料推入
  } // 結束星星建立迴圈
} // 結束 createNightSkyElements 函式

// 切換白天與夜晚模式的公開函式
function toggleDayNightMode() { // 反轉日夜狀態並更新場景光影與星空
  isNightMode = !isNightMode; // 將白天切換為夜晚，或將夜晚切換為白天
  applyDayNightTheme(); // 套用新的日夜光影設定
  if (typeof syncControlPanelUI === 'function') syncControlPanelUI(); // 同步更新操作面板按鈕文字
} // 結束 toggleDayNightMode 函式

// 依據 isNightMode 更新天空、霧氣、環境光、太陽光、路燈與星空/月亮的函式
function applyDayNightTheme() { // 統一管理白天與夜晚的光照氛圍
  if (isNightMode) { // 若目前切換為夜晚模式
    scene.background.setHex(0x0b162c); // 將天空背景改為靜謐的深藍夜空
    scene.fog.color.setHex(0x0b162c); // 同步將遠景霧氣改為深藍夜色
    hemiLight.color.setHex(0x3a5a8c); // 將天空環境光調為冷調夜藍色
    hemiLight.groundColor.setHex(0x0a1120); // 將地面反射光調暗
    hemiLight.intensity = 0.28; // 大幅降低環境光強度以凸顯路燈照明
    dirLight.color.setHex(0x8ab4f8); // 將平行光改為清冷的淡藍月光
    dirLight.intensity = 0.22; // 調降月光強度讓整體環境暗下來
    waterMesh.material.color.setHex(0x1b3b5c); // 將水面顏色加深為夜藍水色

    if (moonGroup) moonGroup.visible = true; // 夜晚模式顯示月亮
    nightStars.forEach((s) => { s.mesh.visible = true; }); // 夜晚模式顯示所有漂浮星星

    streetLampLights.forEach((item) => { // 逐一強化每盞路燈在夜晚的發光效果
      item.pointLight.intensity = 3.6; // 大幅提高暖黃點光源亮度讓光暈更明顯
      item.pointLight.distance = 13; // 擴大路燈光線照射範圍
      item.bulbMat.emissiveIntensity = 3.2; // 增強燈泡本體的暖黃自發光亮度
    }); // 結束夜晚路燈設定迴圈
  } else { // 若目前切換為白天模式
    scene.background.setHex(0xdaf0ff); // 恢復清新的淡天空藍背景
    scene.fog.color.setHex(0xdaf0ff); // 恢復淡藍色遠景霧氣
    hemiLight.color.setHex(0xffffff); // 恢復明亮白色天空環境光
    hemiLight.groundColor.setHex(0x99ccff); // 恢復淡藍水面反射光
    hemiLight.intensity = 0.72; // 恢復白天充足的環境光亮度
    dirLight.color.setHex(0xfff6e5); // 恢復溫暖色調的太陽光
    dirLight.intensity = 0.82; // 恢復白天柔和太陽光強度
    waterMesh.material.color.setHex(0x89cff0); // 恢復清澈淡藍色水面

    if (moonGroup) moonGroup.visible = false; // 白天模式隱藏月亮
    nightStars.forEach((s) => { s.mesh.visible = false; }); // 白天模式隱藏漂浮星星

    streetLampLights.forEach((item) => { // 調降路燈在白天的發光強度維持自然感
      item.pointLight.intensity = 0.6; // 白天僅保留微弱暖光
      item.pointLight.distance = 6; // 縮小白天照明半徑
      item.bulbMat.emissiveIntensity = 1.1; // 保持燈泡微微亮起的裝飾效果
    }); // 結束白天路燈設定迴圈
  } // 結束日夜判斷
} // 結束 applyDayNightTheme 函式

// 更新夜晚漂浮星星與月亮動畫的函式
function updateNightSkyElements(time) { // 參數：累計時間（秒）
  if (!isNightMode) return; // 非夜晚模式時略過星空與月亮動畫更新

  if (moonGroup) { // 若月亮群組已建立
    moonGroup.position.y = 16 + Math.sin(time * 0.8) * 0.35; // 讓月亮在夜空中緩慢上下微幅浮動
    moonGroup.rotation.y = time * 0.08; // 讓低多邊形月亮緩慢自轉
  } // 結束月亮動畫更新

  nightStars.forEach((s) => { // 逐一更新每顆漂浮星星的位置與閃爍亮度
    const t = time * s.floatSpeed + s.phase; // 計算該星星專屬的時間相位
    s.mesh.position.x = s.baseX + Math.cos(t * 0.7) * s.orbitRadius; // 水平緩慢漂移 X 座標
    s.mesh.position.y = s.baseY + Math.sin(t) * s.floatAmp; // 垂直輕柔上下漂浮 Y 座標
    s.mesh.position.z = s.baseZ + Math.sin(t * 0.7) * s.orbitRadius; // 水平緩慢漂移 Z 座標
    s.mesh.rotation.y += 0.015; // 星星緩慢旋轉增加立體感
    s.mesh.rotation.x += 0.01; // 星星微幅傾斜旋轉
    s.mesh.material.emissiveIntensity = 1.1 + Math.sin(t * 2.2) * 0.55; // 讓星星呈現柔和閃爍感
  }); // 結束星星動畫迴圈
} // 結束 updateNightSkyElements 函式

// 根據 viewSize、yawAngle 與 pitchAngle 更新穩定攝影機位置的函式
function updateCameraPosition() { // 使用球面座標計算攝影機位置，保持畫面穩定
  const radius = viewSize * 1.8; // 依據 viewSize 計算攝影機與注視點的距離
  const horizDist = Math.cos(pitchAngle) * radius; // 計算水平投影半徑
  const targetX = 5; // 將注視中心調整至 6 塊平台的幾何中心 X
  const targetZ = 0.5; // 將注視中心調整至 6 塊平台的幾何中心 Z
  const camX = targetX + Math.sin(yawAngle) * horizDist; // 計算攝影機 X 座標
  const camY = Math.sin(pitchAngle) * radius; // 計算攝影機 Y 高度座標
  const camZ = targetZ + Math.cos(yawAngle) * horizDist; // 計算攝影機 Z 座標

  camera.position.set(camX, camY, camZ); // 更新攝影機位置
  camera.up.set(0, 1, 0); // 鎖定世界上方為 +Y，防止視角旋轉時畫面傾斜或翻轉
  camera.lookAt(targetX, 0, targetZ); // 始終讓攝影機平穩注視整體平台中心
} // 結束 updateCameraPosition 函式

// 調整視角旋轉角度的函式（由 sketch.js 拖曳事件呼叫）
function rotateCameraView(deltaYaw, deltaPitch) { // 參數：水平增量、垂直增量
  yawAngle += deltaYaw; // 累加水平旋轉角度
  pitchAngle = Math.max(0.25, Math.min(1.25, pitchAngle + deltaPitch)); // 限制仰角在 0.25 到 1.25 弧度之間避免過低或垂直翻轉
  updateCameraPosition(); // 立即更新攝影機座標
} // 結束 rotateCameraView 函式

// 建立場景燈光系統的函式
function setupLights() { // 設定柔和均勻的光照與陰影
  hemiLight = new THREE.HemisphereLight(0xffffff, 0x99ccff, 0.72); // 建立天空與水面的半球環境光並存入全域變數
  hemiLight.position.set(5, 35, 0); // 將半球光放置在場景正上方
  scene.add(hemiLight); // 將半球光加入場景中

  dirLight = new THREE.DirectionalLight(0xfff6e5, 0.82); // 建立溫暖色調的平行太陽光並存入全域變數
  dirLight.position.set(22, 32, 18); // 設定太陽位於右上方高處
  dirLight.castShadow = true; // 允許此光源投射陰影
  dirLight.shadow.mapSize.width = 2048; // 設定陰影貼圖解析度寬度為 2048
  dirLight.shadow.mapSize.height = 2048; // 設定陰影貼圖解析度高度為 2048
  const d = 32; // 擴大陰影攝影機涵蓋半徑以完整覆蓋 6 塊方形平台
  dirLight.shadow.camera.left = -d; // 設定陰影投射左邊界
  dirLight.shadow.camera.right = d; // 設定陰影投射右邊界
  dirLight.shadow.camera.top = d; // 設定陰影投射上邊界
  dirLight.shadow.camera.bottom = -d; // 設定陰影投射下邊界
  dirLight.shadow.bias = -0.0005; // 微調陰影偏移避免表面產生條紋瑕疵
  scene.add(dirLight); // 將平行太陽光加入場景中
} // 結束 setupLights 函式

// 建立淡藍色水面、6 塊方形平台與連接橋樑的函式
function buildEnvironment() { // 建構基礎地形與建築結構
  const waterGeo = new THREE.PlaneGeometry(240, 240); // 建立 240x240 的大型平面幾何體作為水面
  const waterMat = new THREE.MeshStandardMaterial({ // 建立水面的標準物理材質
    color: 0x89cff0, // 設定為柔和的淡藍色
    roughness: 0.22, // 給予低粗糙度讓夜晚路燈能倒映出微弱水面反光
    metalness: 0.15 // 給予些許金屬質感增加光澤
  }); // 結束水面材質設定
  waterMesh = new THREE.Mesh(waterGeo, waterMat); // 組合水面幾何體與材質並存入全域變數
  waterMesh.rotation.x = -Math.PI / 2; // 將平面旋轉 90 度使其水平躺平
  waterMesh.position.y = -0.6; // 將水面高度設在平台底部下方
  waterMesh.receiveShadow = true; // 允許水面接收上方物體的陰影
  scene.add(waterMesh); // 將水面加入場景

  const hazardTex = createHazardTexture(); // 呼叫函式取得黃黑斜條紋貼圖
  const topMat = new THREE.MeshStandardMaterial({ color: 0xf6f2e1, roughness: 0.85 }); // 平台頂面使用暖象牙白材質
  const sideMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.6 }); // 平台側面使用黃黑斜條紋材質
  const bottomMat = new THREE.MeshStandardMaterial({ color: 0x555555 }); // 平台底面使用深灰色材質

  // 定義多面材質陣列順序：[右側面, 左側面, 頂面, 底面, 前側面, 後側面]
  const platformMaterials = [sideMat, sideMat, topMat, bottomMat, sideMat, sideMat]; // 組合各面材質

  // 定義 6 塊方形平台的中心座標與尺寸（原有 3 塊 + 新增 3 塊主題平台）
  const platforms = [ // 平台設定陣列
    { x: -7, z: -6, w: 9, d: 9 }, // 平台 1（左後方）
    { x: 6, z: -6, w: 9, d: 9 }, // 平台 2（中後方）
    { x: 6, z: 7, w: 9, d: 9 }, // 平台 3（中前方）
    { x: -7, z: 7, w: 9, d: 9 }, // 平台 4（左前方：寵物公園）
    { x: 19, z: -6, w: 9, d: 9 }, // 平台 5（右後方：溫泉泡湯池）
    { x: 19, z: 7, w: 9, d: 9 } // 平台 6（右前方：兒童遊樂場）
  ]; // 結束平台座標陣列

  platforms.forEach((p) => { // 逐一建立這 6 塊方形平台
    const geo = new THREE.BoxGeometry(p.w, 1.2, p.d); // 建立高度為 1.2 的方塊幾何體
    const mesh = new THREE.Mesh(geo, platformMaterials); // 套用頂面象牙白與側面黃黑條紋材質
    mesh.position.set(p.x, 0, p.z); // 設定平台中心座標（頂面高度為 y = 0.6）
    mesh.castShadow = true; // 允許平台向水面投射陰影
    mesh.receiveShadow = true; // 允許平台表面接收樹與路人的陰影
    scene.add(mesh); // 將平台加入場景
  }); // 結束平台建立迴圈

  // 原有兩座連接橋樑
  createBridge(-0.5, -6, 4, 2.6, true); // 連接平台 1 與平台 2 的水平橋樑
  createBridge(6, 0.5, 2.6, 4, false); // 連接平台 2 與平台 3 的垂直橋樑

  // 新增四座連接橋樑將「寵物公園」、「溫泉泡湯池」、「兒童遊樂場」全面連通
  createBridge(-7, 0.5, 2.6, 4, false); // 連接平台 1 與平台 4（寵物公園）的垂直橋樑
  createBridge(12.5, -6, 4, 2.6, true); // 連接平台 2 與平台 5（溫泉泡湯池）的水平橋樑
  createBridge(12.5, 7, 4, 2.6, true); // 連接平台 3 與平台 6（兒童遊樂場）的水平橋樑
  createBridge(19, 0.5, 2.6, 4, false); // 連接平台 5（溫泉泡湯池）與平台 6（兒童遊樂場）的垂直橋樑
} // 結束 buildEnvironment 函式

// 建立附有黃色欄杆的連接橋樑函式
function createBridge(x, z, width, depth, isHorizontal) { // 參數：中心座標、寬深、是否為水平方向
  const bridgeGroup = new THREE.Group(); // 建立群組收納橋面與欄杆
  bridgeGroup.position.set(x, 0.55, z); // 將橋面高度對齊平台頂面（y = 0.6 左右）

  const deckGeo = new THREE.BoxGeometry(width, 0.15, depth); // 建立橋板幾何體
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xd9c5a0, roughness: 0.8 }); // 設定木質淺棕色橋板材質
  const deck = new THREE.Mesh(deckGeo, deckMat); // 建立橋板網格物件
  deck.castShadow = true; // 橋板投射陰影
  deck.receiveShadow = true; // 橋板接收陰影
  bridgeGroup.add(deck); // 將橋板加入橋樑群組

  const railMat = new THREE.MeshStandardMaterial({ color: 0xffcc00, roughness: 0.4 }); // 設定亮黃色欄杆材質

  if (isHorizontal) { // 若為左右連接的水平橋樑
    [-depth / 2 + 0.12, depth / 2 - 0.12].forEach((offsetZ) => { // 在橋的前後兩側建立欄杆
      const bar = new THREE.Mesh(new THREE.BoxGeometry(width, 0.1, 0.1), railMat); // 建立橫向扶手方塊
      bar.position.set(0, 0.55, offsetZ); // 設定橫向扶手高度與前後偏移
      bar.castShadow = true; // 扶手投射陰影
      bridgeGroup.add(bar); // 將扶手加入橋樑群組

      [-width / 2 + 0.2, 0, width / 2 - 0.2].forEach((postX) => { // 建立左、中、右三根直立欄杆柱
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.55, 8), railMat); // 建立細圓柱
        post.position.set(postX, 0.28, offsetZ); // 設定柱子位置
        post.castShadow = true; // 柱子投射陰影
        bridgeGroup.add(post); // 將柱子加入橋樑群組
      }); // 結束柱子迴圈
    }); // 結束前後兩側欄杆迴圈
  } else { // 若為前後連接的垂直橋樑
    [-width / 2 + 0.12, width / 2 - 0.12].forEach((offsetX) => { // 在橋的左右兩側建立欄杆
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, depth), railMat); // 建立縱向扶手方塊
      bar.position.set(offsetX, 0.55, 0); // 設定縱向扶手高度與左右偏移
      bar.castShadow = true; // 扶手投射陰影
      bridgeGroup.add(bar); // 將扶手加入橋樑群組

      [-depth / 2 + 0.2, 0, depth / 2 - 0.2].forEach((postZ) => { // 建立前、中、後三根直立欄杆柱
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.55, 8), railMat); // 建立細圓柱
        post.position.set(offsetX, 0.28, postZ); // 設定柱子位置
        post.castShadow = true; // 柱子投射陰影
        bridgeGroup.add(post); // 將柱子加入橋樑群組
      }); // 結束柱子迴圈
    }); // 結束左右兩側欄杆迴圈
  } // 結束方向判斷

  scene.add(bridgeGroup); // 將整座橋樑加入場景中
} // 結束 createBridge 函式

// 建立主題平台 4：「寵物公園」的函式（草皮、跳圈拱門、訓練坡道、柵欄與奔跑寵物）
function buildPetParkZone(cx, cz) { // 參數：寵物公園平台中心座標
  const zoneGroup = new THREE.Group(); // 建立寵物公園群組
  zoneGroup.position.set(cx, 0.6, cz); // 定位於平台頂面

  const grassGeo = new THREE.BoxGeometry(7.2, 0.05, 7.2); // 建立大型草皮平面方塊
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x7bc96f, roughness: 0.9 }); // 柔和草綠色材質
  const grass = new THREE.Mesh(grassGeo, grassMat); // 建立草皮網格
  grass.position.y = 0.025; // 貼齊平台頂面
  grass.receiveShadow = true; // 接收陰影
  zoneGroup.add(grass); // 加入草皮

  const hoopMat = new THREE.MeshStandardMaterial({ color: 0xff6b6b, roughness: 0.45 }); // 亮珊瑚紅圓環材質
  const standMat = new THREE.MeshStandardMaterial({ color: 0x3a404a, roughness: 0.6 }); // 深灰支架材質
  const torus = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 10, 20), hoopMat); // 建立跳圈圓環
  torus.position.set(-1.6, 0.62, -0.5); // 設置在公園左側
  torus.castShadow = true; // 圓環投射陰影
  zoneGroup.add(torus); // 加入圓環

  [-2.02, -1.18].forEach((sx) => { // 跳圈左右兩根支柱
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.65, 8), standMat); // 細圓柱支架
    post.position.set(sx, 0.325, -0.5); // 定位支架
    post.castShadow = true; // 投射陰影
    zoneGroup.add(post); // 加入支架
  }); // 結束跳圈支架迴圈

  const stepColors = [0xffbe0b, 0x4ecdc4, 0xb784a7]; // 黃、青、紫三階跳台顏色
  stepColors.forEach((col, idx) => { // 逐層建立階梯跳台
    const h = 0.22 * (idx + 1); // 逐階增高
    const stepBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, h, 0.75),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 })
    ); // 建立方塊跳台
    stepBox.position.set(1.5 + idx * 0.78, h / 2 + 0.04, -1.6); // 依序排列
    stepBox.castShadow = true; // 投射陰影
    stepBox.receiveShadow = true; // 接收陰影
    zoneGroup.add(stepBox); // 加入跳台
  }); // 結束跳台迴圈

  const fenceMat = new THREE.MeshStandardMaterial({ color: 0xd4a373, flatShading: true }); // 暖木色柵欄材質
  [-3.4, -2.2, 2.2, 3.4].forEach((fx) => { // 北側左右兩段柵欄柱（中間留出橋樑入口）
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 0.12), fenceMat); // 柵欄柱
    post.position.set(fx, 0.225, -3.5); // 放置北緣
    post.castShadow = true; // 投射陰影
    zoneGroup.add(post); // 加入柵欄柱
  }); // 結束北側柵欄迴圈

  createLowPolyTree(cx - 2.8, cz + 2.6, true); // 公園左下角紫色樹
  createLowPolyTree(cx + 2.9, cz + 2.5, false); // 公園右下角綠色樹
  createBench(cx, cz + 2.9, Math.PI); // 公園南側面向園區的長椅
  createStreetLamp(cx - 3.1, cz - 2.8); // 公園橋口路燈

  scene.add(zoneGroup); // 將寵物公園加入場景

  const petConfigs = [
    { color: 0xf4a261, offsetX: -0.5, offsetZ: 0.6, radius: 1.3, speed: 1.4, phase: 0 }, // 橘毛小狗
    { color: 0xffffff, offsetX: 0.8, offsetZ: 0.2, radius: 1.1, speed: 1.8, phase: 2.1 } // 白毛小狗
  ]; // 結束公園寵物設定
  petConfigs.forEach((cfg) => { // 逐一建立公園小寵物
    const pet = buildDetailedPet(cfg.color); // 使用含四肢關節與尾巴的寵物函式
    pet.position.set(cx + cfg.offsetX, 0.65, cz + cfg.offsetZ); // 設定初始位置
    scene.add(pet); // 加入場景
    parkPets.push({ // 存入陣列以便每幀奔跑與搖尾巴
      mesh: pet, // 寵物群組
      centerX: cx + cfg.offsetX, // 繞圈中心 X
      centerZ: cz + cfg.offsetZ, // 繞圈中心 Z
      radius: cfg.radius, // 繞圈半徑
      speed: cfg.speed, // 繞圈速度
      phase: cfg.phase // 初始相位
    }); // 結束推入
  }); // 結束公園寵物建立迴圈
} // 結束 buildPetParkZone 函式

// 建立主題平台 5：「溫泉泡湯池」的函式（木造湯池、暖藍溫泉水、景觀石、上升蒸氣與泡湯角色）
function buildHotSpringZone(cx, cz) { // 參數：溫泉泡湯池平台中心座標
  const zoneGroup = new THREE.Group(); // 建立溫泉區群組
  zoneGroup.position.set(cx, 0.6, cz); // 定位於平台頂面

  const woodPoolMat = new THREE.MeshStandardMaterial({ color: 0xb07d4f, roughness: 0.75 }); // 溫潤檜木材質
  const wallSpecs = [
    { w: 4.8, h: 0.42, d: 0.35, x: 0, z: -2.2 }, // 後牆
    { w: 4.8, h: 0.42, d: 0.35, x: 0, z: 2.2 }, // 前牆
    { w: 0.35, h: 0.42, d: 4.1, x: -2.2, z: 0 }, // 左牆
    { w: 0.35, h: 0.42, d: 4.1, x: 2.2, z: 0 } // 右牆
  ]; // 結束湯池四邊木牆規格
  wallSpecs.forEach((w) => { // 建立湯池四邊木框
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w.w, w.h, w.d), woodPoolMat); // 建立木牆方塊
    wall.position.set(w.x, w.h / 2, w.z); // 定位木牆
    wall.castShadow = true; // 投射陰影
    wall.receiveShadow = true; // 接收陰影
    zoneGroup.add(wall); // 加入木牆
  }); // 結束木牆迴圈

  const hotWaterMat = new THREE.MeshStandardMaterial({ // 溫泉水面材質
    color: 0x64dfdf, // 療癒溫泉淺藍綠色
    emissive: 0x1b4965, // 微弱深藍內光增添通透感
    emissiveIntensity: 0.25, // 柔和自發光
    roughness: 0.15, // 光滑水面反光
    transparent: true, // 開啟半透明效果
    opacity: 0.88 // 設定透明度
  }); // 結束溫泉水面材質
  const hotWater = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.3, 4.1), hotWaterMat); // 溫泉水體方塊
  hotWater.position.set(0, 0.18, 0); // 位於木框內部
  hotWater.receiveShadow = true; // 接收陰影
  zoneGroup.add(hotWater); // 加入溫泉水面

  const rockMat = new THREE.MeshStandardMaterial({ color: 0x7f8c8d, flatShading: true, roughness: 0.85 }); // 灰岩材質
  const rocks = [
    { r: 0.55, pos: [-2.7, 0.35, -2.5] }, // 左後大造景石
    { r: 0.38, pos: [-2.3, 0.25, -2.9] }, // 左後小造景石
    { r: 0.5, pos: [2.6, 0.32, -2.4] }, // 右後造景石
    { r: 0.35, pos: [2.5, 0.22, 2.3] } // 右前造景石
  ]; // 結束造景石參數
  rocks.forEach((rk) => { // 逐一建立造景石
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rk.r, 0), rockMat); // 十二面體低多邊形石頭
    rock.position.set(...rk.pos); // 設定位置
    rock.castShadow = true; // 投射陰影
    rock.receiveShadow = true; // 接收陰影
    zoneGroup.add(rock); // 加入造景石
  }); // 結束造景石迴圈

  const bather = buildDetailedCharacter({
    shirtColor: 0xffdbac, // 泡湯裸肩膚色
    hairColor: 0x3d2b1f, // 深棕髮色
    hasHat: true, // 用帽子模擬頭頂摺好的白色溫泉毛巾
    hatColor: 0xffffff // 純白溫泉小毛巾
  }); // 建立泡湯角色
  bather.mesh.position.set(-0.6, -0.22, -0.4); // 浸在溫泉水面高度
  bather.mesh.rotation.y = 0.5; // 面向池中央
  zoneGroup.add(bather.mesh); // 加入泡湯角色

  createLowPolyTree(cx + 3.1, cz - 3.1, true); // 溫泉區右上角紫色樹
  createBench(cx - 2.9, cz + 2.2, Math.PI / 2); // 湯池旁木長椅
  createStreetLamp(cx + 3.0, cz + 2.7); // 溫泉池畔路燈

  scene.add(zoneGroup); // 將溫泉泡湯池加入場景

  const steamMat = new THREE.MeshStandardMaterial({ // 蒸氣半透明白材質
    color: 0xffffff, // 純白色蒸氣
    transparent: true, // 開啟透明
    opacity: 0.45, // 輕柔霧氣透明度
    roughness: 1.0 // 霧面質感
  }); // 結束蒸氣材質
  for (let i = 0; i < 12; i++) { // 建立 12 朵溫泉熱氣
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.16 + (i % 3) * 0.05, 10, 8), steamMat.clone()); // 蒸氣球
    const offsetX = ((i % 4) - 1.5) * 0.85; // 均勻分布在湯池上方 X
    const offsetZ = (Math.floor(i / 4) - 1) * 0.95; // 均勻分布在湯池上方 Z
    puff.position.set(cx + offsetX, 1.05 + (i % 3) * 0.3, cz + offsetZ); // 初始飄浮高度
    scene.add(puff); // 加入場景
    steamParticles.push({ // 存入陣列以便每幀飄升動畫
      mesh: puff, // 蒸氣網格
      baseX: cx + offsetX, // 基準 X
      baseZ: cz + offsetZ, // 基準 Z
      speed: 0.45 + (i % 4) * 0.1, // 上升速度
      phase: i * 0.8 // 錯開上升相位
    }); // 結束推入
  } // 結束蒸氣建立迴圈
} // 結束 buildHotSpringZone 函式

// 建立主題平台 6：「兒童遊樂場」的函式（彩色溜滑梯、雙人鞦韆架與動態蹺蹺板）
function buildPlaygroundZone(cx, cz) { // 參數：兒童遊樂場平台中心座標
  const zoneGroup = new THREE.Group(); // 建立遊樂場群組
  zoneGroup.position.set(cx, 0.6, cz); // 定位於平台頂面

  const padMat = new THREE.MeshStandardMaterial({ color: 0xe6e6fa, roughness: 0.85 }); // 柔和薰衣草軟墊色
  const pad = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.04, 7.2), padMat); // 安全地墊方塊
  pad.position.y = 0.02; // 貼齊平台表面
  pad.receiveShadow = true; // 接收陰影
  zoneGroup.add(pad); // 加入安全地墊

  const towerMat = new THREE.MeshStandardMaterial({ color: 0xff6b6b, flatShading: true }); // 珊瑚紅塔台材質
  const slideMat = new THREE.MeshStandardMaterial({ color: 0xffbe0b, roughness: 0.35 }); // 亮黃色滑道材質
  const tower = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.25, 1.1), towerMat); // 溜滑梯頂部平台塔
  tower.position.set(-1.8, 0.625, -1.6); // 位於遊樂場左後方
  tower.castShadow = true; // 投射陰影
  tower.receiveShadow = true; // 接收陰影
  zoneGroup.add(tower); // 加入塔台

  const chute = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 1.9), slideMat); // 斜向滑梯滑道
  chute.position.set(-1.8, 0.58, -0.35); // 從塔台往前下方延伸
  chute.rotation.x = 0.58; // 設定滑道傾斜角度
  chute.castShadow = true; // 投射陰影
  chute.receiveShadow = true; // 接收陰影
  zoneGroup.add(chute); // 加入滑道

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x457b9d, roughness: 0.5 }); // 藍色金屬支架材質
  const seatMat = new THREE.MeshStandardMaterial({ color: 0xf4a261, roughness: 0.6 }); // 橘色鞦韆座板材質
  const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 8), frameMat); // 頂部橫桿
  topBar.rotation.z = Math.PI / 2; // 水平橫放
  topBar.position.set(1.6, 1.65, -1.5); // 位於遊樂場右後方
  topBar.castShadow = true; // 投射陰影
  zoneGroup.add(topBar); // 加入橫桿

  [0.5, 2.7].forEach((px) => { // 左右兩側直立支柱
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 1.7, 8), frameMat); // 支柱
    leg.position.set(px, 0.85, -1.5); // 定位支柱
    leg.castShadow = true; // 投射陰影
    zoneGroup.add(leg); // 加入支柱
  }); // 結束鞦韆支架迴圈

  [1.15, 2.05].forEach((sx) => { // 兩組鞦韆吊繩與座板
    const ropeL = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.2, 6), frameMat); // 左吊繩
    ropeL.position.set(sx - 0.16, 1.05, -1.5); // 定位左吊繩
    const ropeR = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.2, 6), frameMat); // 右吊繩
    ropeR.position.set(sx + 0.16, 1.05, -1.5); // 定位右吊繩
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.22), seatMat); // 鞦韆座板
    seat.position.set(sx, 0.45, -1.5); // 懸掛在離地 0.45 高度
    seat.castShadow = true; // 座板投射陰影
    zoneGroup.add(ropeL, ropeR, seat); // 加入吊繩與座板
  }); // 結束鞦韆座椅迴圈

  const pivotBase = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.42, 6), frameMat); // 三角錐形中央支點
  pivotBase.position.set(0.2, 0.21, 1.4); // 位於遊樂場前方中央
  pivotBase.castShadow = true; // 投射陰影
  zoneGroup.add(pivotBase); // 加入支點

  seesawPlank = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.08, 0.35), slideMat); // 亮黃色蹺蹺板長板
  seesawPlank.position.set(0.2, 0.44, 1.4); // 架在支點上方
  seesawPlank.castShadow = true; // 投射陰影
  seesawPlank.receiveShadow = true; // 接收陰影
  zoneGroup.add(seesawPlank); // 加入蹺蹺板長板

  createLowPolyTree(cx + 3.0, cz + 2.8, false); // 遊樂場右下角綠色樹
  createLowPolyTree(cx - 3.0, cz + 2.8, true); // 遊樂場左下角紫色樹
  createBench(cx - 2.2, cz + 2.9, Math.PI); // 家長休息長椅
  createStreetLamp(cx + 3.1, cz - 2.9); // 遊樂場路燈

  scene.add(zoneGroup); // 將兒童遊樂場加入場景
} // 結束 buildPlaygroundZone 函式

// 更新新增主題平台動態元素的函式（溫泉蒸氣上升、蹺蹺板上下擺動、公園寵物奔跑搖尾巴）
function updateThemeZones(time) { // 參數：累計時間（秒）
  steamParticles.forEach((sp) => { // 逐一更新每顆蒸氣球
    const cycle = (time * sp.speed + sp.phase) % 1; // 計算 0 到 1 的上升週期
    sp.mesh.position.y = 0.95 + cycle * 1.35; // 從水面緩緩往上飄升
    sp.mesh.position.x = sp.baseX + Math.sin(time * 1.5 + sp.phase) * 0.14; // 隨微風輕微左右飄動
    sp.mesh.material.opacity = Math.sin(cycle * Math.PI) * 0.48; // 淡入後在頂端淡出消散
    const s = 0.8 + cycle * 0.6; // 上升時蒸氣略微擴散變大
    sp.mesh.scale.set(s, s, s); // 套用縮放
  }); // 結束蒸氣更新迴圈

  if (seesawPlank) { // 若蹺蹺板已建立
    seesawPlank.rotation.z = Math.sin(time * 2.2) * 0.22; // 繞 Z 軸柔和上下傾斜擺動
  } // 結束蹺蹺板動畫更新

  parkPets.forEach((pp) => { // 逐一更新公園小寵物
    const angle = time * pp.speed + pp.phase; // 計算繞圈角度
    const nextAngle = angle + 0.05; // 計算下一瞬間角度以推算朝向
    const px = pp.centerX + Math.cos(angle) * pp.radius; // 計算目前 X 座標
    const pz = pp.centerZ + Math.sin(angle) * pp.radius; // 計算目前 Z 座標
    const nx = pp.centerX + Math.cos(nextAngle) * pp.radius; // 計算前進目標 X
    const nz = pp.centerZ + Math.sin(nextAngle) * pp.radius; // 計算前進目標 Z

    pp.mesh.position.set(px, 0.65 + Math.abs(Math.sin(time * 11.0)) * 0.025, pz); // 小跑步輕微彈跳
    pp.mesh.lookAt(nx, pp.mesh.position.y, nz); // 朝向前進方向

    const petJoints = pp.mesh.userData; // 取得寵物四肢與尾巴關節
    const swing = Math.sin(time * 11.0) * 0.6; // 四肢快速前後擺動
    petJoints.frontLeftLegPivot.rotation.x = swing; // 前左腳擺動
    petJoints.backRightLegPivot.rotation.x = swing; // 後右腳擺動
    petJoints.frontRightLegPivot.rotation.x = -swing; // 前右腳擺動
    petJoints.backLeftLegPivot.rotation.x = -swing; // 後左腳擺動
    petJoints.tailPivot.rotation.z = Math.sin(time * 14.0) * 0.5; // 尾巴歡快左右搖擺
  }); // 結束公園寵物更新迴圈
} // 結束 updateThemeZones 函式

// 建立低多邊形樹木的函式（圓柱樹幹 + 三顆大小不同的多面體球）
function createLowPolyTree(x, z, isPurple = false) { // 參數：位置座標、是否為紫色樹冠
  const treeGroup = new THREE.Group(); // 建立樹木群組
  treeGroup.position.set(x, 0.6, z); // 將樹根放置在平台頂面（y = 0.6）

  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.2, 1.1, 7); // 建立低多邊形圓柱樹幹（7邊形）
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5338, flatShading: true }); // 設定平坦著色木頭材質
  const trunk = new THREE.Mesh(trunkGeo, trunkMat); // 建立樹幹網格
  trunk.position.y = 0.55; // 抬高樹幹一半高度使其底部貼地
  trunk.castShadow = true; // 樹幹投射陰影
  trunk.receiveShadow = true; // 樹幹接收陰影
  treeGroup.add(trunk); // 將樹幹加入樹木群組

  const colors = isPurple // 判斷樹葉色系
    ? [0xb784a7, 0xc8a2c8, 0xd8bfd8] // 粉紫薰衣草三色漸層
    : [0x4caf50, 0x66bb6a, 0x81c784]; // 自然草綠三色漸層

  const foliageSpecs = [ // 樹冠球體設定陣列
    { r: 0.75, pos: [0, 1.35, 0], color: colors[0] }, // 底部最大顆的主樹冠球
    { r: 0.55, pos: [0.35, 1.75, 0.2], color: colors[1] }, // 中間偏右的中型樹冠球
    { r: 0.42, pos: [-0.25, 2.05, -0.15], color: colors[2] } // 頂部偏左的小型樹冠球
  ]; // 結束樹冠參數陣列

  foliageSpecs.forEach((spec) => { // 逐一建立三顆多面體球
    const geo = new THREE.IcosahedronGeometry(spec.r, 0); // 使用細分度為 0 的二十面體呈現低多邊形球
    const mat = new THREE.MeshStandardMaterial({ // 建立樹葉材質
      color: spec.color, // 套用對應的綠色或紫色
      flatShading: true, // 開啟平坦著色強化低多邊形稜角感
      roughness: 0.8 // 設定霧面質感
    }); // 結束樹葉材質設定
    const leafSphere = new THREE.Mesh(geo, mat); // 建立樹冠多面體網格
    leafSphere.position.set(...spec.pos); // 設定每顆球的相對偏移位置
    leafSphere.rotation.set(Math.random(), Math.random(), 0); // 給予隨機旋轉角度讓每棵樹造型獨特
    leafSphere.castShadow = true; // 樹冠投射柔和陰影
    leafSphere.receiveShadow = true; // 樹冠接收陰影
    treeGroup.add(leafSphere); // 將樹冠球加入樹木群組
  }); // 結束樹冠建立迴圈

  scene.add(treeGroup); // 將整棵低多邊形樹加入場景
} // 結束 createLowPolyTree 函式

// 建立低多邊形長椅的函式（方塊拼裝）
function createBench(x, z, rotY = 0) { // 參數：座標與 Y 軸旋轉角度
  const benchGroup = new THREE.Group(); // 建立長椅群組
  benchGroup.position.set(x, 0.6, z); // 放置在平台表面
  benchGroup.rotation.y = rotY; // 設定長椅朝向

  const woodMat = new THREE.MeshStandardMaterial({ color: 0xc68b59, flatShading: true }); // 木條材質
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x333333, flatShading: true }); // 黑鐵椅腳材質

  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.45), woodMat); // 建立椅面方塊
  seat.position.set(0, 0.35, 0); // 設定椅面高度
  seat.castShadow = true; // 椅面投射陰影
  seat.receiveShadow = true; // 椅面接收陰影
  benchGroup.add(seat); // 加入椅面

  const back = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.35, 0.08), woodMat); // 建立椅背方塊
  back.position.set(0, 0.55, -0.2); // 設定椅背在後方並向上延伸
  back.rotation.x = -0.15; // 椅背微微向後傾斜增加自然感
  back.castShadow = true; // 椅背投射陰影
  benchGroup.add(back); // 加入椅背

  [-0.55, 0.55].forEach((legX) => { // 建立左右兩側椅腳
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.35, 0.4), ironMat); // 建立椅腳方塊
    leg.position.set(legX, 0.175, 0); // 設定椅腳位置
    leg.castShadow = true; // 椅腳投射陰影
    benchGroup.add(leg); // 加入椅腳
  }); // 結束椅腳迴圈

  scene.add(benchGroup); // 將長椅加入場景
} // 結束 createBench 函式

// 建立會發光的低多邊形路燈函式（圓柱燈柱 + 方塊燈頭 + 發光球體 + 點光源）
function createStreetLamp(x, z) { // 參數：路燈座標
  const lampGroup = new THREE.Group(); // 建立路燈群組
  lampGroup.position.set(x, 0.6, z); // 放置在平台表面

  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3a404a, flatShading: true }); // 深灰金屬燈柱材質
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.25, 6), poleMat); // 建立六角底座圓柱
  base.position.y = 0.125; // 設定底座高度
  base.castShadow = true; // 底座投射陰影
  lampGroup.add(base); // 加入底座

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.3, 6), poleMat); // 建立細長六角燈柱
  pole.position.y = 1.25; // 設定燈柱中心高度
  pole.castShadow = true; // 燈柱投射陰影
  lampGroup.add(pole); // 加入燈柱

  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.38), poleMat); // 建立方塊燈罩頂蓋
  cap.position.y = 2.52; // 設定頂蓋高度
  cap.castShadow = true; // 頂蓋投射陰影
  lampGroup.add(cap); // 加入頂蓋

  const bulbMat = new THREE.MeshStandardMaterial({ // 建立發光燈泡材質
    color: 0xfff7c2, // 暖黃燈泡本體顏色
    emissive: 0xffc837, // 設定濃郁暖黃自發光色調
    emissiveIntensity: 1.8 // 初始自發光強度
  }); // 結束燈泡材質設定
  const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 0), bulbMat); // 使用低多邊形球體作為燈泡
  bulb.position.y = 2.36; // 將燈泡懸掛在頂蓋下方
  lampGroup.add(bulb); // 加入燈泡

  const lampLight = new THREE.PointLight(0xffcb57, 1.6, 8.5, 1.4); // 建立暖黃點光源照亮周圍環境
  lampLight.position.set(0, 2.22, 0); // 將光源放在燈泡略下方位置
  lampLight.castShadow = true; // 讓路燈光線也能產生柔和陰影
  lampLight.shadow.mapSize.width = 512; // 設定點光源陰影貼圖寬度以兼顧效能
  lampLight.shadow.mapSize.height = 512; // 設定點光源陰影貼圖高度以兼顧效能
  lampLight.shadow.bias = -0.001; // 微調陰影偏移避免自陰影瑕疵
  lampGroup.add(lampLight); // 將點光源加入路燈群組

  streetLampLights.push({ pointLight: lampLight, bulbMat: bulbMat }); // 存入路燈控制清單

  scene.add(lampGroup); // 將路燈加入場景
} // 結束 createStreetLamp 函式

// 在原有 3 塊方形平台上布置樹、長椅與路燈的函式
function populateProps() { // 配置所有靜態裝飾物件
  // 平台 1（左後方 x:-7, z:-6）配置綠色與紫色樹、長椅與路燈
  createLowPolyTree(-9.5, -8.5, false); // 綠色樹
  createLowPolyTree(-8.2, -9.2, true); // 紫色樹
  createLowPolyTree(-9.8, -3.5, true); // 紫色樹
  createBench(-6.5, -8.8, 0); // 面朝前方的長椅
  createStreetLamp(-4.2, -8.2); // 靠近橋口的路燈

  // 平台 2（中後方 x:6, z:-6）配置綠色樹、長椅與路燈
  createLowPolyTree(8.8, -8.8, false); // 綠色樹
  createLowPolyTree(4.2, -8.9, false); // 綠色樹
  createBench(7.5, -8.8, 0); // 面朝前方的長椅
  createStreetLamp(3.6, -3.6); // 轉角處的路燈

  // 平台 3（中前方 x:6, z:7）配置綠色樹、長椅與路燈
  createLowPolyTree(3.2, 8.8, false); // 綠色樹
  createLowPolyTree(7.2, 9.6, false); // 綠色樹
  createBench(3.5, 5.5, Math.PI / 2); // 面朝右側的長椅
  createStreetLamp(8.5, 4.2); // 靠近橋口的路燈
} // 結束 populateProps 函式

// 建立可擺動四肢與搖尾巴的精緻寵物函式
function buildDetailedPet(petColor) { // 參數：寵物毛色
  const petGroup = new THREE.Group(); // 建立寵物總群組（y = 0 為腳底貼地基準）
  const petMat = new THREE.MeshStandardMaterial({ color: petColor, roughness: 0.7 }); // 寵物毛色材質
  const earMat = new THREE.MeshStandardMaterial({ color: 0x3a2a1d, roughness: 0.75 }); // 耳朵與鼻頭深色材質

  const bodyY = 0.14; // 寵物身體中心高度
  const petBody = makeCapsulePart(0.08, 0.16, petMat); // 膠囊造型寵物身體
  petBody.rotation.x = Math.PI / 2; // 水平擺放作為小動物身軀
  petBody.position.set(0, bodyY, 0); // 設定身體位置
  petGroup.add(petBody); // 加入寵物身體

  const petHead = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 12), petMat); // 球體寵物頭部
  petHead.position.set(0, 0.22, 0.12); // 位於身體前上方
  petHead.castShadow = true; // 寵物頭部投射陰影
  petGroup.add(petHead); // 加入寵物頭部

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), earMat); // 圓潤小鼻頭
  nose.position.set(0, 0.21, 0.21); // 位於臉部正前方
  petGroup.add(nose); // 加入鼻頭

  [-0.055, 0.055].forEach((earX) => { // 建立寵物左右小耳朵
    const ear = makeCapsulePart(0.024, 0.045, earMat); // 圓潤垂耳膠囊
    ear.position.set(earX, 0.26, 0.1); // 位於寵物頭部兩側
    ear.rotation.z = earX > 0 ? -0.25 : 0.25; // 微向外張開
    petGroup.add(ear); // 加入耳朵
  }); // 結束寵物耳朵迴圈

  const legRadius = 0.024; // 寵物小腿膠囊半徑
  const legLen = 0.055; // 寵物小腿中間長度
  const legHipY = 0.11; // 寵物腿部關節旋轉中心高度
  const legOffsetY = -0.045; // 腿部相對於關節的向下偏移

  const frontLeftLegPivot = new THREE.Group(); // 前左腳關節群組
  frontLeftLegPivot.position.set(-0.048, legHipY, 0.075); // 定位於前左肩
  const flLeg = makeCapsulePart(legRadius, legLen, petMat); // 建立前左腳膠囊
  flLeg.position.set(0, legOffsetY, 0); // 向下延伸
  frontLeftLegPivot.add(flLeg); // 放入前左腳關節
  petGroup.add(frontLeftLegPivot); // 加入寵物群組

  const frontRightLegPivot = new THREE.Group(); // 前右腳關節群組
  frontRightLegPivot.position.set(0.048, legHipY, 0.075); // 定位於前右肩
  const frLeg = makeCapsulePart(legRadius, legLen, petMat); // 建立前右腳膠囊
  frLeg.position.set(0, legOffsetY, 0); // 向下延伸
  frontRightLegPivot.add(frLeg); // 放入前右腳關節
  petGroup.add(frontRightLegPivot); // 加入寵物群組

  const backLeftLegPivot = new THREE.Group(); // 後左腳關節群組
  backLeftLegPivot.position.set(-0.048, legHipY, -0.075); // 定位於後左髖
  const blLeg = makeCapsulePart(legRadius, legLen, petMat); // 建立後左腳膠囊
  blLeg.position.set(0, legOffsetY, 0); // 向下延伸
  backLeftLegPivot.add(blLeg); // 放入後左腳關節
  petGroup.add(backLeftLegPivot); // 加入寵物群組

  const backRightLegPivot = new THREE.Group(); // 後右腳關節群組
  backRightLegPivot.position.set(0.048, legHipY, -0.075); // 定位於後右髖
  const brLeg = makeCapsulePart(legRadius, legLen, petMat); // 建立後右腳膠囊
  brLeg.position.set(0, legOffsetY, 0); // 向下延伸
  backRightLegPivot.add(brLeg); // 放入後右腳關節
  petGroup.add(backRightLegPivot); // 加入寵物群組

  const tailPivot = new THREE.Group(); // 尾巴關節群組
  tailPivot.position.set(0, 0.17, -0.11); // 定位於臀部尾根處
  const tailMesh = makeCapsulePart(0.022, 0.08, petMat); // 建立圓潤小尾巴膠囊
  tailMesh.position.set(0, 0.04, -0.03); // 往後上方延伸
  tailMesh.rotation.x = -0.55; // 尾巴自然向上翹起
  tailPivot.add(tailMesh); // 放入尾巴關節群組
  petGroup.add(tailPivot); // 加入寵物群組

  petGroup.userData = {
    frontLeftLegPivot,
    frontRightLegPivot,
    backLeftLegPivot,
    backRightLegPivot,
    tailPivot,
    petMat // 儲存毛色材質以便即時換色
  }; // 結束寵物關節資料儲存

  return petGroup; // 回傳完整寵物群組
} // 結束 buildDetailedPet 函式

// 建立精緻角色模型（球頭 + 膠囊身與手腳，1:1.5 頭身比例，含圓形背包與關節群組）
function buildDetailedCharacter(options = {}) { // 接收自訂外觀設定物件
  const { // 解構並設定預設外觀參數
    shirtColor = 0xff6b6b, // 上衣顏色
    hairColor = 0x3d2b1f, // 頭髮顏色
    pantsColor = 0x3b4d61, // 褲子顏色
    skinColor = 0xffdbac, // 膚色
    hasHat = false, // 是否戴帽子
    hatColor = 0xffb703, // 帽子顏色
    hasBackpack = false, // 是否背圓形背包
    backpackColor = 0x6c5ce7, // 圓形背包顏色
    hasPet = false, // 是否帶寵物
    petColor = 0xf4a261 // 寵物顏色
  } = options; // 結束參數解構

  const charGroup = new THREE.Group(); // 角色總群組（以腳底貼地 y = 0 為基準）

  const headDiameter = 0.32; // 頭部直徑（比例單位 1.0）
  const headRadius = headDiameter / 2; // 頭部半徑 = 0.16
  const bodyTotalHeight = headDiameter * 1.5; // 身體總高度 = 0.48（比例單位 1.5）
  const legTotalHeight = 0.36; // 腿部總高度（含關節與膠囊長度）
  const hipY = legTotalHeight; // 髖關節高度（腿部頂端）
  const torsoCenterY = hipY + bodyTotalHeight * 0.45; // 膠囊身體中心高度
  const shoulderY = hipY + bodyTotalHeight * 0.86; // 肩關節高度
  const headCenterY = hipY + bodyTotalHeight + headRadius * 0.85; // 球頭中心高度

  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.65 }); // 膚色材質
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.7 }); // 上衣膠囊身體與手臂材質
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.75 }); // 褲子腿部膠囊材質
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.7 }); // 頭髮材質
  const hatMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.65 }); // 帽子材質
  const bagMat = new THREE.MeshStandardMaterial({ color: backpackColor, roughness: 0.65 }); // 圓形背包材質

  const torsoRadius = 0.13; // 身體膠囊半徑
  const torsoLen = Math.max(0.14, bodyTotalHeight - torsoRadius * 2); // 身體膠囊圓柱段長度
  const torso = makeCapsulePart(torsoRadius, torsoLen, shirtMat); // 建立膠囊身體
  torso.position.set(0, torsoCenterY, 0); // 放置在軀幹位置
  charGroup.add(torso); // 加入角色群組

  const headGroup = new THREE.Group(); // 建立頭部群組
  headGroup.position.set(0, headCenterY, 0); // 定位在身體上方

  const headBall = new THREE.Mesh(new THREE.SphereGeometry(headRadius, 16, 14), skinMat); // 球體頭部
  headBall.castShadow = true; // 頭部投射陰影
  headBall.receiveShadow = true; // 頭部接收陰影
  headGroup.add(headBall); // 加入球頭

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(headRadius * 1.04, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62),
    hairMat
  ); // 建立半包覆頭髮半球
  hairCap.rotation.x = -0.15; // 微微向後傾斜修飾額頭與後腦
  hairCap.castShadow = true; // 頭髮投射陰影
  headGroup.add(hairCap); // 加入頭髮

  const hatGroup = new THREE.Group(); // 建立帽子群組以便動態切換顯示
  const hatCrown = new THREE.Mesh(
    new THREE.CylinderGeometry(headRadius * 0.78, headRadius * 0.98, 0.11, 14),
    hatMat
  ); // 建立帽冠圓柱
  hatCrown.position.set(0, headRadius * 0.88, 0.01); // 戴在頭頂上方
  hatCrown.castShadow = true; // 帽冠投射陰影
  hatGroup.add(hatCrown); // 加入帽冠

  const hatBrim = new THREE.Mesh(
    new THREE.CylinderGeometry(headRadius * 1.25, headRadius * 1.25, 0.025, 16),
    hatMat
  ); // 建立帽簷圓盤
  hatBrim.position.set(0, headRadius * 0.72, 0.04); // 略微前傾的帽簷
  hatBrim.rotation.x = 0.08; // 帽簷微傾角度
  hatBrim.castShadow = true; // 帽簷投射陰影
  hatGroup.add(hatBrim); // 加入帽簷

  hatGroup.visible = hasHat; // 依據 hasHat 決定是否顯示帽子
  headGroup.add(hatGroup); // 將帽子群組加入頭部群組
  charGroup.add(headGroup); // 將頭部群組加入角色總群組

  const backpackGroup = new THREE.Group(); // 建立圓形背包群組
  backpackGroup.position.set(0, torsoCenterY + 0.02, -torsoRadius - 0.04); // 貼合於角色背部（-Z 為後方）

  const roundBag = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), bagMat); // 圓形背包主體球體
  roundBag.scale.set(1.0, 1.05, 0.72); // 微微壓扁前後厚度使其自然貼合背部
  roundBag.castShadow = true; // 圓形背包投射陰影
  roundBag.receiveShadow = true; // 圓形背包接收陰影
  backpackGroup.add(roundBag); // 加入圓形主袋

  const roundPocket = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 12), bagMat); // 外側圓形小前袋
  roundPocket.scale.set(1.0, 0.95, 0.65); // 扁圓小袋造型
  roundPocket.position.set(0, -0.03, -0.085); // 位於圓形背包正後方外側
  roundPocket.castShadow = true; // 小前袋投射陰影
  backpackGroup.add(roundPocket); // 加入圓形小前袋

  [-0.075, 0.075].forEach((strapX) => { // 加上左右兩條圓弧肩帶裝飾
    const strap = makeCapsulePart(0.016, 0.18, bagMat); // 細膠囊肩帶
    strap.position.set(strapX, 0.02, 0.08); // 環繞肩膀兩側
    backpackGroup.add(strap); // 加入肩帶
  }); // 結束肩帶迴圈

  backpackGroup.visible = hasBackpack; // 依據 hasBackpack 決定是否顯示圓形背包
  charGroup.add(backpackGroup); // 將圓形背包群組加入角色總群組

  const armRadius = 0.048; // 手臂膠囊半徑
  const armLen = 0.16; // 手臂膠囊中間長度
  const armOffsetY = -0.11; // 手臂相對於肩關節的向下偏移

  const leftArmPivot = new THREE.Group(); // 左臂關節群組（旋轉中心在肩關節）
  leftArmPivot.position.set(-(torsoRadius + armRadius * 0.85), shoulderY, 0); // 定位於左肩
  const leftArm = makeCapsulePart(armRadius, armLen, shirtMat); // 建立左臂膠囊
  leftArm.position.set(0, armOffsetY, 0); // 向下延伸
  leftArmPivot.add(leftArm); // 將左臂放入左肩關節群組
  charGroup.add(leftArmPivot); // 加入角色總群組

  const rightArmPivot = new THREE.Group(); // 右臂關節群組（旋轉中心在肩關節）
  rightArmPivot.position.set(torsoRadius + armRadius * 0.85, shoulderY, 0); // 定位於右肩
  const rightArm = makeCapsulePart(armRadius, armLen, shirtMat); // 建立右臂膠囊
  rightArm.position.set(0, armOffsetY, 0); // 向下延伸
  rightArmPivot.add(rightArm); // 將右臂放入右肩關節群組
  charGroup.add(rightArmPivot); // 加入角色總群組

  const legRadius = 0.058; // 腿部膠囊半徑
  const legLen = 0.18; // 腿部膠囊中間長度
  const legOffsetY = -0.16; // 腿部相對於髖關節的向下偏移

  const leftLegPivot = new THREE.Group(); // 左腿關節群組（旋轉中心在髖關節）
  leftLegPivot.position.set(-0.075, hipY, 0); // 定位於左髖
  const leftLeg = makeCapsulePart(legRadius, legLen, pantsMat); // 建立左腿膠囊
  leftLeg.position.set(0, legOffsetY, 0); // 向下延伸
  leftLegPivot.add(leftLeg); // 將左腿放入左髖關節群組
  charGroup.add(leftLegPivot); // 加入角色總群組

  const rightLegPivot = new THREE.Group(); // 右腿關節群組（旋轉中心在髖關節）
  rightLegPivot.position.set(0.075, hipY, 0); // 定位於右髖
  const rightLeg = makeCapsulePart(legRadius, legLen, pantsMat); // 建立右腿膠囊
  rightLeg.position.set(0, legOffsetY, 0); // 向下延伸
  rightLegPivot.add(rightLeg); // 將右腿放入右髖關節群組
  charGroup.add(rightLegPivot); // 加入角色總群組

  let petGroup = null; // 儲存寵物群組參照
  if (hasPet) { // 若設定帶寵物
    petGroup = buildDetailedPet(petColor); // 建立可擺動四肢與搖尾巴的精緻寵物
    scene.add(petGroup); // 將寵物群組加入場景
  } // 結束寵物建立判斷

  return { // 回傳角色群組、關節群組、外觀材質與配件物件
    mesh: charGroup, // 角色主群組
    joints: { leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot }, // 手腳關節群組
    materials: { shirtMat, hairMat, hatMat, bagMat }, // 可即時換色的材質參照
    accessories: { hatGroup, backpackGroup }, // 可即時開關的配件群組
    petGroup // 隨行寵物群組（若無則為 null）
  }; // 結束回傳物件
} // 結束 buildDetailedCharacter 函式

// 建立玩家可控制角色並初始化外觀狀態的函式
function createPlayerCharacter() { // 建立玩家角色並放置在平台 3 舒適起點
  const initialOptions = {
    shirtColor: shirtPalette[shirtIdx], // 初始上衣顏色
    hairColor: hairPalette[hairIdx], // 初始頭髮顏色
    pantsColor: 0x2b3a4a, // 玩家深灰藍長褲
    skinColor: 0xffdbac, // 膚色
    hasHat: true, // 預設戴帽子
    hatColor: hatPalette[hatIdx], // 初始帽子顏色
    hasBackpack: true, // 預設背圓形背包
    backpackColor: bagPalette[bagIdx], // 初始圓形背包顏色
    hasPet: true, // 預設帶一隻小寵物
    petColor: petPalette[petIdx] // 初始寵物毛色
  }; // 結束玩家初始外觀設定

  const charObj = buildDetailedCharacter(initialOptions); // 建立玩家角色模型與關節
  const startPos = new THREE.Vector3(5.5, 0.6, 6.2); // 放置在平台 3 表面
  charObj.mesh.position.copy(startPos); // 設定玩家初始座標
  scene.add(charObj.mesh); // 將玩家角色加入場景
  if (charObj.petGroup) { // 若有隨行寵物
    charObj.petGroup.position.copy(startPos); // 初始化寵物位置
  } // 結束寵物初始化判斷

  playerAgent = { // 儲存玩家控制狀態
    mesh: charObj.mesh, // 玩家 3D 模型群組
    joints: charObj.joints, // 玩家手腳關節群組
    materials: charObj.materials, // 外觀材質參照
    accessories: charObj.accessories, // 配件群組參照
    petGroup: charObj.petGroup, // 隨行寵物群組
    hasHat: true, // 是否戴帽子狀態
    hasBackpack: true, // 是否背圓形背包狀態
    hasPet: true, // 是否帶寵物狀態
    petColor: petPalette[petIdx], // 寵物毛色
    pos: startPos, // 玩家目前位置向量
    heading: Math.PI, // 玩家目前面向角度（弧度）
    actionType: null, // 目前觸發的動作類型（'wave'、'jump' 或 'crouch'）
    actionTimer: 0 // 動作剩餘時間（秒）
  }; // 結束 playerAgent 物件建立
} // 結束 createPlayerCharacter 函式

// 直接指定玩家角色部位顏色或配件開關的函式（供 UI 操作面板呼叫）
function setPlayerCustomPart(type, value) { // 參數：部位類型與指定色碼或布林值
  if (!playerAgent) return; // 若玩家角色尚未建立則略過

  if (type === 'shirtColor') { // 直接設定上衣顏色
    playerAgent.materials.shirtMat.color.setHex(value); // 更新上衣與手臂顏色
    const idx = shirtPalette.indexOf(value); // 同步更新索引
    if (idx !== -1) shirtIdx = idx; // 若在色盤內則同步索引
  } else if (type === 'hairColor') { // 直接設定頭髮顏色
    playerAgent.materials.hairMat.color.setHex(value); // 更新頭髮顏色
    const idx = hairPalette.indexOf(value); // 同步更新索引
    if (idx !== -1) hairIdx = idx; // 同步索引
  } else if (type === 'hatColor') { // 直接設定帽子顏色並自動戴上帽子
    playerAgent.hasHat = true; // 開啟戴帽
    playerAgent.accessories.hatGroup.visible = true; // 顯示帽子
    playerAgent.materials.hatMat.color.setHex(value); // 更新帽子顏色
    const idx = hatPalette.indexOf(value); // 同步索引
    if (idx !== -1) hatIdx = idx; // 同步索引
  } else if (type === 'toggleHat') { // 切換帽子顯示開關
    playerAgent.hasHat = Boolean(value); // 設定戴帽狀態
    playerAgent.accessories.hatGroup.visible = playerAgent.hasHat; // 顯示或隱藏帽子
  } else if (type === 'bagColor') { // 直接設定圓形背包顏色並自動背上
    playerAgent.hasBackpack = true; // 開啟圓形背包
    playerAgent.accessories.backpackGroup.visible = true; // 顯示圓形背包
    playerAgent.materials.bagMat.color.setHex(value); // 更新圓形背包顏色
    const idx = bagPalette.indexOf(value); // 同步索引
    if (idx !== -1) bagIdx = idx; // 同步索引
  } else if (type === 'toggleBackpack') { // 切換圓形背包顯示開關
    playerAgent.hasBackpack = Boolean(value); // 設定背包狀態
    playerAgent.accessories.backpackGroup.visible = playerAgent.hasBackpack; // 顯示或隱藏背包
  } else if (type === 'togglePet') { // 切換隨行寵物開關
    playerAgent.hasPet = Boolean(value); // 設定寵物狀態
    if (playerAgent.hasPet) { // 若開啟寵物
      if (!playerAgent.petGroup) { // 若尚未建立則建立
        playerAgent.petGroup = buildDetailedPet(playerAgent.petColor); // 建立寵物
        scene.add(playerAgent.petGroup); // 加入場景
      } // 結束建立判斷
      playerAgent.petGroup.visible = true; // 顯示寵物
      playerAgent.petGroup.position.copy(playerAgent.pos); // 移至玩家身邊
    } else if (playerAgent.petGroup) { // 若關閉寵物
      playerAgent.petGroup.visible = false; // 隱藏寵物
    } // 結束寵物開關
  } else if (type === 'petColor') { // 直接設定寵物毛色並顯示寵物
    playerAgent.petColor = value; // 記錄毛色
    setPlayerCustomPart('togglePet', true); // 確保寵物為顯示狀態
    if (playerAgent.petGroup && playerAgent.petGroup.userData.petMat) { // 若寵物材質存在
      playerAgent.petGroup.userData.petMat.color.setHex(value); // 更新寵物毛色
    } // 結束毛色更新
  } // 結束類型分支

  if (typeof syncControlPanelUI === 'function') syncControlPanelUI(); // 同步更新操作面板狀態
} // 結束 setPlayerCustomPart 函式

// 切換玩家角色外觀、配件與顏色的循環函式（由鍵盤快捷鍵呼叫）
function customizePlayerAppearance(mode) { // 參數：'shirt'、'hair'、'hat'、'backpack'、'pet'
  if (!playerAgent) return; // 若玩家角色尚未建立則略過

  if (mode === 'shirt') { // 循環切換上衣顏色
    shirtIdx = (shirtIdx + 1) % shirtPalette.length; // 下一色
    setPlayerCustomPart('shirtColor', shirtPalette[shirtIdx]); // 套用上衣顏色
  } else if (mode === 'hair') { // 循環切換頭髮顏色
    hairIdx = (hairIdx + 1) % hairPalette.length; // 下一色
    setPlayerCustomPart('hairColor', hairPalette[hairIdx]); // 套用頭髮顏色
  } else if (mode === 'hat') { // 切換是否戴帽子或換帽色
    if (!playerAgent.hasHat) { // 若原本沒戴帽則戴上
      setPlayerCustomPart('toggleHat', true); // 顯示帽子
    } else { // 若原本已戴帽則換色或脫帽
      hatIdx = (hatIdx + 1) % hatPalette.length; // 下一色
      if (hatIdx === 0) { // 繞回第一色時脫帽
        setPlayerCustomPart('toggleHat', false); // 隱藏帽子
      } else { // 否則更新帽色
        setPlayerCustomPart('hatColor', hatPalette[hatIdx]); // 套用帽色
      } // 結束判斷
    } // 結束分支
  } else if (mode === 'backpack') { // 切換是否背圓形背包或換包色
    if (!playerAgent.hasBackpack) { // 若原本沒背則背上
      setPlayerCustomPart('toggleBackpack', true); // 顯示圓形背包
    } else { // 若原本已背則換色或卸下
      bagIdx = (bagIdx + 1) % bagPalette.length; // 下一色
      if (bagIdx === 0) { // 繞回第一色時卸下
        setPlayerCustomPart('toggleBackpack', false); // 隱藏圓形背包
      } else { // 否則更新包色
        setPlayerCustomPart('bagColor', bagPalette[bagIdx]); // 套用包色
      } // 結束判斷
    } // 結束分支
  } else if (mode === 'pet') { // 切換是否帶寵物
    setPlayerCustomPart('togglePet', !playerAgent.hasPet); // 反轉寵物開關
  } // 結束外觀模式判斷
} // 結束 customizePlayerAppearance 函式

// 觸發玩家角色特定動作的函式（由 sketch.js 按鍵或按鈕呼叫）
function triggerPlayerAction(actionName) { // 參數：'wave'（揮手）、'jump'（跳躍）、'crouch'（蹲下）
  if (!playerAgent) return; // 若玩家角色尚未建立則略過
  playerAgent.actionType = actionName; // 設定目前執行的動作名稱
  playerAgent.actionTimer = 0.75; // 設定動作持續時間為 0.75 秒
} // 結束 triggerPlayerAction 函式

// 限制座標留在 6 塊方形平台與 6 座連接橋樑行走範圍內的輔助函式
function clampToWalkableArea(pos) { // 防止玩家走到水面或超出橋面邊緣
  const inPlatform1 = pos.x >= -11.2 && pos.x <= -2.8 && pos.z >= -10.2 && pos.z <= -1.8; // 平台 1 範圍
  const inPlatform2 = pos.x >= 1.8 && pos.x <= 10.2 && pos.z >= -10.2 && pos.z <= -1.8; // 平台 2 範圍
  const inPlatform3 = pos.x >= 1.8 && pos.x <= 10.2 && pos.z >= 2.8 && pos.z <= 11.2; // 平台 3 範圍
  const inPlatform4 = pos.x >= -11.2 && pos.x <= -2.8 && pos.z >= 2.8 && pos.z <= 11.2; // 平台 4（寵物公園）範圍
  const inPlatform5 = pos.x >= 14.8 && pos.x <= 23.2 && pos.z >= -10.2 && pos.z <= -1.8; // 平台 5（溫泉泡湯池）範圍
  const inPlatform6 = pos.x >= 14.8 && pos.x <= 23.2 && pos.z >= 2.8 && pos.z <= 11.2; // 平台 6（兒童遊樂場）範圍

  const inBridge1 = pos.x >= -3.2 && pos.x <= 2.2 && pos.z >= -7.0 && pos.z <= -5.0; // 平台 1-2 水平橋樑
  const inBridge2 = pos.x >= 5.0 && pos.x <= 7.0 && pos.z >= -2.2 && pos.z <= 3.2; // 平台 2-3 垂直橋樑
  const inBridge3 = pos.x >= -8.0 && pos.x <= -6.0 && pos.z >= -2.2 && pos.z <= 3.2; // 平台 1-4 垂直橋樑
  const inBridge4 = pos.x >= 9.8 && pos.x <= 15.2 && pos.z >= -7.0 && pos.z <= -5.0; // 平台 2-5 水平橋樑
  const inBridge5 = pos.x >= 9.8 && pos.x <= 15.2 && pos.z >= 6.0 && pos.z <= 8.0; // 平台 3-6 水平橋樑
  const inBridge6 = pos.x >= 18.0 && pos.x <= 20.0 && pos.z >= -2.2 && pos.z <= 3.2; // 平台 5-6 垂直橋樑

  if (
    inPlatform1 || inPlatform2 || inPlatform3 ||
    inPlatform4 || inPlatform5 || inPlatform6 ||
    inBridge1 || inBridge2 || inBridge3 ||
    inBridge4 || inBridge5 || inBridge6
  ) { // 若在合法行走區內
    return true; // 允許移動
  } // 結束範圍檢查
  return false; // 超出可走範圍則不更新該方向位移
} // 結束 clampToWalkableArea 函式

// 更新玩家角色位置、手腳關節擺動與動作表現的函式
function updatePlayerCharacter(time, moveInput = { forward: 0, right: 0 }) { // 參數：秒數時間、前後左右移動輸入
  if (!playerAgent) return; // 若玩家角色尚未建立則略過

  let isMoving = false; // 記錄本幀玩家是否正在移動
  if (Math.abs(moveInput.forward) > 0.01 || Math.abs(moveInput.right) > 0.01) { // 若有方向移動輸入
    const forwardVec = new THREE.Vector3(-Math.sin(yawAngle), 0, -Math.cos(yawAngle)).normalize(); // 畫面朝前方向
    const rightVec = new THREE.Vector3(Math.cos(yawAngle), 0, -Math.sin(yawAngle)).normalize(); // 畫面朝右方向

    const moveDir = new THREE.Vector3() // 合成移動方向向量
      .addScaledVector(forwardVec, moveInput.forward) // 加入前後分量
      .addScaledVector(rightVec, moveInput.right); // 加入左右分量

    if (moveDir.lengthSq() > 0.0001) { // 避免零向量正規化
      moveDir.normalize(); // 正規化移動方向
      const moveSpeed = 0.065; // 設定玩家每幀移動速度
      const nextPos = playerAgent.pos.clone().addScaledVector(moveDir, moveSpeed); // 計算下一個候選座標

      const testX = new THREE.Vector3(nextPos.x, playerAgent.pos.y, playerAgent.pos.z); // 測試 X 方向移動
      if (clampToWalkableArea(testX)) { // 若 X 方向合法
        playerAgent.pos.x = testX.x; // 套用 X 座標
        isMoving = true; // 標記為移動中
      } // 結束 X 測試
      const testZ = new THREE.Vector3(playerAgent.pos.x, playerAgent.pos.y, nextPos.z); // 測試 Z 方向移動
      if (clampToWalkableArea(testZ)) { // 若 Z 方向合法
        playerAgent.pos.z = testZ.z; // 套用 Z 座標
        isMoving = true; // 標記為移動中
      } // 結束 Z 測試

      const targetYaw = Math.atan2(moveDir.x, moveDir.z); // 計算目標朝向角度
      let diff = targetYaw - playerAgent.heading; // 計算角度差
      while (diff > Math.PI) diff -= Math.PI * 2; // 將角度差正規化至 [-PI, PI]
      while (diff < -Math.PI) diff += Math.PI * 2; // 將角度差正規化至 [-PI, PI]
      playerAgent.heading += diff * 0.22; // 平滑插值轉向
    } // 結束方向長度判斷
  } // 結束移動輸入判斷

  let jumpOffsetY = 0; // 跳躍高度偏移
  let crouchOffsetY = 0; // 蹲下高度偏移
  let bodyTiltX = 0; // 蹲下或移動前傾角度
  let leftArmAngle = 0; // 左臂關節角度
  let rightArmAngle = 0; // 右臂關節角度
  let leftLegAngle = 0; // 左腿關節角度
  let rightLegAngle = 0; // 右腿關節角度

  if (playerAgent.actionTimer > 0) { // 若正在執行特殊動作
    playerAgent.actionTimer = Math.max(0, playerAgent.actionTimer - 0.016); // 扣減動作計時
    const progress = 1 - playerAgent.actionTimer / 0.75; // 計算動作進度（0 到 1）

    if (playerAgent.actionType === 'wave') { // 揮手打招呼動作
      rightArmAngle = -2.3 + Math.sin(progress * Math.PI * 6) * 0.45; // 右臂舉高並揮動
      leftArmAngle = Math.sin(time * 4) * 0.15; // 左臂自然微擺
    } else if (playerAgent.actionType === 'jump') { // 跳躍動作
      jumpOffsetY = Math.sin(progress * Math.PI) * 0.45; // 拋物線向上彈跳高度
      leftArmAngle = -0.8; // 跳躍時雙臂微抬
      rightArmAngle = -0.8; // 跳躍時雙臂微抬
      leftLegAngle = 0.35; // 跳躍時雙腿微曲
      rightLegAngle = -0.25; // 跳躍時雙腿微曲
    } else if (playerAgent.actionType === 'crouch') { // 蹲下動作
      const crouchFactor = Math.sin(progress * Math.PI); // 平滑進出蹲姿
      crouchOffsetY = -0.11 * crouchFactor; // 身體重心略微降低
      bodyTiltX = 0.28 * crouchFactor; // 身體微向前傾
      leftLegAngle = -0.55 * crouchFactor; // 左膝關節彎曲
      rightLegAngle = -0.55 * crouchFactor; // 右膝關節彎曲
      leftArmAngle = 0.35 * crouchFactor; // 手臂自然向前放
      rightArmAngle = 0.35 * crouchFactor; // 手臂自然向前放
    } // 結束動作類型分支

    if (playerAgent.actionTimer === 0) { // 動作結束後清除動作狀態
      playerAgent.actionType = null; // 重設為無特殊動作
    } // 結束動作完成判斷
  } else if (isMoving) { // 若沒有特殊動作且正在移動，執行走路手腳關節擺動
    const walkSwing = Math.sin(time * 9.5) * 0.65; // 計算走路擺動幅度
    leftLegAngle = walkSwing; // 左腿關節前後擺動
    rightLegAngle = -walkSwing; // 右腿關節反向擺動
    leftArmAngle = -walkSwing * 0.85; // 左臂關節反向擺動
    rightArmAngle = walkSwing * 0.85; // 右臂關節同腿反向擺動
    jumpOffsetY = Math.abs(Math.sin(time * 9.5)) * 0.03; // 走路步伐微幅起伏
  } else { // 待機靜止時微幅呼吸擺動
    const idleBreath = Math.sin(time * 2.2) * 0.05; // 待機輕微呼吸擺動
    leftArmAngle = idleBreath; // 左臂微擺
    rightArmAngle = -idleBreath; // 右臂微擺
  } // 結束姿態計算

  playerAgent.mesh.position.set(
    playerAgent.pos.x,
    0.6 + jumpOffsetY + crouchOffsetY,
    playerAgent.pos.z
  ); // 更新玩家世界座標與高度
  playerAgent.mesh.rotation.set(bodyTiltX, playerAgent.heading, 0); // 更新玩家朝向與前傾角度
  playerAgent.joints.leftArmPivot.rotation.x = leftArmAngle; // 套用左臂關節角度
  playerAgent.joints.rightArmPivot.rotation.x = rightArmAngle; // 套用右臂關節角度
  playerAgent.joints.leftLegPivot.rotation.x = leftLegAngle; // 套用左腿關節角度
  playerAgent.joints.rightLegPivot.rotation.x = rightLegAngle; // 套用右腿關節角度

  if (playerAgent.hasPet && playerAgent.petGroup) { // 若玩家目前有帶寵物
    const backDir = new THREE.Vector3(-Math.sin(playerAgent.heading), 0, -Math.cos(playerAgent.heading)); // 玩家後方方向
    const sideDir = new THREE.Vector3(Math.cos(playerAgent.heading), 0, -Math.sin(playerAgent.heading)); // 玩家右側方向
    const followPos = playerAgent.pos.clone() // 複製玩家目前位置
      .addScaledVector(backDir, 0.45) // 退後到玩家身後
      .addScaledVector(sideDir, 0.32); // 往右側偏移避免碰撞
    followPos.y = 0.6 + (isMoving ? Math.abs(Math.sin(time * 11.0)) * 0.025 : 0); // 移動時小跑步微幅彈跳

    playerAgent.petGroup.position.lerp(followPos, 0.14); // 平滑跟隨玩家位置
    playerAgent.petGroup.rotation.y = playerAgent.heading; // 寵物朝向與玩家一致

    const petJoints = playerAgent.petGroup.userData; // 取得寵物四肢與尾巴關節
    const legFreq = isMoving ? 11.0 : 3.0; // 移動時加快四肢擺動頻率
    const legAmp = isMoving ? 0.6 : 0.1; // 移動時加大四肢擺動幅度
    const pSwing = Math.sin(time * legFreq) * legAmp; // 計算寵物四肢擺動角度
    petJoints.frontLeftLegPivot.rotation.x = pSwing; // 前左腳前後擺動
    petJoints.backRightLegPivot.rotation.x = pSwing; // 後右腳同向擺動
    petJoints.frontRightLegPivot.rotation.x = -pSwing; // 前右腳反向擺動
    petJoints.backLeftLegPivot.rotation.x = -pSwing; // 後左腳反向擺動
    petJoints.tailPivot.rotation.z = Math.sin(time * 13.0) * 0.48; // 寵物尾巴持續歡快左右搖擺
  } // 結束玩家寵物更新
} // 結束 updatePlayerCharacter 函式

// 建立一個走路路人物件的函式（整合精緻角色與自訂外觀）
function buildWalkerMesh(options) { // 接收角色外觀設定
  return buildDetailedCharacter(options); // 回傳含關節群組與寵物的角色結構
} // 結束 buildWalkerMesh 函式

// 建立一個騎腳踏車路人物件的函式（單車 + 精緻角色與手腳關節）
function buildCyclistMesh(bikeColor, riderOptions) { // 參數：單車顏色與騎士外觀設定
  const rootGroup = new THREE.Group(); // 單車與騎士總群組
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.7 }); // 輪胎深黑材質
  const frameMat = new THREE.MeshStandardMaterial({ color: bikeColor, roughness: 0.45 }); // 車架彩色材質

  const frontWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12), wheelMat); // 前輪圓柱
  frontWheel.rotation.z = Math.PI / 2; // 旋轉 90 度立起
  frontWheel.position.set(0, 0.22, 0.38); // 放置在前方
  frontWheel.castShadow = true; // 前輪投射陰影
  frontWheel.receiveShadow = true; // 前輪接收陰影
  rootGroup.add(frontWheel); // 加入前輪

  const backWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12), wheelMat); // 後輪圓柱
  backWheel.rotation.z = Math.PI / 2; // 旋轉 90 度立起
  backWheel.position.set(0, 0.22, -0.38); // 放置在後方
  backWheel.castShadow = true; // 後輪投射陰影
  backWheel.receiveShadow = true; // 後輪接收陰影
  rootGroup.add(backWheel); // 加入後輪

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.72), frameMat); // 車身主樑方塊
  frame.position.set(0, 0.34, 0); // 橫跨前後輪上方
  frame.castShadow = true; // 車架投射陰影
  rootGroup.add(frame); // 加入車架

  const handlebar = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.06), wheelMat); // 車把手方塊
  handlebar.position.set(0, 0.64, 0.32); // 位於前輪上方
  handlebar.castShadow = true; // 把手投射陰影
  rootGroup.add(handlebar); // 加入把手

  const rider = buildDetailedCharacter(riderOptions); // 建立精緻騎士角色
  rider.mesh.position.set(0, 0.36, -0.05); // 坐在車座上方
  rider.mesh.rotation.x = 0.22; // 身體微微前傾騎車姿勢
  rootGroup.add(rider.mesh); // 將騎士加入單車群組

  return { // 回傳單車總群組與騎士關節群組
    mesh: rootGroup, // 單車騎士總群組
    joints: rider.joints, // 騎士手腳關節群組
    petGroup: rider.petGroup // 若有隨行寵物則一併回傳
  }; // 結束回傳物件
} // 結束 buildCyclistMesh 函式

// 建立所有移動路人與單車騎士並設定起點到終點路徑的函式
function createMovingAgents() { // 設定每個角色從 A 點移動到 B 點的路徑與自訂外觀
  const walkerPaths = [ // 走路路人的路徑與外觀設定
    {
      points: [new THREE.Vector3(-8.5, 0.6, -5.0), new THREE.Vector3(-4.0, 0.6, -5.0)], // 平台 1 內部散步路徑
      speed: 0.0065, // 走路移動速度
      appearance: {
        shirtColor: 0xff6b6b, // 珊瑚紅上衣
        hairColor: 0x3d2b1f, // 深棕髮色
        hasHat: true, // 戴帽子
        hatColor: 0xffbe0b, // 暖黃帽色
        hasBackpack: true, // 背圓形背包
        backpackColor: 0x457b9d, // 藍圓形背包
        hasPet: true, // 帶寵物散步
        petColor: 0xf4a261 // 橘毛小狗
      }
    },
    {
      points: [new THREE.Vector3(4.5, 0.6, -7.5), new THREE.Vector3(8.5, 0.6, -7.5)], // 平台 2 後方散步路徑
      speed: 0.0055, // 走路移動速度
      appearance: {
        shirtColor: 0x4ecdc4, // 薄荷綠上衣
        hairColor: 0x1e1e24, // 黑髮
        hasHat: false, // 不戴帽子
        hasBackpack: true, // 背圓形背包
        backpackColor: 0xb784a7, // 粉紫圓形背包
        hasPet: false // 不帶寵物
      }
    },
    {
      points: [new THREE.Vector3(4.2, 0.6, 8.2), new THREE.Vector3(8.2, 0.6, 6.2)], // 平台 3 斜向散步路徑
      speed: 0.006, // 走路移動速度
      appearance: {
        shirtColor: 0xffbe0b, // 暖黃色上衣
        hairColor: 0x8d5524, // 栗棕髮色
        hasHat: true, // 戴帽子
        hatColor: 0x2a9d8f, // 青綠帽色
        hasBackpack: false, // 不背背包
        hasPet: true, // 帶寵物
        petColor: 0xd8bfd8 // 淡紫小寵物
      }
    }
  ]; // 結束走路路徑定義

  walkerPaths.forEach((cfg) => { // 逐一生成走路路人
    const charObj = buildWalkerMesh(cfg.appearance); // 建立精緻走路路人
    charObj.mesh.position.copy(cfg.points[0]); // 將初始位置設在起點
    scene.add(charObj.mesh); // 加入場景
    if (charObj.petGroup) { // 若此路人帶有寵物
      charObj.petGroup.position.copy(cfg.points[0]); // 初始化寵物位置
    } // 結束寵物初始化判斷
    walkers.push({ // 將路人狀態與關節存入陣列
      mesh: charObj.mesh, // 3D 模型物件
      joints: charObj.joints, // 手腳關節群組
      petGroup: charObj.petGroup, // 隨行寵物群組
      points: cfg.points, // 路徑節點陣列
      currentIndex: 0, // 目前所在起點索引
      nextIndex: 1, // 目標終點索引
      progress: Math.random(), // 隨機初始進度讓大家不同步
      speed: cfg.speed // 移動速度
    }); // 結束物件推入
  }); // 結束路人生成迴圈

  const cyclistPaths = [ // 單車騎士路徑與外觀設定
    {
      points: [ // 跨越多座平台的雙向往返路徑點
        new THREE.Vector3(-7.0, 0.6, -6.0), // 起點：平台 1 中心
        new THREE.Vector3(6.0, 0.6, -6.0), // 轉折點：平台 2 中心
        new THREE.Vector3(6.0, 0.6, 7.0) // 終點：平台 3 中心
      ],
      speed: 0.01, // 單車騎行速度
      bikeColor: 0xe63946, // 紅色腳踏車
      appearance: {
        shirtColor: 0x457b9d, // 丹寧藍上衣
        hairColor: 0x2b2d42, // 深色頭髮
        hasHat: true, // 戴單車帽
        hatColor: 0xf1faee, // 白帽
        hasBackpack: true, // 背圓形背包騎車
        backpackColor: 0xe63946, // 紅圓形背包
        hasPet: false // 騎車不帶寵物跟跑
      }
    },
    {
      points: [ // 反向騎乘的另一位單車騎士路徑
        new THREE.Vector3(6.8, 0.6, 7.5), // 起點：平台 3
        new THREE.Vector3(6.8, 0.6, -5.2), // 轉折點：平台 2
        new THREE.Vector3(-6.5, 0.6, -5.2) // 終點：平台 1
      ],
      speed: 0.0085, // 單車騎行速度
      bikeColor: 0x2a9d8f, // 青綠色腳踏車
      appearance: {
        shirtColor: 0xf4a261, // 橘色上衣
        hairColor: 0x6f4e37, // 咖啡髮色
        hasHat: false, // 不戴帽
        hasBackpack: false, // 不背背包
        hasPet: false // 不帶寵物
      }
    }
  ]; // 結束單車路徑定義

  cyclistPaths.forEach((cfg) => { // 逐一生成單車騎士
    const bikeObj = buildCyclistMesh(cfg.bikeColor, cfg.appearance); // 建立單車與精緻騎士
    bikeObj.mesh.position.copy(cfg.points[0]); // 將初始位置設在起點
    scene.add(bikeObj.mesh); // 加入場景
    cyclists.push({ // 將單車騎士狀態與關節存入陣列
      mesh: bikeObj.mesh, // 3D 模型物件
      joints: bikeObj.joints, // 騎士手腳關節群組
      points: cfg.points, // 路徑節點陣列
      currentIndex: 0, // 目前起點索引
      nextIndex: 1, // 目標點索引
      direction: 1, // 移動方向（1 為正向，-1 為折返）
      progress: 0, // 區段移動進度（0 到 1）
      speed: cfg.speed // 移動速度
    }); // 結束物件推入
  }); // 結束單車生成迴圈
} // 結束 createMovingAgents 函式

// 每幀更新路人與腳踏車位置的動畫函式
function updateMovingAgents(time) { // 參數：累計時間
  walkers.forEach((w) => { // 更新每一位走路路人
    w.progress += w.speed; // 累加移動進度
    if (w.progress >= 1) { // 若已抵達目標終點
      w.progress = 0; // 重設進度為 0
      const temp = w.currentIndex; // 暫存原起點索引
      w.currentIndex = w.nextIndex; // 將原終點設為新起點
      w.nextIndex = temp; // 將原起點設為新終點
    } // 結束折返判斷

    const startPt = w.points[w.currentIndex]; // 取得目前區段起點座標
    const endPt = w.points[w.nextIndex]; // 取得目前區段終點座標
    w.mesh.position.lerpVectors(startPt, endPt, w.progress); // 線性插值計算目前位置
    w.mesh.lookAt(endPt); // 讓路人身體面向前進目標點

    const limbSwing = Math.sin(time * 5.0) * 0.55; // 計算手腳前後擺動弧度
    w.joints.leftLegPivot.rotation.x = limbSwing; // 左腿關節前後擺動
    w.joints.rightLegPivot.rotation.x = -limbSwing; // 右腿關節反向擺動
    w.joints.leftArmPivot.rotation.x = -limbSwing * 0.85; // 左臂關節反向擺動
    w.joints.rightArmPivot.rotation.x = limbSwing * 0.85; // 右臂關節反向擺動
    w.mesh.position.y = 0.6 + Math.abs(Math.sin(time * 5.0)) * 0.025; // 身體隨步伐輕微上下起伏

    if (w.petGroup) { // 若此走路路人有隨行寵物
      const forwardDir = new THREE.Vector3().subVectors(endPt, startPt).normalize(); // 計算前進單位向量
      const sideOffset = new THREE.Vector3(-forwardDir.z, 0, forwardDir.x).multiplyScalar(0.35); // 計算側方跟隨偏移
      const followPos = w.mesh.position.clone() // 複製主人目前座標
        .addScaledVector(forwardDir, -0.45) // 退後到主人側後方
        .add(sideOffset); // 往側邊偏移避免重疊
      followPos.y = 0.6 + Math.abs(Math.sin(time * 9.0)) * 0.025; // 寵物小跑步輕微彈跳
      w.petGroup.position.lerp(followPos, 0.12); // 平滑跟隨主人移動
      w.petGroup.lookAt(w.mesh.position.x + forwardDir.x, followPos.y, w.mesh.position.z + forwardDir.z); // 寵物朝向前進方向

      const petJoints = w.petGroup.userData; // 取得寵物四肢與尾巴關節群組
      const petLegSwing = Math.sin(time * 9.0) * 0.6; // 計算寵物小跑步四肢前後擺動角度
      petJoints.frontLeftLegPivot.rotation.x = petLegSwing; // 前左腳前後擺動
      petJoints.backRightLegPivot.rotation.x = petLegSwing; // 後右腳與前左腳同向擺動
      petJoints.frontRightLegPivot.rotation.x = -petLegSwing; // 前右腳反向擺動
      petJoints.backLeftLegPivot.rotation.x = -petLegSwing; // 後左腳與前右腳同向擺動
      petJoints.tailPivot.rotation.z = Math.sin(time * 12.0) * 0.45; // 尾巴輕快左右搖擺
    } // 結束寵物跟隨與關節動畫更新
  }); // 結束路人更新迴圈

  cyclists.forEach((c) => { // 更新每一位騎腳踏車路人
    const startPt = c.points[c.currentIndex]; // 取得目前區段起點
    const endPt = c.points[c.nextIndex]; // 取得目前區段終點
    const segDist = startPt.distanceTo(endPt); // 計算此區段實際距離
    c.progress += c.speed / (segDist * 0.12); // 依照距離比例累加移動進度

    if (c.progress >= 1) { // 若已騎到目前區段的目標點
      c.progress = 0; // 重設區段進度
      c.currentIndex = c.nextIndex; // 更新目前所在節點
      c.nextIndex += c.direction; // 推算下一個目標節點

      if (c.nextIndex >= c.points.length || c.nextIndex < 0) { // 若已到達整條路線的起點或終點
        c.direction *= -1; // 反轉行進方向
        c.nextIndex = c.currentIndex + c.direction; // 設定折返後的第一個目標節點
      } // 結束路線端點折返判斷
    } // 結束區段完成判斷

    const curStart = c.points[c.currentIndex]; // 取得最新起點
    const curEnd = c.points[c.nextIndex]; // 取得最新終點
    c.mesh.position.lerpVectors(curStart, curEnd, c.progress); // 插值更新單車位置
    c.mesh.lookAt(curEnd); // 讓車頭朝向前進方向

    const pedalSwing = Math.sin(time * 7.5) * 0.45; // 踩踏擺動角度
    c.joints.leftLegPivot.rotation.x = pedalSwing - 0.35; // 左腿踩踏擺動
    c.joints.rightLegPivot.rotation.x = -pedalSwing - 0.35; // 右腿反向踩踏擺動
    c.joints.leftArmPivot.rotation.x = -0.65 + Math.sin(time * 3.5) * 0.06; // 左臂向前扶把手微動
    c.joints.rightArmPivot.rotation.x = -0.65 - Math.sin(time * 3.5) * 0.06; // 右臂向前扶把手微動
  }); // 結束單車更新迴圈
} // 結束 updateMovingAgents 函式

// 執行 Three.js 畫面渲染的函式
function renderThreeScene(millisTime, moveInput) { // 參數：毫秒時間與玩家移動輸入
  const secTime = millisTime * 0.001; // 將毫秒轉為秒供動畫使用
  updateMovingAgents(secTime); // 更新所有動態角色位置、關節擺動與寵物
  updateThemeZones(secTime); // 更新溫泉蒸氣、遊樂場蹺蹺板與公園小寵物
  updatePlayerCharacter(secTime, moveInput); // 更新玩家角色位置、外觀動作與寵物
  updateNightSkyElements(secTime); // 更新夜晚漂浮星星與月亮動畫
  renderer.render(scene, camera); // 透過渲染器繪製整個 3D 場景
} // 結束 renderThreeScene 函式

// 處理瀏覽器視窗尺寸改變的函式
function resizeThreeScene() { // 視窗縮放時同步調整攝影機與畫布
  camera.aspect = window.innerWidth / window.innerHeight; // 更新攝影機長寬比
  camera.updateProjectionMatrix(); // 重新計算攝影機投影矩陣
  renderer.setSize(window.innerWidth, window.innerHeight); // 調整渲染器輸出尺寸
} // 結束 resizeThreeScene 函式