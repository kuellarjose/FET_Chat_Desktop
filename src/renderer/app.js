// Firebase modular
import {
  initializeApp
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js';
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  addDoc,
  query,
  orderBy,
  serverTimestamp,
  onSnapshot,
  updateDoc,
  deleteDoc,
  where
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';

// ====== DOM ======
const authSection = document.getElementById('auth-section');
const appSection = document.getElementById('app-section');
const passphraseSection = document.getElementById('passphrase-section');
const authStatus = document.getElementById('auth-status');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const loginBtn = document.getElementById('loginBtn');
const registerBtn = document.getElementById('registerBtn');
const setPassBtn = document.getElementById('setPassBtn'); // ya no se usa pero lo dejamos por si está en HTML
// Referencias del buscador por correo (Parche B)
const emailSearchInput  = document.getElementById('emailSearchInput');
const emailSearchBtn    = document.getElementById('emailSearchBtn');
const emailSearchResult = document.getElementById('emailSearchResult');
const goToRegisterBtn = document.getElementById('goToRegisterBtn');
const goToLoginBtn    = document.getElementById('goToLoginBtn');
const registerSection = document.getElementById('register-section');
const regName         = document.getElementById('regName');
const regEmail        = document.getElementById('regEmail');
const regPassword     = document.getElementById('regPassword');
const regPassword2    = document.getElementById('regPassword2');
const registerError   = document.getElementById('register-error');
const passphraseInput = document.getElementById('passphrase');
const logoutBtn = document.getElementById('logoutBtn');

const usersList = document.getElementById('users');
const groupsList = document.getElementById('groups');
const messagesDiv = document.getElementById('messages');
const messageInput = document.getElementById('messageInput');
const sendBtn = document.getElementById('sendBtn');
const chatWithTitle = document.getElementById('chat-with');
const callBtn = document.getElementById('callBtn');
const clearChatBtn = document.getElementById('clearChatBtn');
const fileInput = document.getElementById('fileInput');
const fileLabel = document.getElementById('fileLabel');
const searchInput = document.getElementById('searchInput');
const createGroupBtn = document.getElementById('createGroupBtn');
const downloadChatBtn = document.getElementById('downloadChatBtn'); // por si lo tienes en HTML

// Tabs
const tabs = document.querySelectorAll('.tab');
const contactsTab = document.getElementById('contacts-tab');
const groupsTab = document.getElementById('groups-tab');

// Call elements
const callArea = document.getElementById('call-area');
const callDragHandle = document.getElementById('callDragHandle');
const minimizeCallBtn = document.getElementById('minimizeCallBtn');
const closeCallBtn = document.getElementById('closeCallBtn');
const localVideo = document.getElementById('localVideo');
const remoteVideo = document.getElementById('remoteVideo');
const hangupBtn = document.getElementById('hangupBtn');
const acceptBtn = document.getElementById('acceptBtn');
const rejectBtn = document.getElementById('rejectBtn');
const callDuration = document.getElementById('call-duration');

// MODAL GRUPO
const createGroupModal = document.getElementById('createGroupModal');
const groupNameInput = document.getElementById('groupName');
const membersList = document.getElementById('membersList');
const saveGroupBtn = document.getElementById('saveGroupBtn');
const cancelGroupBtn = document.getElementById('cancelGroupBtn');
const closeModalBtn = document.querySelector('.close-modal');

// SPLASH
const splashScreen = document.getElementById('splash-screen');

// VISOR DE IMÁGENES
const imageViewerModal = document.createElement('div');
imageViewerModal.id = 'imageViewerModal';
imageViewerModal.className = 'image-viewer-modal hidden';
imageViewerModal.innerHTML = `
  <div class="image-viewer-content">
    <button class="image-viewer-close">✕</button>
    <img id="viewerImage" src="" alt="Imagen">
  </div>
`;
document.body.appendChild(imageViewerModal);

const viewerImage = document.getElementById('viewerImage');
const closeViewer = imageViewerModal.querySelector('.image-viewer-close');
closeViewer.addEventListener('click', () => {
  imageViewerModal.classList.add('hidden');
  viewerImage.src = '';
});
imageViewerModal.addEventListener('click', (e) => {
  if (e.target === imageViewerModal) {
    imageViewerModal.classList.add('hidden');
    viewerImage.src = '';
  }
});
function openImageViewer(imageSrc) {
  viewerImage.src = imageSrc;
  imageViewerModal.classList.remove('hidden');
}

// ====== STATE ======
let appConfig = null,
  firebaseApp = null,
  auth = null,
  db = null;
let currentUser = null,
  currentPeer = null,
  currentChatId = null;
let unsubscribeMessages = null;
let unsubscribeUsers = null;
let unsubscribeGroups = null;
let messageDomMap = new Map();
let selectedFile = null;
let allUsers = [];
let allGroups = [];
let isGroupChat = false;
let currentGroupId = null;
let forceObsVideo = false;

// WebRTC
let pc = null,
  localStream = null;
let callUnsub = null,
  offerCandidatesUnsub = null,
  answerCandidatesUnsub = null;
let isInCall = false;
let callStartTime = null;
let callDurationInterval = null;
let isCallInitiator = false;
let pcLocalSetup = false;
let activeCallDocRef = null; // referencia real al documento de la llamada activa
// Tema
let currentTheme = localStorage.getItem('fet_theme') || 'light';
let isRegistering = false; // evita que el registro abra la app automáticamente

// ====== UTILS ======
const sortIds = (a, b) => [a, b].sort().join('_');
const chatIdFor = (u1, u2) => `chat_${sortIds(u1, u2)}`;
const callIdFor = (u1, u2) => `call_${sortIds(u1, u2)}`;

function formatMessageTime(timestamp) {
  if (!timestamp) return '';
  const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
  const hours = date.getHours().toString().padStart(2, '0');
  const minutes = date.getMinutes().toString().padStart(2, '0');
  return `${hours}:${minutes}`;
}

function applyTheme(theme) {
  document.body.classList.remove('light-theme', 'dark-theme');
  document.body.classList.add(`${theme}-theme`);
  localStorage.setItem('fet_theme', theme);
  currentTheme = theme;
  const themeBtn = document.getElementById('themeToggle');
  if (themeBtn) {
    themeBtn.textContent = theme === 'dark' ? '☀️' : '🌙';
  }
}

function toggleTheme() {
  const newTheme = currentTheme === 'light' ? 'dark' : 'light';
  applyTheme(newTheme);
}

// ====== CONFIG ======
async function loadConfig() {
  // Intenta ruta desktop (Electron), si falla intenta ruta web
  let res = await fetch('../../config/app.config.json').catch(() => null);
  if (!res || !res.ok) {
    res = await fetch('./app_config.json').catch(() => null);
  }
  if (!res || !res.ok) throw new Error('No se pudo cargar configuración');
  appConfig = await res.json();
}

// ====================================================
// ===============  BLOQUE E2EE  ======================
// ====================================================

// 🔐 Clave fija para TODA la app (mínimo 8 caracteres)
const FIXED_PASSPHRASE = 'ChatFet2025!';
let e2eeBundle = null;

function deriveKeyFromPassphrase(passphrase) {
  const passBytes = nacl.util.decodeUTF8(passphrase);
  const hash = nacl.hash(passBytes);
  const key = hash.slice(0, nacl.secretbox.keyLength);
  return { key: nacl.util.encodeBase64(key) };
}

async function encryptPayload(payload) {
  if (!e2eeBundle || !e2eeBundle.key) return null;
  const key = nacl.util.decodeBase64(e2eeBundle.key);
  const nonce = nacl.randomBytes(nacl.secretbox.nonceLength);
  const plaintext = nacl.util.decodeUTF8(JSON.stringify(payload));
  const box = nacl.secretbox(plaintext, nonce, key);
  return {
    nonce: nacl.util.encodeBase64(nonce),
    ciphertext: nacl.util.encodeBase64(box)
  };
}

async function decryptPayload(ciphertextB64, nonceB64) {
  if (!e2eeBundle || !e2eeBundle.key) return null;
  const key = nacl.util.decodeBase64(e2eeBundle.key);
  const nonce = nacl.util.decodeBase64(nonceB64);
  const box = nacl.util.decodeBase64(ciphertextB64);
  const opened = nacl.secretbox.open(box, nonce, key);
  if (!opened) throw new Error('No se pudo descifrar');
  const jsonStr = nacl.util.encodeUTF8(opened);
  return JSON.parse(jsonStr);
}
// ====== NOTIFICACIONES ======
let unreadCount = 0;
const originalTitle = document.title;

function updateUnreadBadge(add) {
  unreadCount += add;
  document.title = unreadCount > 0 ? `(${unreadCount}) ${originalTitle}` : originalTitle;
}

function resetUnreadBadge() {
  unreadCount = 0;
  document.title = originalTitle;
}

// Sonido de notificación (beep simple con Web Audio API)
function playNotificationSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(660, ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.3);
  } catch (_) {}
}

