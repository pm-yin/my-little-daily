// The home screen background: one of the rooms, the live camera, or a photo of the player's own.
// The photo is shrunk and kept on the phone (localStorage), apart from the save so the save stays small.

export const HOME_BGS = [
  { id: 'bedroom', name: '臥室', art: 'bg_bedroom', pos: 'center 30%' },
  { id: 'living', name: '客廳', art: 'bg_living', pos: 'center 40%' },
  { id: 'camera', name: '相機', hint: '把小生物放進你眼前的地方' },
  { id: 'photo', name: '我的照片', hint: '從相簿挑一張' },
];

const KEY = 'mld.bg.photo';

export function getPhoto() {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

// shrink to at most 1400 px on the long side, JPEG, and keep it
export function savePhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      const data = c.toDataURL('image/jpeg', 0.82);
      try { localStorage.setItem(KEY, data); resolve(data); } catch (e) { reject(e); }
    };
    im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('not an image')); };
    im.src = url;
  });
}
