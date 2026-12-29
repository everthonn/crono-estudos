/* Firebase Authentication + sincronização do cache IndexedDB. O SDK é carregado
 * apenas quando a tela de Ajustes abre, para manter o uso diário independente da rede. */
(function (StudyApp) {
  'use strict';

  // Substitua estes valores pelos dados do app Web no Firebase Console.
  const firebaseConfig = {
    apiKey: 'COLE_AQUI_apiKey',
    authDomain: 'COLE_AQUI.firebaseapp.com',
    projectId: 'COLE_AQUI',
    appId: 'COLE_AQUI_appId',
    messagingSenderId: 'COLE_AQUI_messagingSenderId'
  };
  const collections = ['subjects', 'topics', 'sessions', 'segments', 'breaks', 'reminders'];
  const sdkScripts = [
    'https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js',
    'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js',
    'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore-compat.js'
  ];
  let auth = null;
  let firestore = null;
  let currentUid = null;
  let syncing = false;
  let initialized = false;
  let initializePromise = null;

  function configured() {
    return firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith('COLE_AQUI');
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        reject(new Error('Não foi possível carregar o SDK Firebase. Verifique a conexão com a internet.'));
      };
      document.head.appendChild(script);
    });
  }

  async function initialize() {
    if (initialized) return auth;
    if (initializePromise) return initializePromise;

    initializePromise = (async () => {
      if (!configured()) throw new Error('Preencha a configuração do Firebase em www/js/firebase-sync.js.');
      if (!window.firebase?.apps) await loadScript(sdkScripts[0]);
      if (typeof window.firebase?.auth !== 'function') await loadScript(sdkScripts[1]);
      if (typeof window.firebase?.firestore !== 'function') await loadScript(sdkScripts[2]);
      if (!window.firebase?.apps || typeof window.firebase.auth !== 'function' || typeof window.firebase.firestore !== 'function') {
        throw new Error('O SDK Firebase não ficou disponível.');
      }
      if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
      auth = firebase.auth();
      firestore = firebase.firestore();
      initialized = true;
      auth.onAuthStateChanged(async (user) => {
        currentUid = user ? user.uid : null;
        StudyApp.state.user = user ? { uid: user.uid, email: user.email } : null;
        if (user) {
          try { await syncNow(); }
          catch (err) { console.error('Sincronização Firebase:', err); }
        }
        if (StudyApp.state.currentView === 'settings') StudyApp.refreshCurrentView();
      });
      return auth;
    })();

    try { return await initializePromise; }
    catch (error) { initializePromise = null; throw error; }
  }

  async function signUp(email, password) {
    return (await initialize()).createUserWithEmailAndPassword(email, password);
  }

  async function signIn(email, password) {
    return (await initialize()).signInWithEmailAndPassword(email, password);
  }

  async function signOut() {
    if (auth) await auth.signOut();
  }

  async function syncNow() {
    if (!currentUid || !firestore || syncing || !navigator.onLine) return;
    syncing = true;
    try {
      const userRoot = firestore.collection('users').doc(currentUid);
      for (const name of collections) {
        const localItems = await StudyApp.db.getAll(name);
        const remote = await userRoot.collection(name).get();
        let batch = firestore.batch();
        let writes = 0;
        // Os IDs locais são estáveis; set() atualiza o mesmo item sem duplicá-lo.
        for (const item of localItems) {
          if (!item || !item.id) continue;
          batch.set(userRoot.collection(name).doc(String(item.id)), item);
          writes++;
          if (writes === 450) { await batch.commit(); batch = firestore.batch(); writes = 0; }
        }
        if (writes) await batch.commit();
        // Itens criados nos outros dispositivos entram no cache local.
        for (const doc of remote.docs) {
          const local = await StudyApp.db.getByKey(name, doc.id);
          if (!local) await StudyApp.db.put(name, { ...doc.data(), id: doc.id });
        }
      }
      await StudyApp.db.loadAllIntoState();
      StudyApp.refreshCurrentView();
      StudyApp.updateGlobalLiveIndicators();
    } finally { syncing = false; }
  }

  StudyApp.cloud = { initialize, signUp, signIn, signOut, syncNow, get user() { return StudyApp.state.user || null; } };
  window.addEventListener('online', () => syncNow().catch((err) => console.error('Sincronização:', err)));
  window.setInterval(() => syncNow().catch((err) => console.error('Sincronização:', err)), 30000);
})(window.StudyApp);
