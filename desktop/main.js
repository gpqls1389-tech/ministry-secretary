// 포네 데스크톱 프로그램: 사이트(https://ministry-secretary.pages.dev)를 앱 창으로 여는 얇은 껍데기입니다.
// 화면과 기능은 사이트가 그대로 제공하므로, 사이트 버전(MB11.x)이 올라가면 이 프로그램도 열 때마다 자동으로 새 버전이 됩니다.
// 데이터는 로그인 계정의 서버 저장소에 있어 그대로 이어집니다. 열어 주는 기능은 둘뿐입니다: ① 로그인 정보 저장(암호화) ② ‘내 컴퓨터에만 저장’용 정해진 폴더(내 문서\목회비서)의 데이터 파일 읽기·쓰기·백업.
'use strict';
const { app, BrowserWindow, Menu, dialog, session, shell, ipcMain, safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');
const localdata = require('./localdata');

// 개발 중 시험용: 설치본(app.isPackaged)에서는 아래 두 환경 변수를 무시한다.
const DEV = !app.isPackaged;
const SITE = 'https://ministry-secretary.pages.dev/';
const BASE = (DEV && process.env.MB_SITE) || SITE; // 시험용 주소(설치본에서는 항상 SITE)
const ORIGIN = new URL(BASE).origin;
const SMOKE = !app.isPackaged && process.env.MB_SMOKE; // 개발 중 시험용(설치본에서는 동작하지 않음)

// 이름이 ‘목회 비서’에서 ‘포네’로 바뀌었어도 로그인 상태·저장해 둔 로그인 정보가 이어지도록 프로그램 데이터 폴더는 예전 자리를 그대로 쓴다.
if (process.platform === 'win32') app.setPath('userData', path.join(app.getPath('appData'), '목회 비서'));
app.setAppUserModelId('app.ministry-secretary.desktop');
// 서버에 보내는 브라우저 표식(User-Agent)에 한글 프로그램 이름이 들어가면 일부 요청이 실패하므로 영문만 남긴다.
app.userAgentFallback = app.userAgentFallback.replace(/ [^ ]*[^\x00-\x7F][^ ]*\/[\d.]+/g, '');
if (!app.requestSingleInstanceLock()) { app.quit(); }

let win = null;

// ---- 로그인 정보 저장(사용자가 로그인 화면에서 ‘이 컴퓨터에 저장’을 고른 경우만) ----
// Windows 사용자 계정으로 암호화(safeStorage, DPAPI)해 프로그램 데이터 폴더에 둔다. 다른 Windows 사용자는 풀 수 없다.
// 요청은 포네 사이트 화면에서 온 것만 받는다.
const credFile = () => path.join(app.getPath('userData'), 'login.bin');
const fromSite = e => { try { return new URL(e.senderFrame.url).origin === ORIGIN; } catch (err) { return false; } };
function registerCred() {
  ipcMain.handle('cred:available', e => fromSite(e) && safeStorage.isEncryptionAvailable());
  ipcMain.handle('cred:get', e => {
    if (!fromSite(e) || !safeStorage.isEncryptionAvailable()) return null;
    try { const j = JSON.parse(safeStorage.decryptString(fs.readFileSync(credFile()))); return typeof j.email === 'string' && typeof j.password === 'string' ? j : null; } catch (err) { return null; }
  });
  ipcMain.handle('cred:save', (e, email, password) => {
    if (!fromSite(e) || !safeStorage.isEncryptionAvailable() || typeof email !== 'string' || typeof password !== 'string' || email.length > 254 || password.length > 128 || !email || !password) return false;
    fs.writeFileSync(credFile(), safeStorage.encryptString(JSON.stringify({ email, password }))); return true;
  });
  ipcMain.handle('cred:clear', e => { if (!fromSite(e)) return false; try { fs.unlinkSync(credFile()); } catch (err) { /* 없으면 그만 */ } return true; });
}

// ---- 내 컴퓨터에만 저장(사용자가 시작 화면에서 고른 경우만) ----
// 정해진 폴더(내 문서\목회비서)의 data.json과 backup 폴더만 다룬다. 경로·파일 이름은 바깥에서 받지 않고(백업 이름은 형식 검사), 요청은 포네 사이트 화면에서 온 것만 받는다.
let LD = null; const ld = () => LD || (LD = localdata.create((DEV && process.env.MB_DATA_DIR) || path.join(app.getPath('documents'), '목회비서')));
const NO = { ok: false, error: '허용되지 않은 요청이에요.' };
function registerLocal() {
  ipcMain.handle('ld:info', e => (fromSite(e) ? ld().info() : NO));
  ipcMain.handle('ld:read', e => (fromSite(e) ? ld().read() : NO));
  ipcMain.handle('ld:write', (e, state) => (fromSite(e) ? ld().write(state) : NO));
  ipcMain.on('ld:writeSync', (e, state) => { e.returnValue = fromSite(e) ? ld().write(state) : NO; }); // 창을 닫는 순간 마지막 저장용
  ipcMain.handle('ld:backup', e => (fromSite(e) ? ld().backupNow() : NO));
  ipcMain.handle('ld:list', e => (fromSite(e) ? ld().list() : NO));
  ipcMain.handle('ld:readBackup', (e, name) => (fromSite(e) ? ld().readBackup(name) : NO));
  ipcMain.handle('ld:open', async e => { if (!fromSite(e)) return NO; try { fs.mkdirSync(ld().dir, { recursive: true }); const err = await shell.openPath(ld().dir); return err ? { ok: false, error: err } : { ok: true }; } catch (err) { return { ok: false, error: String(err.message || err) }; } });
}

// 사이트 밖 주소는 이 창에서 열지 않고, http(s)만 기본 브라우저로 넘긴다.
function openExternal(url) { try { const u = new URL(url); if (u.protocol === 'https:' || u.protocol === 'http:') shell.openExternal(u.toString()); } catch (e) { /* 잘못된 주소는 무시 */ } }

function buildMenu() {
  const about = () => dialog.showMessageBox(win, { type: 'info', title: '포네', message: '포네 데스크톱', detail: `프로그램 ${app.getVersion()}\n화면과 기능은 사이트(${SITE})를 불러오며, 사이트 버전은 설정 화면에서 볼 수 있어요.\n데이터는 로그인한 계정의 서버에 저장돼요.` });
  // 맥은 맨 왼쪽에 프로그램 이름 메뉴가 있어야 한다(⌘Q 종료, 가리기 등)
  const macMenu = process.platform === 'darwin' ? [{ label: app.name, submenu: [{ label: '포네 정보', click: about }, { type: 'separator' }, { role: 'hide', label: '포네 가리기' }, { role: 'hideOthers', label: '다른 것 가리기' }, { role: 'unhide', label: '모두 보기' }, { type: 'separator' }, { role: 'quit', label: '포네 종료' }] }] : [];
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...macMenu,
    { label: '파일', submenu: [{ label: '새로 고침', accelerator: 'CmdOrCtrl+R', click: () => win && win.webContents.reload() }, { type: 'separator' }, { label: '종료', role: 'quit' }] },
    { label: '편집', submenu: [{ role: 'undo', label: '실행 취소' }, { role: 'redo', label: '다시 실행' }, { type: 'separator' }, { role: 'cut', label: '잘라내기' }, { role: 'copy', label: '복사' }, { role: 'paste', label: '붙여넣기' }, { role: 'selectAll', label: '모두 선택' }] },
    { label: '보기', submenu: [{ role: 'zoomIn', label: '확대' }, { role: 'zoomOut', label: '축소' }, { role: 'resetZoom', label: '원래 크기' }, { type: 'separator' }, { role: 'togglefullscreen', label: '전체 화면' }] },
    { label: '도움말', submenu: [{ label: '프로그램 정보', click: about }] },
  ]));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 420, minHeight: 600, title: '포네', backgroundColor: '#d3d8ca', autoHideMenuBar: true, show: !SMOKE,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, spellcheck: false, devTools: !app.isPackaged, preload: path.join(__dirname, 'preload.js') },
  });
  win.webContents.setUserAgent(`${win.webContents.getUserAgent()} MokhoeBiseoDesktop/${app.getVersion()}`);
  win.webContents.setWindowOpenHandler(({ url }) => { openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { let ok = false; try { const u = new URL(url); ok = u.origin === ORIGIN || (u.protocol === 'file:' && u.pathname.endsWith('/offline.html')); } catch (err) { ok = false; } if (!ok) { e.preventDefault(); openExternal(url); } });
  win.webContents.on('did-fail-load', (e, code, desc, url, isMain) => { if (isMain && code !== -3) win.loadFile(path.join(__dirname, 'offline.html'), { query: { to: SITE } }); }); // -3 = 사용자가 취소
  win.on('closed', () => { win = null; });
  win.loadURL(BASE);
  if (SMOKE) {
    win.webContents.on('did-finish-load', async () => {
      try { const r = await win.webContents.executeJavaScript('JSON.stringify({title: document.title, desktopUA: navigator.userAgent.includes("MokhoeBiseoDesktop/"), url: location.href, hasApp: !!document.getElementById("main")})'); fs.writeFileSync(SMOKE, r); } catch (err) { fs.writeFileSync(SMOKE, 'ERR ' + err.message); }
      app.quit();
    });
  }
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('web-contents-created', (e, contents) => { contents.on('will-attach-webview', ev => ev.preventDefault()); });
app.whenReady().then(() => {
  // 허용하는 것은 ‘알림’(할 일 시간 알림) 하나뿐이고, 포네 사이트에서 온 요청일 때만 허용한다. 카메라·위치 등은 모두 거부(영수증 사진은 파일 선택으로 올림).
  const allowed = (permission, url) => { if (permission !== 'notifications') return false; try { return new URL(url).origin === ORIGIN; } catch (e) { return false; } };
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb, details) => cb(allowed(permission, (details && details.requestingUrl) || wc.getURL())));
  session.defaultSession.setPermissionCheckHandler((wc, permission, requestingOrigin) => allowed(permission, requestingOrigin));
  registerCred(); registerLocal(); buildMenu(); createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { app.quit(); });
