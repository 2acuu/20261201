// 宣告全域變數儲存 p5.js 建立的 WebGL 畫布物件與介面元素
let mainCanvas; // 用於與 Three.js 共用的畫布參考
let isDraggingView = false; // 記錄目前是否正在拖曳滑鼠旋轉視角
let isPointerOverUI = false; // 記錄滑鼠指標是否正停留在 UI 面板上方
let guidePanelDiv, controlPanelDiv; // 左上角使用說明面板與右上角操作面板容器
let hatToggleBtn, bagToggleBtn, petToggleBtn, dayNightToggleBtn; // 可動態更新狀態文字的按鈕參考

// p5.js 初始化函式（程式啟動時執行一次）
function setup() { // 建立畫布、啟動 Three.js 場景並建立互動操作面板
  mainCanvas = createCanvas(windowWidth, windowHeight, WEBGL); // 建立全螢幕 WebGL 模式畫布
  initThreeScene(mainCanvas); // 呼叫 scene.js 中的函式初始化 3D 場景
  createSceneUIOverlay(); // 建立左上簡易使用說明與右上角色外觀操作面板
  syncControlPanelUI(); // 初始化按鈕開關顯示狀態
} // 結束 setup 函式

// 將十六進位數值色碼（如 0xff6b6b）轉為 CSS '#ff6b6b' 字串的輔助函式
function hexToCssColor(hexNum) { // 參數：十六進位整數
  return '#' + hexNum.toString(16).padStart(6, '0'); // 補滿六位數並加上 # 號
} // 結束 hexToCssColor 函式

// 套用玻璃擬態面板通用樣式的輔助函式
function applyPanelStyle(panelDiv, topPx, sideKey, sidePx, widthPx) { // 設定半透明圓角卡片樣式
  panelDiv.style('position', 'fixed'); // 固定在螢幕視窗上方
  panelDiv.style('top', topPx + 'px'); // 設定距離頂部像素
  panelDiv.style(sideKey, sidePx + 'px'); // 設定距離左側或右側像素
  panelDiv.style('width', widthPx + 'px'); // 設定面板寬度
  panelDiv.style('background', 'rgba(255, 255, 240, 0.88)'); // 柔和象牙白半透明底色
  panelDiv.style('backdrop-filter', 'blur(8px)'); // 背景毛玻璃模糊效果
  panelDiv.style('border', '1px solid rgba(183, 132, 167, 0.45)'); // 淡紫細邊框
  panelDiv.style('border-radius', '14px'); // 圓角外框
  panelDiv.style('padding', '12px 14px'); // 內距留白
  panelDiv.style('box-shadow', '0 6px 20px rgba(27, 59, 92, 0.16)'); // 柔和陰影
  panelDiv.style('font-family', '"Noto Sans TC", "Microsoft JhengHei", sans-serif'); // 繁體中文清晰字體
  panelDiv.style('color', '#2b3a4a'); // 深灰藍文字顏色
  panelDiv.style('font-size', '13px'); // 基礎文字大小
  panelDiv.style('line-height', '1.55'); // 舒適行高
  panelDiv.style('z-index', '20'); // 確保浮在 3D 畫布之上
  panelDiv.style('user-select', 'none'); // 防止拖曳時誤選文字

  // 監聽滑鼠進出 UI 面板，避免在面板上點擊時誤觸 3D 視角旋轉
  panelDiv.mouseOver(() => { isPointerOverUI = true; }); // 滑鼠進入面板標記為 true
  panelDiv.mouseOut(() => { isPointerOverUI = false; }); // 滑鼠離開面板恢復為 false
} // 結束 applyPanelStyle 函式