// Pedir permiso de notificaciones al iniciar sesión
function requestNotificationPermission() {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }
}

// ====================================================
// ===============  SUBSCRIBE MENSAJES  ===============
// ====================================================
async function subscribeMessages() {
  if (unsubscribeMessages) unsubscribeMessages();
  messagesDiv.innerHTML = '';
  messageDomMap = new Map();

  if (!currentUser) return;

  let qRef;

  if (isGroupChat && currentGroupId) {
    // Grupos: igual que antes
    qRef = query(
      collection(db, 'groups', currentGroupId, 'messages'),
      orderBy('createdAt', 'asc')
    );
  } else if (currentPeer) {
    // Chat 1 a 1
    const cid = currentChatId || chatIdFor(currentUser.uid, currentPeer.uid);

    // Leemos el "estado" de este usuario en este chat
    const stateRef = doc(db, 'chats', cid, 'states', currentUser.uid);
    let clearedAt = null;
    try {
      const stateSnap = await getDoc(stateRef);
      if (stateSnap.exists()) {
        const data = stateSnap.data();
        clearedAt = data.clearedAt || null;
      }
    } catch (e) {
      console.warn('No se pudo leer estado de chat:', e);
    }

    const msgsRef = collection(db, 'chats', cid, 'messages');

    if (clearedAt) {
      // Solo mensajes posteriores al último "vaciar chat" de ESTE usuario
      qRef = query(
        msgsRef,
        where('createdAt', '>', clearedAt),
        orderBy('createdAt', 'asc')
      );
    } else {
      qRef = query(msgsRef, orderBy('createdAt', 'asc'));
    }
  } else {
    return;
  }
  unsubscribeMessages = onSnapshot(qRef, (snap) => {
    snap.docChanges().forEach(async (c) => {
      const m = c.doc.data();
      const id = c.doc.id;

      // ====== NUEVO MENSAJE ======
      if (c.type === 'added') {
        const who = m.sender === currentUser.uid ? 'me' : 'peer';
        const msgDiv = document.createElement('div');
        msgDiv.className = who === 'me' ? 'message me' : 'message peer';
        msgDiv.dataset.msgId = id;

        const contentDiv = document.createElement('div');

        // Nombre del remitente en grupos
        if (isGroupChat && who === 'peer' && m.senderName) {
          const senderLabel = document.createElement('span');
          senderLabel.className = 'msg-sender-name';
          senderLabel.textContent = m.senderName;
          contentDiv.appendChild(senderLabel);
        }

        // contenido cifrado o no
        if (m.e2ee && m.ciphertext && m.nonce) {
          if (e2eeBundle && e2eeBundle.key) {
            try {
              const dec = await decryptPayload(m.ciphertext, m.nonce);
              if (dec.text) {
                const textP = document.createElement('p');
                textP.textContent = dec.text;
                contentDiv.appendChild(textP);
              }
              if (dec.fileData) {
                if (dec.fileType && dec.fileType.startsWith('image/')) {
                  const imgWrapper = document.createElement('div');
                  imgWrapper.className = 'image-attachment';

                  const img = document.createElement('img');
                  img.src = dec.fileData;
                  img.alt = dec.fileName;
                  img.className = 'message-image';
                  img.addEventListener('click', (e) => {
                    e.stopPropagation();
                    openImageViewer(dec.fileData);
                  });

                  const downloadBtn = document.createElement('button');
                  downloadBtn.className = 'image-download-btn';
                  downloadBtn.textContent = 'Descargar imagen';
                  downloadBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    downloadFile(dec.fileData, dec.fileName || 'imagen');
                  });

                  imgWrapper.appendChild(img);
                  imgWrapper.appendChild(downloadBtn);
                  contentDiv.appendChild(imgWrapper);
                } else {
                  const fileDiv = document.createElement('div');
                  fileDiv.className = 'file-attachment';
                  const downloadBtn = document.createElement('button');
                  downloadBtn.className = 'file-download-btn';
                  downloadBtn.textContent = dec.fileName || 'Descargar archivo';
                  downloadBtn.addEventListener('click', () => {
                    downloadFile(dec.fileData, dec.fileName || 'archivo');
                  });
                  fileDiv.appendChild(document.createTextNode('📎 '));
                  fileDiv.appendChild(downloadBtn);
                  contentDiv.appendChild(fileDiv);
                }
              }
            } catch (e) {
              const textP = document.createElement('p');
              textP.textContent = '🔒 Mensaje cifrado (no se pudo descifrar)';
              contentDiv.appendChild(textP);
            }
          } else {
            const textP = document.createElement('p');
            textP.textContent = '🔒 Mensaje cifrado (clave no inicializada)';
            contentDiv.appendChild(textP);
          }
        } else {
          if (m.text) {
            const textP = document.createElement('p');
            textP.textContent = m.text;
            contentDiv.appendChild(textP);
          }
          if (m.fileData) {
            if (m.fileType && m.fileType.startsWith('image/')) {
              const imgWrapper = document.createElement('div');
              imgWrapper.className = 'image-attachment';

              const img = document.createElement('img');
              img.src = m.fileData;
              img.alt = m.fileName;
              img.className = 'message-image';
              img.addEventListener('click', (e) => {
                e.stopPropagation();
                openImageViewer(m.fileData);
              });

              const downloadBtn = document.createElement('button');
              downloadBtn.className = 'image-download-btn';
              downloadBtn.textContent = 'Descargar imagen';
              downloadBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                downloadFile(m.fileData, m.fileName || 'imagen');
              });

              imgWrapper.appendChild(img);
              imgWrapper.appendChild(downloadBtn);
              contentDiv.appendChild(imgWrapper);
            } else {
              const fileDiv = document.createElement('div');
              fileDiv.className = 'file-attachment';
              const downloadBtn = document.createElement('button');
              downloadBtn.className = 'file-download-btn';
              downloadBtn.textContent = m.fileName || 'Descargar archivo';
              downloadBtn.addEventListener('click', () => {
                downloadFile(m.fileData, m.fileName || 'archivo');
              });
              fileDiv.appendChild(document.createTextNode('📎 '));
              fileDiv.appendChild(downloadBtn);
              contentDiv.appendChild(fileDiv);
            }
          }
        }

        const timeSpan = document.createElement('span');
        timeSpan.className = 'message-time';
        timeSpan.textContent = formatMessageTime(m.createdAt);
        contentDiv.appendChild(timeSpan);

        if (who === 'me') {
          const statusSpan = document.createElement('span');
          statusSpan.className = 'message-status';
          if (m.readAt) {
            statusSpan.textContent = '✔✔';
            statusSpan.classList.add('read');
          } else if (m.deliveredAt) {
            statusSpan.textContent = '✔✔';
          } else {
            statusSpan.textContent = '✔';
          }
          timeSpan.appendChild(statusSpan);
        } else {
          // ── Notificación + sonido ──
          if (document.hidden || !document.hasFocus()) {
            // Notificación push del navegador
            if (Notification.permission === 'granted') {
              const notifTitle = isGroupChat
                ? `${m.senderName || 'Alguien'} en ${chatWithTitle.textContent}`
                : `Nuevo mensaje de ${currentPeer?.displayName || 'Contacto'}`;
              const notif = new Notification(notifTitle, {
                body: '💬 Nuevo mensaje',
                icon: './assets/fet-logo.jpg',
                tag: 'chatfet-msg'
              });
              notif.onclick = () => window.focus();
            }
            // Sonido
            playNotificationSound();
          }
          // Badge en el título
          updateUnreadBadge(1);
          const toUpdate = {};
          if (!m.deliveredAt) toUpdate.deliveredAt = serverTimestamp();
          if (!m.readAt) toUpdate.readAt = serverTimestamp();
          if (Object.keys(toUpdate).length > 0) {
            try {
              await updateDoc(c.doc.ref, toUpdate);
            } catch (e) {
              console.warn('No se pudo marcar recibido/leído', e);
            }
          }
          // ── Fix 2: guardar al remitente en mis contactos automáticamente ──
          if (m.sender && m.sender !== currentUser.uid) {
            try {
              const senderRef = doc(db, 'contacts', currentUser.uid, 'list', m.sender);
              const senderSnap = await getDoc(senderRef);
              if (!senderSnap.exists()) {
                // Buscar datos del remitente en /users
                const senderUserSnap = await getDoc(doc(db, 'users', m.sender));
                if (senderUserSnap.exists()) {
                  const senderData = senderUserSnap.data();
                  await setDoc(senderRef, {
                    uid: senderData.uid,
                    email: senderData.email,
                    displayName: senderData.displayName || senderData.email,
                    addedAt: serverTimestamp()
                  });
                }
              }
            } catch (e) {
              console.warn('No se pudo guardar remitente como contacto:', e);
            }
          }
        }

        msgDiv.appendChild(contentDiv);
        messagesDiv.appendChild(msgDiv);
        messagesDiv.scrollTop = messagesDiv.scrollHeight;

        messageDomMap.set(id, msgDiv);
      }

      // ====== MODIFICADO (para las palomitas y la hora) ======
      if (c.type === 'modified') {
        const existing = messageDomMap.get(id);
        if (!existing) return;
        const data = c.doc.data();

        const timeSpan = existing.querySelector('.message-time');
        if (timeSpan) {
          const existingStatusSpan = timeSpan.querySelector('.message-status');
          const newTime = formatMessageTime(data.createdAt);
          timeSpan.textContent = newTime || '';
          if (existingStatusSpan) {
            timeSpan.appendChild(existingStatusSpan);
          }
        }

        if (data.sender !== currentUser.uid) return;

        let statusSpan = existing.querySelector('.message-status');
        if (!statusSpan && timeSpan) {
          const newSpan = document.createElement('span');
          newSpan.className = 'message-status';
          timeSpan.appendChild(newSpan);
          statusSpan = newSpan;
        }
        if (!statusSpan) return;

        if (data.readAt) {
          statusSpan.textContent = '✔✔';
          statusSpan.classList.add('read');
        } else if (data.deliveredAt) {
          statusSpan.textContent = '✔✔';
          statusSpan.classList.remove('read');
        } else {
          statusSpan.textContent = '✔';
          statusSpan.classList.remove('read');
        }
      }
    });
  });
}

