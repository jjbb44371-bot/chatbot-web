"use strict";
/* Giao diện Coding Agent: một trang HTML riêng (/code.html) trong cùng ứng dụng chatbot,
   đăng nhập dùng chung tài khoản (localStorage cùng origin), gửi nhiệm vụ qua SSE tới /api/coding/*. */

const codeEl = (id) => document.getElementById(id);

const loginView = codeEl("loginView");
const workbenchView = codeEl("workbenchView");
const loginForm = codeEl("loginForm");
const loginUsername = codeEl("loginUsername");
const loginPassword = codeEl("loginPassword");
const loginError = codeEl("loginError");
const loginSubmit = codeEl("loginSubmit");
const workspaceInput = codeEl("workspaceInput");
const profileSelect = codeEl("profileSelect");
const modeSelect = codeEl("modeSelect");
const modeWarning = codeEl("modeWarning");
const modelSelect = codeEl("codeModelSelect");
const sessionList = codeEl("codeSessionList");
const newSessionBtn = codeEl("newSessionBtn");
const sessionsToggleBtn = codeEl("sessionsToggleBtn");
const sessionsBackdrop = codeEl("sessionsBackdrop");
const currentSessionLabel = codeEl("currentSessionLabel");
const fileActivityBar = codeEl("fileActivityBar");
const fileActivityText = codeEl("fileActivityText");
const previewPanel = codeEl("previewPanel");
const browserPanel = codeEl("browserPanel");
const browserShot = codeEl("browserShot");
const browserStatus = codeEl("browserStatus");
const browserMeta = codeEl("browserMeta");
const browserSnapshotText = codeEl("browserSnapshotText");
const browserUnsupported = codeEl("browserUnsupported");
const browserTakeBtn = codeEl("browserTakeBtn");
const browserReleaseBtn = codeEl("browserReleaseBtn");
const browserTypeInput = codeEl("browserTypeInput");
const previewFrame = codeEl("previewFrame");
const previewUrlLabel = codeEl("previewUrlLabel");
const previewPickBtn = codeEl("previewPickBtn");
const previewRefreshBtn = codeEl("previewRefreshBtn");
const previewOpenBtn = codeEl("previewOpenBtn");
const previewCloseBtn = codeEl("previewCloseBtn");
const previewCommentBar = codeEl("previewCommentBar");
const previewPickedChip = codeEl("previewPickedChip");
const previewCommentInput = codeEl("previewCommentInput");
const previewSendBtn = codeEl("previewSendBtn");
const previewCancelPickBtn = codeEl("previewCancelPickBtn");
const timeline = codeEl("timeline");
const commandPalette = codeEl("commandPalette");
const filePalette = codeEl("filePalette");
const modelPickerBtn = codeEl("codeModelPickerBtn");
const modelPickerLabel = codeEl("codeModelPickerLabel");
const modelPickerPanel = codeEl("modelPickerPanel");
const modelPickerList = codeEl("modelPickerList");
const modelSearch = codeEl("modelSearch");
const modelPickerWrap = codeEl("modelPickerWrap");
const openCommandsBtn = codeEl("openCommandsBtn");
const composerForm = codeEl("composerForm");
const taskInput = codeEl("taskInput");
const sendBtn = codeEl("codeSendBtn");
const stopBtn = codeEl("codeStopBtn");
const userChip = codeEl("codeUserChip");
const logoutBtn = codeEl("codeLogoutBtn");
const backToChat = codeEl("backToChat");
const chatLinkForRegister = codeEl("chatLinkForRegister");
const statusText = codeEl("codeStatusText");

backToChat.href = "/";
chatLinkForRegister.href = "/";

let token = "";
try { token = localStorage.getItem("nvchat_authToken") || ""; } catch (e) {}
let codeCurrentUser = null;
try {
  const rawUser = localStorage.getItem("nvchat_currentUser");
  if (rawUser) codeCurrentUser = parseStoredUser(rawUser);
} catch (e) {}

let currentSessionId = null;
let sessionsCache = [];
let customCommands = [];
let paletteItems = [];
let recentModels = [];
let favModels = [];
try { recentModels = JSON.parse(localStorage.getItem("coding_recent_models") || "[]"); } catch (e) { recentModels = []; }
try { favModels = JSON.parse(localStorage.getItem("coding_fav_models") || "[]"); } catch (e) { favModels = []; }
if (!Array.isArray(recentModels)) recentModels = [];
if (!Array.isArray(favModels)) favModels = [];
let workspaceFiles = [];
let workspaceFilesFor = "";
let fileItems = [];
let fileIndex = 0;
let paletteIndex = 0;
let savedModel = "";
let isStreaming = false;
let abortController = null;
let assistantBubble = null;
let streamReloadSessions = null;
const toolCards = new Map();
const approvalCards = new Map();
const questionCards = new Map();
const jobPollers = new Map();