// 建立圓形色票選擇列（Color Swatches）的輔助函式
function createColorSwatchRow(parentDiv, labelText, paletteArray, onSelectCallback) { // 建立標題與一排彩色圓鈕
  const rowDiv = createDiv(''); // 建立單列容器
  rowDiv.parent(parentDiv); // 放入父層面板
  rowDiv.style('display', 'flex'); // 水平彈性排列
  rowDiv.style('align-items', 'center'); // 垂直置中
  rowDiv.style('justify-content', 'space-between'); // 左右分散對齊
  rowDiv.style('margin-bottom', '8px'); // 下方間距

  const labelSpan = createSpan(labelText); // 建立左側項目名稱
  labelSpan.parent(rowDiv); // 放入列容器
  labelSpan.style('font-weight', '600'); // 半粗體字重

  const swatchesWrap = createDiv(''); // 建立右側色票圓點群組
  swatchesWrap.parent(rowDiv); // 放入列容器
  swatchesWrap.style('display', 'flex'); // 水平排列色票
  swatchesWrap.style('gap', '6px'); // 色票間距

  paletteArray.forEach((hexColor) => { // 逐一建立色票按鈕
    const dotBtn = createButton(''); // 建立無文字圓形按鈕
    dotBtn.parent(swatchesWrap); // 放入色票群組
    dotBtn.style('width', '20px'); // 圓鈕寬度
    dotBtn.style('height', '20px'); // 圓鈕高度
    dotBtn.style('border-radius', '50%'); // 圓形外觀
    dotBtn.style('border', '2px solid #ffffff'); // 白色外框提升辨識度
    dotBtn.style('box-shadow', '0 1px 4px rgba(0,0,0,0.25)'); // 微陰影
    dotBtn.style('background-color', hexToCssColor(hexColor)); // 設定對應色碼背景
    dotBtn.style('cursor', 'pointer'); // 滑鼠指標顯示為手形
    dotBtn.style('padding', '0'); // 清除預設內距
    dotBtn.mousePressed(() => { // 點擊色票時套用顏色
      onSelectCallback(hexColor); // 呼叫外部傳入的換色回呼函式
    }); // 結束點擊事件
  }); // 結束色票建立迴圈
} // 結束 createColorSwatchRow 函式

// 建立精巧機能按鈕的輔助函式
function createMiniActionBtn(parentDiv, text, bgColor, textColor, onClickCallback) { // 建立圓角小按鈕
  const btn = createButton(text); // 建立按鈕
  btn.parent(parentDiv); // 放入父層容器
  btn.style('background', bgColor); // 背景色
  btn.style('color', textColor); // 文字色
  btn.style('border', '1px solid rgba(43, 58, 74, 0.18)'); // 細緻邊框
  btn.style('border-radius', '8px'); // 圓角
  btn.style('padding', '5px 9px'); // 內距
  btn.style('font-size', '12px'); // 字體大小
  btn.style('font-weight', '600'); // 半粗體
  btn.style('cursor', 'pointer'); // 手形游標
  btn.mousePressed(onClickCallback); // 綁定點擊事件
  return btn; // 回傳按鈕物件以便後續更新文字
} // 結束 createMiniActionBtn 函式

