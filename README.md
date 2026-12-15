# 星海紀錄｜戀與深空抽卡記錄

兩人共用卡池圖鑑、抽卡／消費私人紀錄分開的網站。第一畫面 Google 登入（Supabase Auth）。

## 還需要的設定（管理者 Tai 做一次）
1. Supabase 後台 → SQL Editor：貼上 `supabase/schema.sql` 執行（建資料表與權限）。
2. Supabase 後台 → Authentication → Providers → Google：啟用，填 Google Cloud 的 Client ID / Secret。
3. Supabase 後台 → Authentication → URL Configuration：Site URL 與 Redirect URLs 加入 GitHub Pages 網址。
4. GitHub repo → Settings → Pages：Source 選 main branch / root。

## 功能
- Google 登入後才進站，無示範帳號、無 localStorage 冒充雲端
- 自推多選、歪卡自動判定可手動改
- 限定／復刻兩條墊抽鏈、保底狀態
- 消費紀錄，記月卡自動 +30 天
- 卡池預測版本1／2／3、免五 2,000 鑽、月卡／年卡三檔／密約 12 券、氪金建議開關
- 統計與跨使用者目標卡平均（只彙總）
- 共同圖鑑只有管理者可改

官方排期消息更新時，直接改 `app.js` 的 FORECAST 與圖鑑資料並推送。