// ====== DOWNLOAD HELPER ======
function downloadFile(dataUrl, fileName) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

// ====== DESCARGAR CHAT (TXT) ======
async function downloadCurrentChat() {
  if (!currentUser) {
    alert('Inicia sesión primero');
    return;
  }
  if (!currentPeer && !isGroupChat) {
    alert('Selecciona un chat o grupo primero');
    return;
  }

  try {
    let qRef;
    let fileNameBase = 'chat';

    if (isGroupChat && currentGroupId) {
      qRef = query(
        collection(db, 'groups', currentGroupId, 'messages'),
        orderBy('createdAt', 'asc')
      );
      fileNameBase = 'grupo_' + (chatWithTitle.textContent || 'grupo')
        .replace(/\s+/g, '_')
        .replace(/[^a-zA-Z0-9_]/g, '');
    } else if (currentPeer) {
      const cid = chatIdFor(currentUser.uid, currentPeer.uid);
      qRef = query(collection(db, 'chats', cid, 'messages'), orderBy('createdAt', 'asc'));
      fileNameBase =
        'chat_' +
        (currentPeer.displayName || currentPeer.email || cid)
          .replace(/\s+/g, '_')
          .replace(/[^a-zA-Z0-9_]/g, '');
    } else {
      alert('No hay chat seleccionado');
      return;
    }

    const snap = await getDocs(qRef);
    const lines = [];

    for (const docSnap of snap.docs) {
      const m = docSnap.data();
      const time = formatMessageTime(m.createdAt);
      const who =
        m.sender === currentUser.uid
          ? 'Yo'
          : isGroupChat
          ? 'Otro'
          : currentPeer.displayName || currentPeer.email || 'Contacto';

      let text = '';
      let hasFile = false;
      let fileName = '';
      let fileType = '';

      if (m.e2ee && m.ciphertext && m.nonce) {
        try {
          const dec = await decryptPayload(m.ciphertext, m.nonce);
          if (dec.text) text = dec.text;
          if (dec.fileData) {
            hasFile = true;
            fileName = dec.fileName || 'archivo';
            fileType = dec.fileType || '';
          }
        } catch (err) {
          text = '[Mensaje cifrado - no se pudo descifrar]';
        }
      } else {
        if (m.text) text = m.text;
        if (m.fileData) {
          hasFile = true;
          fileName = m.fileName || 'archivo';
          fileType = m.fileType || '';
        }
      }

      lines.push(`[${time}] ${who}: ${text || '(sin texto)'}`);
      if (hasFile) {
        lines.push(
          `    Archivo adjunto: ${fileName}${fileType ? ' (' + fileType + ')' : ''}`
        );
      }
    }

    const blob = new Blob([lines.join('\n')], {
      type: 'text/plain;charset=utf-8'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const now = new Date();
    const stamp =
      now.getFullYear().toString() +
      String(now.getMonth() + 1).padStart(2, '0') +
      String(now.getDate()).padStart(2, '0') +
      '_' +
      String(now.getHours()).padStart(2, '0') +
      String(now.getMinutes()).padStart(2, '0');
    a.download = `${fileNameBase}_${stamp}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch (e) {
    console.error(e);
    alert('No se pudo descargar el chat: ' + e.message);
  }
}

if (downloadChatBtn) {
  downloadChatBtn.addEventListener('click', downloadCurrentChat);
}

// ====== LOAD USERS & GROUPS ======
// ====== LOAD USERS & GROUPS ======
// PARCHE B: solo carga los contactos que el usuario ha agregado
async function loadUsers() {
  if (unsubscribeUsers) unsubscribeUsers();

  // Escucha la subcolección personal de contactos del usuario
  const contactsRef = collection(db, 'contacts', currentUser.uid, 'list');
  unsubscribeUsers = onSnapshot(contactsRef, (snap) => {
    usersList.innerHTML = '';
    allUsers = [];

    if (snap.empty) {
      // Lista vacía — mostrar mensaje de ayuda
      const li = document.createElement('li');
      li.textContent = '🔍 Busca un contacto por correo para chatear';
      li.style.cssText = 'color:var(--text-muted);font-size:13px;cursor:default;text-align:center;padding:20px 10px;';
      usersList.appendChild(li);
      return;
    }

    const seen = new Set();
    snap.forEach((d) => {
      const u = d.data();
      if (!u.uid || u.uid === currentUser.uid) return;
      if (seen.has(u.uid)) return;
      seen.add(u.uid);
      allUsers.push(u);
    });

    allUsers.forEach((u) => {
      const li = document.createElement('li');
      const name = u.displayName || u.email;
      li.dataset.initial = name.charAt(0).toUpperCase();
      li.dataset.searchName = name.toLowerCase(); // para búsqueda
      li.textContent = name;
      li.onclick = () => selectPeer(u);
      usersList.appendChild(li);
    });
  });
}
// PARCHE B: guarda un contacto en la lista personal del usuario
async function saveContact(peer) {
  try {
    const contactRef = doc(db, 'contacts', currentUser.uid, 'list', peer.uid);
    await setDoc(contactRef, {
      uid: peer.uid,
      email: peer.email,
      displayName: peer.displayName || peer.email,
      addedAt: serverTimestamp()
    }, { merge: true });
  } catch (e) {
    console.warn('No se pudo guardar contacto:', e);
  }
}

async function loadGroups() {
  if (unsubscribeGroups) unsubscribeGroups();
  const q = query(
    collection(db, 'groups'),
    where('members', 'array-contains', currentUser.uid)
  );
  unsubscribeGroups = onSnapshot(q, (snap) => {
    groupsList.innerHTML = '';
    allGroups = [];

    snap.forEach((d) => {
      const g = d.data();
      g.id = d.id;
      allGroups.push(g);
    });

    allGroups.sort((a, b) => {
      const ta = a.lastMessageAt
        ? a.lastMessageAt.toMillis
          ? a.lastMessageAt.toMillis()
          : 0
        : 0;
      const tb = b.lastMessageAt
        ? b.lastMessageAt.toMillis
          ? b.lastMessageAt.toMillis()
          : 0
        : 0;
      return tb - ta;
    });

    allGroups.forEach((g) => {
      const li = document.createElement('li');
      const nameSpan = document.createElement('span');
      nameSpan.textContent = g.name;
      li.appendChild(nameSpan);

      if (g.createdBy === currentUser.uid) {
        const delBtn = document.createElement('button');
        delBtn.textContent = '🗑';
        delBtn.className = 'group-delete-btn';
        delBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          deleteGroup(g);
        });
        li.appendChild(delBtn);
      }

      li.addEventListener('click', () => selectGroup(g));
      groupsList.appendChild(li);
    });
  });
}

async function deleteGroup(g) {
  if (!confirm('¿Eliminar este grupo y sus mensajes?')) return;
  try {
    const msgsRef = collection(db, 'groups', g.id, 'messages');
    const msgsSnap = await getDocs(msgsRef);
    const deletes = msgsSnap.docs.map((dd) => deleteDoc(dd.ref));
    await Promise.all(deletes);
    await deleteDoc(doc(db, 'groups', g.id));
  } catch (e) {
    alert('Error eliminando grupo: ' + e.message);
  }
}

// ====== SELECT CHAT / GROUP ======
async function selectPeer(peer) {
  resetUnreadBadge(); 
  currentPeer = peer;
  currentGroupId = null;
  isGroupChat = false;
  currentChatId = chatIdFor(currentUser.uid, currentPeer.uid);
  chatWithTitle.textContent = `Chat con: ${peer.displayName || peer.email}`;
  messageInput.disabled = false;
  sendBtn.disabled = false;
  callBtn.disabled = false;
  clearChatBtn.disabled = false;
  fileInput.disabled = false;
  subscribeTyping(peer.uid);

  // PARCHE B: guardar en la lista personal de contactos al iniciar un chat
  await saveContact(peer);

  await subscribeMessages();
  await listenIncomingCall();
}

async function selectGroup(group) {
  resetUnreadBadge();
  currentPeer = null;
  currentGroupId = group.id;
  isGroupChat = true;
  currentChatId = null;
  chatWithTitle.textContent = `Grupo: ${group.name}`;
  messageInput.disabled = false;
  sendBtn.disabled = false;
  callBtn.disabled = true;
  clearChatBtn.disabled = false;
  fileInput.disabled = false;

  await subscribeMessages();
}

// ====== SEND MESSAGE ======
async function sendMessageWithPayload(payload) {
 const base = {
    sender: auth.currentUser.uid,
    senderName: auth.currentUser.displayName || auth.currentUser.email,
    createdAt: serverTimestamp(),
    deliveredAt: serverTimestamp()
  };

  let toSave = { ...base };

  if (e2eeBundle && e2eeBundle.key) {
    const enc = await encryptPayload(payload);
    toSave.e2ee = true;
    toSave.ciphertext = enc.ciphertext;
    toSave.nonce = enc.nonce;
  } else {
    toSave = { ...toSave, ...payload };
  }

  if (isGroupChat) {
    await addDoc(collection(db, 'groups', currentGroupId, 'messages'), toSave);
    await updateDoc(doc(db, 'groups', currentGroupId), {
      lastMessageAt: serverTimestamp()
    });
 } else {
    const cid = chatIdFor(auth.currentUser.uid, currentPeer.uid);
    await addDoc(collection(db, 'chats', cid, 'messages'), toSave);

    // ── Guardar contacto mutuo al enviar el primer mensaje ──
    // A queda en contactos de B, B queda en contactos de A
    const myUid   = auth.currentUser.uid;
    const peerUid = currentPeer.uid;

    // Yo guardo al otro (ya lo hace saveContact en selectPeer, pero por si acaso)
    setDoc(
      doc(db, 'contacts', myUid, 'list', peerUid),
      { uid: peerUid, email: currentPeer.email, displayName: currentPeer.displayName || currentPeer.email, addedAt: serverTimestamp() },
      { merge: true }
    ).catch(() => {});

    // El otro me guarda a mí — esto es lo que faltaba
    const myData = {
      uid: myUid,
      email: auth.currentUser.email,
      displayName: auth.currentUser.displayName || auth.currentUser.email,
      addedAt: serverTimestamp()
    };
    setDoc(
      doc(db, 'contacts', peerUid, 'list', myUid),
      myData,
      { merge: true }
    ).catch(() => {});
  }
}

sendBtn.onclick = async () => {
  const text = messageInput.value.trim();

  if (!text && !selectedFile) return;
  if (!currentPeer && !isGroupChat) return;

  sendBtn.disabled = true;

  try {
    const payload = {};
    if (text) payload.text = text;

    if (selectedFile) {
      if (selectedFile.size > 5 * 1024 * 1024) {
        alert('Archivo muy grande. Máximo 5MB');
        selectedFile = null;
        fileInput.value = '';
        fileLabel.querySelector('.file-icon').textContent = '📎';
        sendBtn.disabled = false;
        return;
      }

      const reader = new FileReader();
      reader.onload = async (e) => {
        payload.fileData = e.target.result;
        payload.fileName = selectedFile.name;
        payload.fileType = selectedFile.type;

        await sendMessageWithPayload(payload);

        messageInput.value = '';
        selectedFile = null;
        fileInput.value = '';
        fileLabel.querySelector('.file-icon').textContent = '📎';
        sendBtn.disabled = false;
      };
      reader.readAsDataURL(selectedFile);
      return;
    }

    await sendMessageWithPayload(payload);
    messageInput.value = '';
  } catch (e) {
    alert('Error enviando: ' + e.message);
  } finally {
    sendBtn.disabled = false;
  }
};
// Enter para enviar mensaje
messageInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !sendBtn.disabled) {
    e.preventDefault();
    if (typingTimeout) clearTimeout(typingTimeout);
    setTyping(false);
    sendBtn.onclick();
  }
});

// Typing indicator al escribir
messageInput.addEventListener('input', () => {
  if (!currentChatId || isGroupChat) return;
  setTyping(true);
  if (typingTimeout) clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => setTyping(false), 3000);
});

fileInput.addEventListener('change', (e) => {
  selectedFile = e.target.files && e.target.files[0] ? e.target.files[0] : null;
  if (selectedFile) {
    const shortName =
      selectedFile.name.length > 10
        ? selectedFile.name.substring(0, 7) + '...'
        : selectedFile.name;
    fileLabel.querySelector('.file-icon').textContent = shortName;
  } else {
    fileLabel.querySelector('.file-icon').textContent = '📎';
  }
});
// ====== INDICADOR ESCRIBIENDO ======
let typingTimeout = null;
let typingUnsub = null;

async function setTyping(isTyping) {
  if (!currentChatId || !auth.currentUser || isGroupChat) return;
  const ref = doc(db, 'chats', currentChatId, 'typing', auth.currentUser.uid);
  try {
    if (isTyping) {
      await setDoc(ref, { t: serverTimestamp() }, { merge: true });
    } else {
      await deleteDoc(ref);
    }
  } catch (_) {}
}

function subscribeTyping(peerId) {
  if (typingUnsub) { typingUnsub(); typingUnsub = null; }
  if (!currentChatId || !peerId) return;
  const chatStatus = document.getElementById('chat-status');
  if (!chatStatus) return;

  const ref = doc(db, 'chats', currentChatId, 'typing', peerId);
  typingUnsub = onSnapshot(ref, (snap) => {
    if (!snap.exists()) { chatStatus.textContent = ''; return; }
    const data = snap.data();
    if (data && data.t && (Date.now() - data.t.toMillis()) < 4000) {
      chatStatus.innerHTML = `<span style="color:var(--primary);font-style:italic;font-size:12px;">✍️ escribiendo...</span>`;
    } else {
      chatStatus.textContent = '';
    }
  });
}
// ====== BUSCAR ======
searchInput.addEventListener('input', (e) => {
  const term = e.target.value.toLowerCase().trim();

  usersList.querySelectorAll('li').forEach((li) => {
    const name = li.dataset.searchName || li.textContent.toLowerCase();
    li.style.display = name.includes(term) ? '' : 'none';
  });

  groupsList.querySelectorAll('li').forEach((li) => {
    li.style.display = li.textContent.toLowerCase().includes(term) ? '' : 'none';
  });
});

// ====== CLEAR CHAT (SOLO PARA ESTE USUARIO) ======
clearChatBtn.addEventListener('click', async () => {
  if (!confirm('¿Vaciar este chat solo para ti? (El otro usuario seguirá viendo el historial)')) return;

  try {
    if (isGroupChat) {
      alert('En grupos aún no está implementado el vaciado solo para ti.');
      return;
    }

    if (!currentChatId || !currentUser) return;

    // Guardamos hasta qué momento este usuario “limpia” el chat
    const stateRef = doc(db, 'chats', currentChatId, 'states', currentUser.uid);
    await setDoc(
      stateRef,
      { clearedAt: serverTimestamp() },
      { merge: true }
    );

    // Limpiamos la vista local
    messagesDiv.innerHTML = '';
    messageDomMap = new Map();
  } catch (e) {
    console.error(e);
    alert('Error vaciando: ' + e.message);
  }
});


// ====== TABS ======
tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    tabs.forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    const name = tab.dataset.tab;
    if (name === 'contacts') {
      contactsTab.classList.remove('hidden');
      groupsTab.classList.add('hidden');
    } else {
      groupsTab.classList.remove('hidden');
      contactsTab.classList.add('hidden');
    }
  });
});

// ====== MODAL GRUPO ======
createGroupBtn.addEventListener('click', () => {
  createGroupModal.classList.remove('hidden');
  membersList.innerHTML = '';
  allUsers.forEach((u) => {
    const item = document.createElement('div');
    item.className = 'member-item';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.value = u.uid;
    const label = document.createElement('label');
    label.textContent = u.displayName || u.email;
    item.appendChild(cb);
    item.appendChild(label);
    membersList.appendChild(item);
  });
});
closeModalBtn.addEventListener('click', () => {
  createGroupModal.classList.add('hidden');
  groupNameInput.value = '';
});
cancelGroupBtn.addEventListener('click', () => {
  createGroupModal.classList.add('hidden');
  groupNameInput.value = '';
});
saveGroupBtn.addEventListener('click', async () => {
  const name = groupNameInput.value.trim();
  if (!name) {
    alert('Ingresa un nombre');
    return;
  }
  const selected = Array.from(
    membersList.querySelectorAll('input[type="checkbox"]:checked')
  ).map((cb) => cb.value);
  if (selected.length === 0) {
    alert('Elige al menos un miembro');
    return;
  }
  if (!selected.includes(currentUser.uid)) {
    selected.push(currentUser.uid);
  }
  saveGroupBtn.disabled = true;
  saveGroupBtn.textContent = 'Creando.';
  try {
    await addDoc(collection(db, 'groups'), {
      name,
      members: selected,
      createdBy: currentUser.uid,
      createdAt: serverTimestamp()
    });
    createGroupModal.classList.add('hidden');
    groupNameInput.value = '';
    await loadGroups();
    requestNotificationPermission();
  } catch (e) {
    alert('Error creando grupo: ' + e.message);
  } finally {
    saveGroupBtn.disabled = false;
    saveGroupBtn.textContent = 'Crear Grupo';
  }
});

// ===================================================================
// =====================  VIDEOLLAMADA  ==============================
// ===================================================================
let isDragging = false;
let offsetX = 0;
let offsetY = 0;

callDragHandle.addEventListener('mousedown', (e) => {
  isDragging = true;
  offsetX = e.clientX - callArea.offsetLeft;
  offsetY = e.clientY - callArea.offsetTop;
  callDragHandle.style.cursor = 'grabbing';
});
document.addEventListener('mousemove', (e) => {
  if (isDragging) {
    callArea.style.left = e.clientX - offsetX + 'px';
    callArea.style.top = e.clientY - offsetY + 'px';
  }
});
document.addEventListener('mouseup', () => {
  isDragging = false;
  callDragHandle.style.cursor = 'grab';
});

minimizeCallBtn.addEventListener('click', () => {
  callArea.classList.toggle('minimized');
});

closeCallBtn.addEventListener('click', async () => {
  await hangupCall();
});

async function initPeerConnection() {
  if (pc) return;
  pc = new RTCPeerConnection({
    iceServers: appConfig.iceServers
  });

  pc.onicecandidate = (event) => {
    if (event.candidate) {
      const candidateData = event.candidate.toJSON();
      const callId = callIdFor(auth.currentUser.uid, currentPeer.uid);
      if (isCallInitiator) {
        const candidatesRef = collection(db, 'calls', callId, 'offerCandidates');
        addDoc(candidatesRef, candidateData);
      } else {
        const candidatesRef = collection(db, 'calls', callId, 'answerCandidates');
        addDoc(candidatesRef, candidateData);
      }
    }
  };

  pc.ontrack = (event) => {
    if (event.streams && event.streams[0]) {
      remoteVideo.srcObject = event.streams[0];
    }
  };

  pcLocalSetup = true;
}

async function startLocalStream(forceObs = false) {
  const devices = await navigator.mediaDevices.enumerateDevices();
  const videoDevices = devices.filter((d) => d.kind === 'videoinput');

  let constraints = { video: true, audio: true };

  if (forceObs) {
    const obs = videoDevices.find(
      (d) => d.label && d.label.toLowerCase().includes('obs')
    );
    if (obs) {
      constraints = {
        video: {
          deviceId: { exact: obs.deviceId },
          width: { ideal: 640 },
          height: { ideal: 480 }
        },
        audio: { echoCancellation: true, noiseSuppression: true }
      };
    }
  }

  localStream = await navigator.mediaDevices.getUserMedia(constraints);
  localVideo.srcObject = localStream;
  localStream.getTracks().forEach((t) => pc.addTrack(t, localStream));
}

async function createCall() {
  if (!currentPeer) {
    alert('Selecciona un contacto primero');
    return;
  }

  // Si por algún motivo ya estamos en llamada, colgamos primero
  if (isInCall) {
    await hangupCall();
  }

  isCallInitiator = true;

  const callId = callIdFor(auth.currentUser.uid, currentPeer.uid);
  const callDocRef = doc(db, 'calls', callId);
  activeCallDocRef = callDocRef; // guardar referencia real

  await initPeerConnection();
  await startLocalStream(forceObsVideo);

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);

  await setDoc(callDocRef, {
    from: auth.currentUser.uid,
    to: currentPeer.uid,
    offer: {
      type: offer.type,
      sdp: offer.sdp
    },
    createdAt: serverTimestamp()
  });

  // El que llama escucha candidatos de respuesta
  const answerCandidatesRef = collection(db, 'calls', callId, 'answerCandidates');
  if (answerCandidatesUnsub) answerCandidatesUnsub();
  answerCandidatesUnsub = onSnapshot(answerCandidatesRef, async (snap) => {
    for (const change of snap.docChanges()) {
      if (change.type === 'added') {
        const data = change.doc.data();
        if (data) {
          const candidate = new RTCIceCandidate(data);
          await pc.addIceCandidate(candidate);
        }
      }
    }
  });

  // Mostrar ventana de llamada
  callArea.classList.remove('hidden');
  isInCall = true;
  callStartTime = Date.now();
  startCallTimer();

  // 👇 AQUÍ ESTABA EL PROBLEMA
  // También el que llama debe reaccionar si el otro cuelga (se borra el doc)
  if (callUnsub) callUnsub();
  callUnsub = onSnapshot(callDocRef, async (snap) => {
    // Si el documento de la llamada desaparece, significa que el otro colgó
    if (!snap.exists()) {
      if (isInCall) {
        await hangupCall();
      }
      return;
    }

    const data = snap.data();
    if (!data) return;

    // Cuando llega la respuesta del contacto
    if (data.answer && !pc.currentRemoteDescription) {
      await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
    }
  });
}
// ====== LISTENER GLOBAL DE LLAMADAS ENTRANTES ======
// Corre desde que el usuario inicia sesión.
// Detecta cualquier llamada entrante sin importar qué contacto esté seleccionado.
let globalCallUnsub = null;

function listenAllIncomingCalls() {
  if (globalCallUnsub) { globalCallUnsub(); globalCallUnsub = null; }
  if (!currentUser) return;

  const callsRef = collection(db, 'calls');
  const q = query(callsRef, where('to', '==', currentUser.uid));

  globalCallUnsub = onSnapshot(q, async (snap) => {
    for (const change of snap.docChanges()) {
      if (change.type !== 'added' && change.type !== 'modified') continue;

      const data = change.doc.data();
      if (!data || !data.offer || data.answer) continue;
      if (data.to !== currentUser.uid) continue;

      // Ya estamos en llamada — ignorar
      if (isInCall) continue;

      // Obtener datos del que llama desde Firestore
      let callerName = data.from;
      try {
        const callerSnap = await getDoc(doc(db, 'users', data.from));
        if (callerSnap.exists()) {
          callerName = callerSnap.data().displayName || callerSnap.data().email;
        }
      } catch (_) {}

      const callDocRef = change.doc.ref;
      const callId     = change.doc.id;

      // Mostrar ventana de llamada entrante
      callArea.classList.remove('hidden');
      isInCall = true;
      acceptBtn.classList.remove('hidden');
      rejectBtn.classList.remove('hidden');
      hangupBtn.classList.add('hidden');
      acceptBtn.disabled = false;
      rejectBtn.disabled = false;

      // Mostrar quién llama en el título
      document.getElementById('call-duration').textContent = `📞 ${callerName}`;

      acceptBtn.onclick = async () => {
        acceptBtn.disabled = true;
        rejectBtn.disabled = true;
        try {
          // Si no tenemos peer seteado (llamada global), crearlo temporalmente
          if (!currentPeer) {
            currentPeer = { uid: data.from, email: data.from, displayName: callerName };
          }
          isCallInitiator = false;
          if (!pcLocalSetup) await initPeerConnection();
          await startLocalStream(forceObsVideo);
          await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await updateDoc(callDocRef, {

            answer: { type: answer.type, sdp: answer.sdp },
            acceptedAt: serverTimestamp()
          });
          callUnsub = onSnapshot(callDocRef, async (s) => {
            if (!s.exists() && isInCall) {
              isCallInitiator = false; // receptor no borra el doc
              await hangupCall();
            }
          });

          // Escuchar ICE candidates del que llama
          const offerCandidatesRef = collection(db, 'calls', callId, 'offerCandidates');
          if (offerCandidatesUnsub) offerCandidatesUnsub();
          offerCandidatesUnsub = onSnapshot(offerCandidatesRef, async (candSnap) => {
            for (const c of candSnap.docChanges()) {
              if (c.type === 'added') {
                const candData = c.doc.data();
                if (candData) {
                  try { await pc.addIceCandidate(new RTCIceCandidate(candData)); }
                  catch (err) { console.error('ICE error:', err); }
                }
              }
            }
          });

        // Escuchar si el que llamó cuelga (borra el doc)
          if (callUnsub) callUnsub();
          callUnsub = onSnapshot(callDocRef, async (s) => {
            if (!s.exists() && isInCall) {
              // El otro colgó — colgar sin borrar el doc (ya fue borrado)
              isCallInitiator = false;
              await hangupCall();
            }
          });

          hangupBtn.classList.remove('hidden');
          acceptBtn.classList.add('hidden');
          rejectBtn.classList.add('hidden');
          callStartTime = Date.now();
          startCallTimer();

          // Guardar al que llamó como contacto
          if (currentPeer) saveContact(currentPeer);

        } catch (e) {
          console.error(e);
          await hangupCall();
        }
      };

      rejectBtn.onclick = async () => {
        await hangupCall();
      };

      break; // Procesar solo la primera llamada pendiente
    }
  });
}

async function listenIncomingCall() {
  if (!currentPeer) return;
  const callId = callIdFor(auth.currentUser.uid, currentPeer.uid);
  const callDocRef = doc(db, 'calls', callId);

  if (callUnsub) callUnsub();

  callUnsub = onSnapshot(callDocRef, async (snap) => {
    if (!snap.exists() && isInCall) {
      await hangupCall();
      return;
    }

    const data = snap.data();
    if (!data) return;

    // si yo soy el destino y hay una oferta → mostrar botones
    if (data.to === auth.currentUser.uid && data.offer && !data.answer) {
      callArea.classList.remove('hidden');
      isInCall = true;
      acceptBtn.classList.remove('hidden');
      rejectBtn.classList.remove('hidden');
      hangupBtn.classList.add('hidden');

      acceptBtn.disabled = false;
      rejectBtn.disabled = false;

      acceptBtn.onclick = async () => {
        acceptBtn.disabled = true;
        rejectBtn.disabled = true;
        try {
          if (!pcLocalSetup) await initPeerConnection();
          await startLocalStream(forceObsVideo);
          await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await updateDoc(callDocRef, {
            answer: { type: answer.type, sdp: answer.sdp },
            acceptedAt: serverTimestamp()
          });

          // el que recibe escucha candidatos de la oferta
          const offerCandidatesRef = collection(
            db,
            'calls',
            callId,
            'offerCandidates'
          );
          if (offerCandidatesUnsub) offerCandidatesUnsub();
          offerCandidatesUnsub = onSnapshot(offerCandidatesRef, async (snap) => {
            for (const change of snap.docChanges()) {
              if (change.type === 'added') {
                const candData = change.doc.data();
                if (candData) {
                  const candidate = new RTCIceCandidate(candData);
                  try {
                    await pc.addIceCandidate(candidate);
                  } catch (err) {
                    console.error('Error agregando ICE candidate de oferta', err);
                  }
                }
              }
            }
          });

          hangupBtn.classList.remove('hidden');
          acceptBtn.classList.add('hidden');
          rejectBtn.classList.add('hidden');
          callStartTime = Date.now();
          startCallTimer();
        } catch (e) {
          console.error(e);
          await hangupCall();
        }
      };

      rejectBtn.onclick = async () => {
        await hangupCall();
      };
    }
  });
}

function startCallTimer() {
  clearInterval(callDurationInterval);
  if (!callStartTime) callStartTime = Date.now();
  callDurationInterval = setInterval(() => {
    const diff = Date.now() - callStartTime;
    const m = Math.floor(diff / 60000)
      .toString()
      .padStart(2, '0');
    const s = Math.floor((diff % 60000) / 1000)
      .toString()
      .padStart(2, '0');
    callDuration.textContent = `${m}:${s}`;
  }, 1000);
}

async function hangupCall() {
  try {
    if (pc) {
      pc.getSenders().forEach((s) => s.track && s.track.stop());
      pc.close();
      pc = null;
      pcLocalSetup = false;
    }
    if (localStream) {
      localStream.getTracks().forEach((t) => t.stop());
      localStream = null;
    }
    callArea.classList.add('hidden');
    isInCall = false;
    clearInterval(callDurationInterval);
    callDuration.textContent = '00:00';
    callStartTime = null;

    // Usar la referencia real al doc si existe, sino calcularla
    if (isCallInitiator && auth.currentUser) {
      try {
        if (activeCallDocRef) {
          await deleteDoc(activeCallDocRef);
        } else if (currentPeer) {
          await deleteDoc(doc(db, 'calls', callIdFor(auth.currentUser.uid, currentPeer.uid)));
        }
      } catch (_) {}
    }

    activeCallDocRef = null;
    isCallInitiator = false;

    if (callUnsub) { callUnsub(); callUnsub = null; }
    if (offerCandidatesUnsub) { offerCandidatesUnsub(); offerCandidatesUnsub = null; }
    if (answerCandidatesUnsub) { answerCandidatesUnsub(); answerCandidatesUnsub = null; }

    acceptBtn.classList.add('hidden');
    rejectBtn.classList.add('hidden');
    hangupBtn.classList.remove('hidden');

    // Limpiar video
    if (localVideo) localVideo.srcObject = null;
    if (remoteVideo) remoteVideo.srcObject = null;
  } catch (e) {
    console.error(e);
  }
}

callBtn.addEventListener('click', createCall);
hangupBtn.addEventListener('click', hangupCall);

// ====== AUTH ======
async function init() {
  try {
    await loadConfig();
    firebaseApp = initializeApp(appConfig.firebaseConfig);
    auth = getAuth(firebaseApp);
    db = getFirestore(firebaseApp);

       onAuthStateChanged(auth, async (u) => {
      if (u && !isRegistering) {

        currentUser = u;
        authSection.classList.add('hidden');
        authStatus.textContent = u.email;
        logoutBtn.style.display = 'inline-flex';

        const themeBtn = document.getElementById('themeToggle');
        if (themeBtn) {
          themeBtn.addEventListener('click', toggleTheme);
          applyTheme(currentTheme);
        }

        // 🔐 Inicializamos SIEMPRE la misma clave fija
        try {
          e2eeBundle = deriveKeyFromPassphrase(FIXED_PASSPHRASE);
        } catch (err) {
          console.error('Error configurando E2EE', err);
        }

        // Ocultamos sección de passphrase y mostramos app
        if (passphraseSection) passphraseSection.classList.add('hidden');
        appSection.classList.remove('hidden');

        await loadUsers();
        await loadGroups();
        listenAllIncomingCalls();

        if (splashScreen) {
          splashScreen.classList.add('hidden');
        }
      } else {
        // ── Limpiar TODO el estado del usuario anterior ──
        currentUser = null;
        currentPeer = null;
        currentChatId = null;
        currentGroupId = null;
        isGroupChat = false;
        allUsers = [];
        allGroups = [];

        // Cancelar todos los listeners activos
        if (unsubscribeMessages) { unsubscribeMessages(); unsubscribeMessages = null; }
        if (unsubscribeUsers)    { unsubscribeUsers();    unsubscribeUsers = null; }
        if (unsubscribeGroups)   { unsubscribeGroups();   unsubscribeGroups = null; }
        if (globalCallUnsub)     { globalCallUnsub();     globalCallUnsub = null; }
        if (callUnsub)           { callUnsub();           callUnsub = null; }

        // Limpiar UI
        messagesDiv.innerHTML = '';
        usersList.innerHTML = '';
        groupsList.innerHTML = '';
        chatWithTitle.textContent = 'Selecciona un contacto';
        messageInput.disabled = true;
        sendBtn.disabled = true;
        callBtn.disabled = true;
        clearChatBtn.disabled = true;
        fileInput.disabled = true;

        authSection.classList.remove('hidden');
        appSection.classList.add('hidden');
        if (registerSection) registerSection.classList.add('hidden');
        logoutBtn.style.display = 'none';
        authStatus.textContent = '';

        if (splashScreen) splashScreen.classList.add('hidden');
      }
    });
  } catch (e) {
    alert('Error iniciando app: ' + e.message);
    if (splashScreen) splashScreen.classList.add('hidden');
  }
}

init();
// Navegar entre login y registro
if (goToRegisterBtn) goToRegisterBtn.addEventListener('click', () => {
    authSection.classList.add('hidden');
  registerSection.classList.remove('hidden');
  registerError.classList.add('hidden');
  registerError.textContent = '';
  regName.value = '';
  regEmail.value = '';
  regPassword.value = '';
  regPassword2.value = '';
});
 
goToLoginBtn.addEventListener('click', () => {
  registerSection.classList.add('hidden');
  authSection.classList.remove('hidden');
});
 

loginBtn.onclick = async () => {
  const email = emailInput.value.trim();
  const pass = passwordInput.value;
  if (!email || !pass) return alert('Complete los campos');
  try {
    await signInWithEmailAndPassword(auth, email, pass);
  } catch (e) {
    alert('Error: ' + e.message);
  }
};

registerBtn.onclick = async () => {
  const displayName = regName.value.trim();
  const email       = regEmail.value.trim().toLowerCase();
  const pass        = regPassword.value;
  const pass2       = regPassword2.value;

  registerError.classList.add('hidden');
  registerError.textContent = '';

  if (!displayName) {
    registerError.textContent = '⚠️ Ingresa tu nombre completo.';
    registerError.classList.remove('hidden'); return;
  }
  if (!email.endsWith('@fet.edu.co')) {
    registerError.textContent = '⚠️ Solo se permiten correos @fet.edu.co';
    registerError.classList.remove('hidden'); return;
  }
  if (pass.length < 6) {
    registerError.textContent = '⚠️ La contraseña debe tener mínimo 6 caracteres.';
    registerError.classList.remove('hidden'); return;
  }
  if (pass !== pass2) {
    registerError.textContent = '⚠️ Las contraseñas no coinciden.';
    registerError.classList.remove('hidden'); return;
  }

  registerBtn.disabled = true;
  registerBtn.textContent = 'Creando...';

  try {
    isRegistering = true; // evitar que onAuthStateChanged abra la app
    const userCred = await createUserWithEmailAndPassword(auth, email, pass);
    await updateProfile(userCred.user, { displayName });
    await setDoc(doc(db, 'users', userCred.user.uid), {
      uid: userCred.user.uid, email, displayName, createdAt: serverTimestamp()
    });
    await signOut(auth); // cerrar sesión silenciosamente
    isRegistering = false;

    // Volver al login con correo prellenado
    registerSection.classList.add('hidden');
    authSection.classList.remove('hidden');
    emailInput.value = email;
    passwordInput.value = '';
    alert('✅ Cuenta creada. Inicia sesión con tu correo y contraseña.');
  } catch (e) {
    isRegistering = false;
    let msg = e.message;
    if (e.code === 'auth/email-already-in-use') msg = 'Ese correo ya tiene una cuenta registrada.';
    registerError.textContent = '❌ ' + msg;
    registerError.classList.remove('hidden');
  } finally {
    registerBtn.disabled = false;
    registerBtn.textContent = '✅ Crear cuenta';
  }
};

// ya no usamos la pantalla de passphrase, pero dejamos el handler vacío
if (setPassBtn) {
  setPassBtn.onclick = () => {
    alert('La frase de seguridad ahora es fija para todos.');
  };
}

logoutBtn.onclick = async () => {
  if (confirm('¿Cerrar sesión?')) {
    try {
      await hangupCall();
      await signOut(auth);
    } catch (e) {
      console.error(e);
    }
  }
};

const globalThemeBtn = document.getElementById('themeToggle');
if (globalThemeBtn) {
  globalThemeBtn.addEventListener('click', toggleTheme);
}

// Fallback: si en 5s no se ha ocultado el splash, lo quitamos igual
setTimeout(() => {
  if (splashScreen && !splashScreen.classList.contains('hidden')) {
    splashScreen.classList.add('hidden');
  }
}, 5000);
// ====== PARCHE B: BUSCADOR POR CORREO ======
async function searchUserByEmail(email) {
  const q = query(
    collection(db, 'users'),
    where('email', '==', email.trim().toLowerCase())
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return snap.docs[0].data();
}

function clearEmailSearch() {
  if (emailSearchInput) emailSearchInput.value = '';
  if (emailSearchResult) {
    emailSearchResult.innerHTML = '';
    emailSearchResult.classList.add('hidden');
  }
}

function renderEmailSearchResult(user) {
  emailSearchResult.innerHTML = '';
  emailSearchResult.classList.remove('hidden');

  if (!user) {
    emailSearchResult.innerHTML = `<div class="esearch-empty"><span>😕</span><p>No se encontró ese correo en ChatFet.</p></div>`;
    return;
  }
  if (user.uid === currentUser.uid) {
    emailSearchResult.innerHTML = `<div class="esearch-empty"><span>🪞</span><p>Ese correo es el tuyo.</p></div>`;
    return;
  }

  const card = document.createElement('div');
  card.className = 'esearch-card';

  const info = document.createElement('div');
  info.className = 'esearch-info';
  info.innerHTML = `<strong>${user.displayName || 'Sin nombre'}</strong><span>${user.email}</span>`;

  const actions = document.createElement('div');
  actions.className = 'esearch-actions';

  const chatBtn = document.createElement('button');
  chatBtn.className = 'esearch-btn-chat';
  chatBtn.innerHTML = '💬 Chatear';
  chatBtn.addEventListener('click', () => {
    selectPeer(user);
    // Cambiar a pestaña Contactos
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelector('[data-tab="contacts"]')?.classList.add('active');
    document.getElementById('contacts-tab')?.classList.remove('hidden');
    document.getElementById('groups-tab')?.classList.add('hidden');
    clearEmailSearch();
  });

  const callBtnEl = document.createElement('button');
  callBtnEl.className = 'esearch-btn-call';
  callBtnEl.innerHTML = '📞 Llamar';
  callBtnEl.addEventListener('click', async () => {
    await selectPeer(user);
    clearEmailSearch();
    await createCall();
  });

  actions.appendChild(chatBtn);
  actions.appendChild(callBtnEl);
  card.appendChild(info);
  card.appendChild(actions);
  emailSearchResult.appendChild(card);
}

async function handleEmailSearch() {
  const raw = emailSearchInput.value.trim();
  if (!raw) { clearEmailSearch(); return; }

  if (!raw.endsWith('@fet.edu.co')) {
    emailSearchResult.classList.remove('hidden');
    emailSearchResult.innerHTML = `<div class="esearch-empty"><span>⚠️</span><p>Solo correos <strong>@fet.edu.co</strong></p></div>`;
    return;
  }

  emailSearchResult.classList.remove('hidden');
  emailSearchResult.innerHTML = `<div class="esearch-loading">🔍 Buscando...</div>`;

  try {
    const user = await searchUserByEmail(raw);
    renderEmailSearchResult(user);
  } catch (err) {
    emailSearchResult.innerHTML = `<div class="esearch-empty"><span>❌</span><p>Error al buscar. Intenta de nuevo.</p></div>`;
  }
}

if (emailSearchBtn) emailSearchBtn.addEventListener('click', handleEmailSearch);
if (emailSearchInput) {
  emailSearchInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') handleEmailSearch(); });
  emailSearchInput.addEventListener('input', () => { if (!emailSearchInput.value.trim()) clearEmailSearch(); });
}
// ====== FIN PARCHE B ======
// shortcut OBS
window.addEventListener('keydown', (e) => {
  if (e.shiftKey && (e.key === 'O' || e.key === 'o')) {
    forceObsVideo = !forceObsVideo;
    alert(
      'Esta ventana ahora usará: ' +
        (forceObsVideo ? 'OBS/Virtual' : 'cámara normal')
    );
  }
});