// 建立「簡易使用說明」與「角色外觀操作版」介面的主函式
function createSceneUIOverlay() { // 初始化所有 HTML HUD 介面元素
  // ==================== 1. 左上角：簡易使用說明面板 ====================
  guidePanelDiv = createDiv(''); // 建立左上說明面板容器
  applyPanelStyle(guidePanelDiv, 16, 'left', 16, 255); // 套用樣式（靠左上角，寬 255px）

  const guideHeader = createDiv(''); // 標題列
  guideHeader.parent(guidePanelDiv); // 加入說明面板
  guideHeader.style('display', 'flex'); // 彈性排版
  guideHeader.style('justify-content', 'space-between'); // 標題與收合鈕分置兩側
  guideHeader.style('align-items', 'center'); // 垂直置中
  guideHeader.style('margin-bottom', '6px'); // 下方間距

  const guideTitle = createSpan('🧭 簡易使用說明'); // 說明面板標題
  guideTitle.parent(guideHeader); // 加入標題列
  guideTitle.style('font-size', '14px'); // 標題字級
  guideTitle.style('font-weight', '700'); // 粗體

  const guideBody = createDiv(''); // 說明內文容器
  guideBody.parent(guidePanelDiv); // 加入說明面板
  guideBody.html(
    '<div><b>🚶 角色移動：</b>W A S D 或 方向鍵 ↑↓←→</div>' +
    '<div><b>✨ 角色動作：</b>E 揮手｜J 跳躍｜C 蹲下</div>' +
    '<div><b>🎥 視角操作：</b>左鍵拖曳旋轉｜滾輪縮放</div>' +
    '<div><b>🌙 日夜切換：</b>N 鍵 / 空白鍵（看星空與路燈）</div>' +
    '<div style="margin-top:5px; padding-top:5px; border-top:1px dashed rgba(43,58,74,0.2); font-size:12px; color:#457b9d;">' +
    '<b>🗺️ 6 大區域：</b>中央水岸步道、左前寵物公園、右後溫泉泡湯池、右前兒童遊樂場' +
    '</div>'
  ); // 填入精簡清楚的操作與場景導覽文字

  let isGuideCollapsed = false; // 記錄說明面板是否收合
  const guideToggleBtn = createMiniActionBtn(guideHeader, '收合', '#e6e6fa', '#2b3a4a', () => { // 建立收合切換鈕
    isGuideCollapsed = !isGuideCollapsed; // 反轉收合狀態
    guideBody.style('display', isGuideCollapsed ? 'none' : 'block'); // 隱藏或顯示內文
    guideToggleBtn.html(isGuideCollapsed ? '展開' : '收合'); // 更新按鈕文字
  }); // 結束收合鈕事件

  // ==================== 2. 右上角：角色外觀與顏色操作版 ====================
  controlPanelDiv = createDiv(''); // 建立右上操作面板容器
  applyPanelStyle(controlPanelDiv, 16, 'right', 16, 275); // 套用樣式（靠右上角，寬 275px）

  const ctrlHeader = createDiv(''); // 操作面板標題列
  ctrlHeader.parent(controlPanelDiv); // 加入操作面板
  ctrlHeader.style('display', 'flex'); // 彈性排版
  ctrlHeader.style('justify-content', 'space-between'); // 兩側對齊
  ctrlHeader.style('align-items', 'center'); // 垂直置中
  ctrlHeader.style('margin-bottom', '8px'); // 下方間距

  const ctrlTitle = createSpan('🎨 角色外觀與操作版'); // 操作面板標題
  ctrlTitle.parent(ctrlHeader); // 加入標題列
  ctrlTitle.style('font-size', '14px'); // 標題字級
  ctrlTitle.style('font-weight', '700'); // 粗體

  const ctrlBody = createDiv(''); // 操作面板主要內容區
  ctrlBody.parent(controlPanelDiv); // 加入操作面板

  let isCtrlCollapsed = false; // 記錄操作面板是否收合
  const ctrlToggleBtn = createMiniActionBtn(ctrlHeader, '收合', '#e6e6fa', '#2b3a4a', () => { // 建立收合切換鈕
    isCtrlCollapsed = !isCtrlCollapsed; // 反轉狀態
    ctrlBody.style('display', isCtrlCollapsed ? 'none' : 'block'); // 顯示或隱藏操作區
    ctrlToggleBtn.html(isCtrlCollapsed ? '展開' : '收合'); // 更新按鈕文字
  }); // 結束收合鈕事件

  // 顏色選擇列：上衣、頭髮、帽子、圓形背包、寵物毛色
  createColorSwatchRow(ctrlBody, '👕 上衣顏色', shirtPalette, (col) => setPlayerCustomPart('shirtColor', col)); // 上衣色票
  createColorSwatchRow(ctrlBody, '💇 頭髮顏色', hairPalette, (col) => setPlayerCustomPart('hairColor', col)); // 頭髮色票
  createColorSwatchRow(ctrlBody, '🎩 帽子顏色', hatPalette, (col) => setPlayerCustomPart('hatColor', col)); // 帽子色票
  createColorSwatchRow(ctrlBody, '🎒 圓形背包', bagPalette, (col) => setPlayerCustomPart('bagColor', col)); // 圓形背包色票
  createColorSwatchRow(ctrlBody, '🐶 寵物毛色', petPalette, (col) => setPlayerCustomPart('petColor', col)); // 寵物毛色色票

  // 配件穿戴開關按鈕列
  const accRow = createDiv(''); // 配件開關列容器
  accRow.parent(ctrlBody); // 加入操作區
  accRow.style('display', 'flex'); // 水平排列
  accRow.style('gap', '6px'); // 按鈕間距
  accRow.style('margin', '8px 0'); // 上下間距
  accRow.style('flex-wrap', 'wrap'); // 自動換行

  hatToggleBtn = createMiniActionBtn(accRow, '帽子：開', '#fff3b0', '#2b3a4a', () => { // 切換戴帽子
    setPlayerCustomPart('toggleHat', !playerAgent.hasHat); // 反轉帽子顯示
  }); // 結束帽子開關事件

  bagToggleBtn = createMiniActionBtn(accRow, '圓形背包：開', '#e0fbfc', '#2b3a4a', () => { // 切換圓形背包
    setPlayerCustomPart('toggleBackpack', !playerAgent.hasBackpack); // 反轉背包顯示
  }); // 結束背包開關事件

  petToggleBtn = createMiniActionBtn(accRow, '隨行寵物：開', '#fde2e4', '#2b3a4a', () => { // 切換隨行寵物
    setPlayerCustomPart('togglePet', !playerAgent.hasPet); // 反轉寵物顯示
  }); // 結束寵物開關事件

  // 分隔線與角色動作／場景氛圍按鈕列
  const actionLabel = createDiv('🤸 角色動作與氛圍控制'); // 小標題
  actionLabel.parent(ctrlBody); // 加入操作區
  actionLabel.style('font-weight', '600'); // 半粗體
  actionLabel.style('margin', '8px 0 6px 0'); // 間距
  actionLabel.style('padding-top', '6px'); // 上內距
  actionLabel.style('border-top', '1px dashed rgba(43,58,74,0.2)'); // 虛線分隔線

  const actRow = createDiv(''); // 動作按鈕列容器
  actRow.parent(ctrlBody); // 加入操作區
  actRow.style('display', 'flex'); // 水平排列
  actRow.style('gap', '6px'); // 按鈕間距
  actRow.style('flex-wrap', 'wrap'); // 自動換行

  createMiniActionBtn(actRow, '👋 揮手 (E)', '#ffffff', '#2b3a4a', () => triggerPlayerAction('wave')); // 揮手按鈕
  createMiniActionBtn(actRow, '🦘 跳躍 (J)', '#ffffff', '#2b3a4a', () => triggerPlayerAction('jump')); // 跳躍按鈕
  createMiniActionBtn(actRow, '🙇 蹲下 (C)', '#ffffff', '#2b3a4a', () => triggerPlayerAction('crouch')); // 蹲下按鈕

  dayNightToggleBtn = createMiniActionBtn(actRow, '🌙 切換夜晚', '#2b3a4a', '#fffff0', () => { // 日夜切換按鈕
    toggleDayNightMode(); // 切換白天與夜晚模式
  }); // 結束日夜切換事件
} // 結束 createSceneUIOverlay 函式

