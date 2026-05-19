const { contextBridge } = require('electron');

// Simple localStorage wrapper - MUY RÁPIDO
contextBridge.exposeInMainWorld('secureStore', {
  get: (key) => {
    try {
      const data = localStorage.getItem(`fet_${key}`);
      return data ? JSON.parse(data) : null;
    } catch(e) {
      return null;
    }
  },
  
  set: (key, value) => {
    try {
      localStorage.setItem(`fet_${key}`, JSON.stringify(value));
      return true;
    } catch(e) {
      return false;
    }
  },
  
  delete: (key) => {
    try {
      localStorage.removeItem(`fet_${key}`);
      return true;
    } catch(e) {
      return false;
    }
  },
  
  clear: () => {
    try {
      const keys = Object.keys(localStorage);
      keys.forEach(k => {
        if(k.startsWith('fet_')) localStorage.removeItem(k);
      }); 
      return true;
    } catch(e) {
      return false;
    }
  }
});