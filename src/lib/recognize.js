// Guesses what a drawn food is, on the phone (MobileNet, trained on ImageNet, run with TensorFlow.js).
// The model is only loaded the first time someone feeds the creature a drawing, and the drawing never
// leaves the device. Hand drawings are rough, so only a food-like label with a fair score counts.

const FOOD_ZH = {
  'banana': '香蕉', 'Granny Smith': '青蘋果', 'orange': '橘子', 'lemon': '檸檬', 'strawberry': '草莓',
  'pineapple': '鳳梨', 'fig': '無花果', 'pomegranate': '石榴', 'jackfruit': '波羅蜜', 'custard apple': '釋迦',
  'pizza': '披薩', 'hotdog': '熱狗', 'cheeseburger': '起司漢堡', 'pretzel': '椒鹽脆餅', 'bagel': '貝果',
  'French loaf': '法國麵包', 'burrito': '墨西哥捲餅', 'carbonara': '義大利培根麵', 'ice cream': '冰淇淋',
  'ice lolly': '冰棒', 'cake': '蛋糕', 'trifle': '布丁蛋糕', 'mushroom': '蘑菇', 'broccoli': '花椰菜',
  'cauliflower': '白花椰菜', 'cucumber': '小黃瓜', 'bell pepper': '甜椒', 'zucchini': '櫛瓜',
  'head cabbage': '高麗菜', 'corn': '玉米', 'potpie': '派', 'meat loaf': '肉餅', 'guacamole': '酪梨醬',
  'hot pot': '火鍋', 'consomme': '清湯', 'dough': '麵團', 'chocolate sauce': '巧克力醬', 'eggnog': '蛋酒',
};
const MIN_SCORE = 0.05;   // sketches score low, so accept a food label with a small share of the vote

// the same MobileNet v2 weights, served from Google Storage (the default host is tfhub.dev)
const MODEL_URL = 'https://storage.googleapis.com/tfjs-models/savedmodel/mobilenet_v2_1.0_224/model.json';
let modelP = null;
function loadModel() {
  if (!modelP) {
    modelP = (async () => {
      const [tf, mobilenet] = await Promise.all([import('@tensorflow/tfjs'), import('@tensorflow-models/mobilenet')]);
      await tf.ready();
      return mobilenet.load({ version: 2, alpha: 1.0, modelUrl: MODEL_URL });
    })().catch(e => { modelP = null; throw e; });
  }
  return modelP;
}

const loadImg = src => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });

// dataUrl: the drawing (transparent or cream background). Resolves to { zh } with a Chinese food name,
// { zh: null } when it cannot tell, or null if the model could not run at all.
export async function identifyFood(dataUrl) {
  try {
    const img = await loadImg(dataUrl);
    // crop to the drawn lines (plus a margin) so the food fills the frame the model looks at
    const src = document.createElement('canvas'); src.width = img.width; src.height = img.height;
    const sg = src.getContext('2d', { willReadFrequently: true });
    sg.drawImage(img, 0, 0);
    const px = sg.getImageData(0, 0, src.width, src.height).data;
    let x0 = src.width, y0 = src.height, x1 = -1, y1 = -1;
    for (let y = 0; y < src.height; y++) for (let x = 0; x < src.width; x++) {
      if (px[(y * src.width + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    const pad = 0.12;
    if (x1 < 0) { x0 = 0; y0 = 0; x1 = src.width - 1; y1 = src.height - 1; }
    const side = Math.max(x1 - x0, y1 - y0) * (1 + 2 * pad) || 1;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const c = document.createElement('canvas'); c.width = c.height = 224;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 224, 224);
    g.drawImage(src, cx - side / 2, cy - side / 2, side, side, 0, 0, 224, 224);
    const net = await loadModel();
    const preds = await net.classify(c, 10);
    const hit = preds.find(p => FOOD_ZH[p.className.split(',')[0].trim()] && p.probability >= MIN_SCORE);
    return { zh: hit ? FOOD_ZH[hit.className.split(',')[0].trim()] : null };
  } catch {
    return null;
  }
}