// 同步更新操作面板開關按鈕文字與色彩的函式（鍵盤或點擊切換時皆會同步）
function syncControlPanelUI() { // 讓 UI 狀態與 3D 角色狀態保持一致
  if (!playerAgent) return; // 若角色尚未初始化則略過
  if (hatToggleBtn) { // 更新帽子按鈕文字
    hatToggleBtn.html(playerAgent.hasHat ? '帽子：開' : '帽子：關'); // 顯示開或關
    hatToggleBtn.style('opacity', playerAgent.hasHat ? '1' : '0.55'); // 關閉時略微半透明
  } // 結束帽子按鈕同步
  if (bagToggleBtn) { // 更新圓形背包按鈕文字
    bagToggleBtn.html(playerAgent.hasBackpack ? '圓形背包：開' : '圓形背包：關'); // 顯示開或關
    bagToggleBtn.style('opacity', playerAgent.hasBackpack ? '1' : '0.55'); // 關閉時略微半透明
  } // 結束背包按鈕同步
  if (petToggleBtn) { // 更新隨行寵物按鈕文字
    petToggleBtn.html(playerAgent.hasPet ? '隨行寵物：開' : '隨行寵物：關'); // 顯示開或關
    petToggleBtn.style('opacity', playerAgent.hasPet ? '1' : '0.55'); // 關閉時略微半透明
  } // 結束寵物按鈕同步
  if (dayNightToggleBtn) { // 更新日夜模式按鈕文字
    dayNightToggleBtn.html(isNightMode ? '☀️ 切換白天' : '🌙 切換夜晚'); // 顯示可切換的目標時段
  } // 結束日夜按鈕同步
} // 結束 syncControlPanelUI 函式

// 讀取目前按住的移動按鍵並轉為前後左右移動量
function getPlayerMoveInput() { // 回傳 { forward, right } 移動向量
  let forward = 0; // 前進分量（+1 向前，-1 向後）
  let right = 0; // 水平分量（+1 向右，-1 向左）

  if (keyIsDown(87) || keyIsDown(UP_ARROW)) { // 87 為 W 鍵或上方向鍵
    forward += 1; // 累加向前移動
  } // 結束向前判斷
  if (keyIsDown(83) || keyIsDown(DOWN_ARROW)) { // 83 為 S 鍵或下方向鍵
    forward -= 1; // 累加向後移動
  } // 結束向後判斷
  if (keyIsDown(68) || keyIsDown(RIGHT_ARROW)) { // 68 為 D 鍵或右方向鍵
    right += 1; // 累加向右移動
  } // 結束向右判斷
  if (keyIsDown(65) || keyIsDown(LEFT_ARROW)) { // 65 為 A 鍵或左方向鍵
    right -= 1; // 累加向左移動
  } // 結束向左判斷

  return { forward, right }; // 回傳移動輸入物件
} // 結束 getPlayerMoveInput 函式

