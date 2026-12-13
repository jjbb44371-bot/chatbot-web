"use strict";
/* Giao diện Coding Agent: một trang HTML riêng (/code.html) trong cùng ứng dụng chatbot,
   đăng nhập dùng chung tài khoản (localStorage cùng origin), gửi nhiệm vụ qua SSE tới /api/coding/*. */

const $ = (id) => document.getElementById(id);

const loginView = $("loginView");
const workbenchView = $("workbenchView");
const loginForm = $("loginForm");
const loginUsername = $("loginUsername");
const loginPassword = $("loginPassword");
const loginError = $("loginError");
const loginSubmit = $("loginSubmit");
const workspaceInput = $("workspaceInput");
const profileSelect = $("profileSelect");
const modeSelect = $("modeSelect");
const modeWarning = $("modeWarning");
const modelSelect = $("modelSelect");
const sessionList = $("sessionList");
const newSessionBtn = $("newSessionBtn");
const sessionsToggleBtn = $("sessionsToggleBtn");
const sessionsBackdrop = $("sessionsBackdrop");
const currentSessionLabel = $("currentSessionLabel");
const fileActivityBar = $("fileActivityBar");
const fileActivityText = $("fileActivityText");
const previewPanel = $("previewPanel");
const browserPanel = $("browserPanel");
const browserShot = $("browserShot");
const browserStatus = $("browserStatus");
const browserMeta = $("browserMeta");
const browserSnapshotText = $("browserSnapshotText");
const browserUnsupported = $("browserUnsupported");
const browserTakeBtn = $("browserTakeBtn");
const browserReleaseBtn = $("browserReleaseBtn");
const browserTypeInput = $("browserTypeInput");
const previewFrame = $("previewFrame");
const previewUrlLabel = $("previewUrlLabel");
const previewPickBtn = $("previewPickBtn");
const previewRefreshBtn = $("previewRefreshBtn");
const previewOpenBtn = $("previewOpenBtn");
const previewCloseBtn = $("previewCloseBtn");
const previewCommentBar = $("previewCommentBar");
const previewPickedChip = $("previewPickedChip");
const previewCommentInput = $("previewCommentInput");
const previewSendBtn = $("previewSendBtn");
const previewCancelPickBtn = $("previewCancelPickBtn");
const timeline = $("timeline");
const commandPalette = $("commandPalette");
const filePalette = $("filePalette");
const modelPickerBtn = $("modelPickerBtn");
const modelPickerLabel = $("modelPickerLabel");
const modelPickerPanel = $("modelPickerPanel");
const modelPickerList = $("modelPickerList");
const modelSearch = $("modelSearch");
const modelPickerWrap = $("modelPickerWrap");
const openCommandsBtn = $("openCommandsBtn");
const composerForm = $("composerForm");
const taskInput = $("taskInput");
const sendBtn = $("sendBtn");
const stopBtn = $("stopBtn");
const userChip = $("userChip");
const logoutBtn = $("logoutBtn");
const backToChat = $("backToChat");
const chatLinkForRegister = $("chatLinkForRegister");
const statusText = $("statusText");

backToChat.href = "/";
chatLinkForRegister.href = "/";

let token = "";
try { token = localStorage.getItem("nvchat_authToken") || ""; } catch (e) {}
let currentUser = null;
try {
  const rawUser = localStorage.getItem("nvchat_currentUser");
  if (rawUser) currentUser = parseStoredUser(rawUser);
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
