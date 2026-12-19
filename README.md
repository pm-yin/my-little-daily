# 每天一點點 (My Little Daily)

React + Vite 網頁 App，用 Capacitor 8 包成 iOS / Android。

## 核心循環
碎碎念 → AI 整理成日記 → 當天心情長成一朵花 → 幫花上色 → 掛上花牆自由布置（拖曳、兩指縮放旋轉；開越多花解鎖越多裝飾與牆面，見 `src/lib/decor.js`）／心情月曆 → 點花回看那天的日記。
小屋：照顧小生物（餵食、摸摸、狀態）、每日信件任務、和小生物拍照。

## 開發
```
npm install
npm run dev          # http://localhost:5173，瀏覽器開手機尺寸測
npm run lint
```

## 打包上架
```
npm run build && npx cap sync     # 每次改完網頁都要跑
npx cap open android              # 需要 Android Studio → Build > Generate Signed Bundle (.aab)
npx cap open ios                  # 需要 Mac + Xcode；沒有 Mac 可用 Codemagic / Ionic Appflow 雲端打包
```
- Capacitor 固定在 8.x：Capacitor 9 需要 Node 24，目前是 Node 22。
- 圖示與啟動畫面：`npx @capacitor/assets generate`（放一張 1024×1024 的 `assets/icon.png`）。

## 上架前必改
- `capacitor.config.json` 的 `appId`（`com.mylittledaily.app` 是暫定），改完要重新 `npx cap add` 或手動改原生專案。
- `src/screens/Settings.jsx`：聯絡信箱 `support@example.com`、隱私權政策草稿（要放到公開網址，商店會要）。
- AI 後端：`VITE_AI_ENDPOINT`（預設 `https://unity-gpt-backend.onrender.com/chat`），請讓它回傳 JSON `{summary, message, mood}`；仍相容舊的 `|||` 格式。
- 版本號：`package.json`、Android `versionCode/versionName`、iOS `MARKETING_VERSION`。

## 資料
全部存在裝置上（原生用 Preferences，網頁用 localStorage，key `mld.save.v1`）。設定頁可匯出 JSON、刪除所有資料。
AI 整理需要使用者同意才會傳送文字；不同意則在手機上做簡單離線整理。

## 結構
- `src/lib/` 存檔/導覽（store）、遊戲規則（game）、AI、音效、平台功能（分享、通知、返回鍵）
- `src/screens/` 四個分頁（Home / Murmur / Diary / Wall）＋全螢幕流程（Flows、Settings）
- `legacy/` 舊版原型，已不使用