// p5.js 主繪圖迴圈函式（每秒約執行 60 次）
function draw() { // 持續更新動畫並渲染 3D 畫面
  const moveInput = getPlayerMoveInput(); // 取得目前玩家方向鍵/WASD 輸入
  renderThreeScene(millis(), moveInput); // 傳入毫秒數與移動輸入並渲染 3D 場景
} // 結束 draw 函式

// p5.js 鍵盤按下事件監聽函式（日夜切換、玩家動作與外觀/配件/顏色切換）
function keyPressed() { // 當鍵盤按鍵被按下時觸發
  if (key === 'n' || key === 'N' || key === ' ') { // 按 N 鍵或空白鍵切換白天與夜晚模式
    toggleDayNightMode(); // 呼叫 scene.js 中的函式切換白天／夜晚燈光
  } else if (key === 'e' || key === 'E') { // 按 E 鍵觸發玩家揮手動作
    triggerPlayerAction('wave'); // 呼叫揮手動作
  } else if (key === 'j' || key === 'J') { // 按 J 鍵觸發玩家跳躍動作
    triggerPlayerAction('jump'); // 呼叫跳躍動作
  } else if (key === 'c' || key === 'C') { // 按 C 鍵觸發玩家蹲下動作
    triggerPlayerAction('crouch'); // 呼叫蹲下動作
  } else if (key === '1') { // 按 1 鍵切換玩家上衣顏色
    customizePlayerAppearance('shirt'); // 切換上衣顏色
  } else if (key === '2') { // 按 2 鍵切換玩家頭髮顏色
    customizePlayerAppearance('hair'); // 切換頭髮顏色
  } else if (key === '3') { // 按 3 鍵切換玩家帽子開關與帽色
    customizePlayerAppearance('hat'); // 切換帽子
  } else if (key === '4') { // 按 4 鍵切換玩家圓形背包開關與顏色
    customizePlayerAppearance('backpack'); // 切換圓形背包
  } else if (key === '5') { // 按 5 鍵切換玩家是否帶寵物
    customizePlayerAppearance('pet'); // 切換寵物
  } // 結束按鍵判斷
} // 結束 keyPressed 函式

// p5.js 滑鼠按下事件監聽函式
function mousePressed() { // 當滑鼠按鍵按下時觸發
  if (isPointerOverUI) return; // 若滑鼠正在操作面板上方則不啟動視角拖曳
  if (mouseButton === LEFT) { // 僅在按下滑鼠左鍵時啟動視角旋轉
    isDraggingView = true; // 設定為拖曳視角狀態
  } // 結束按鍵判斷
} // 結束 mousePressed 函式

// p5.js 滑鼠拖曳事件監聽函式（平穩旋轉攝影機視角）
function mouseDragged() { // 當滑鼠按住並移動時觸發
  if (isDraggingView && mouseButton === LEFT) { // 確認處於左鍵拖曳旋轉模式
    const deltaX = mouseX - pmouseX; // 計算水平滑鼠位移量
    const deltaY = mouseY - pmouseY; // 計算垂直滑鼠位移量
    rotateCameraView(-deltaX * 0.006, deltaY * 0.005); // 呼叫 scene.js 函式以柔和靈敏度更新視角
  } // 結束拖曳判斷
} // 結束 mouseDragged 函式

// p5.js 滑鼠放開事件監聽函式
function mouseReleased() { // 當滑鼠按鍵放開時觸發
  isDraggingView = false; // 結束拖曳視角狀態
} // 結束 mouseReleased 函式

// p5.js 滑鼠滾輪事件監聽函式（直接改變 viewSize 進行縮放）
function mouseWheel(event) { // 參數 event 包含滾輪捲動方向與幅度
  if (isPointerOverUI) return; // 若滑鼠在操作面板上方則不縮放場景
  viewSize += event.delta * 0.01; // 依據滾輪數值增減 viewSize（往下滾放大數值即拉遠）
  viewSize = constrain(viewSize, 6, 48); // 將 viewSize 限制在 6 到 48 之間（支援 6 座平台全景）
  updateCameraPosition(); // 呼叫 scene.js 函式立即更新攝影機距離
  return false; // 回傳 false 阻止瀏覽器預設的網頁上下捲動行為
} // 結束 mouseWheel 函式

// p5.js 視窗大小改變事件監聽函式
function windowResized() { // 當使用者調整瀏覽器視窗大小時觸發
  resizeCanvas(windowWidth, windowHeight); // 同步調整 p5.js 畫布尺寸
  resizeThreeScene(); // 呼叫 scene.js 函式同步調整 Three.js 攝影機與渲染器
} // 結束 windowResized 函式