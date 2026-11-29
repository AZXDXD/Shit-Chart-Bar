# 資料庫初始化與已部署 SQL 原始碼

目前正式前端版本：`scb-ui-cf006dfd6295`，網站基準 commit `26d6fe1`。
本文件只整理資料庫原始碼與歷史相依順序，不授權執行任何 SQL。

## 既有 Production／Staging

初始化、七支歷史升級及下列六個安全／公開玩家更新均已手動部署。
**不得重跑 initialize-backend.sql、歷史 migration 或本目錄參考檔，不得執行 db reset。**
沒有為了本次 Git 同步修改資料庫，也沒有修補或偽造 Supabase migration ledger。
GitHub Pages 的網站檔案與本文件發布前完全相同；Git 同步不等於資料庫部署。

## 全新隔離環境的歷史起點（不是目前完整安全 schema）

1. 確認全新、空白的獨立 Supabase 專案及受管 Auth／Storage 物件；不得複製正式帳號或資料。
2. 經另行審查與核准後，`initialize-backend.sql` 只初始化一次；不要再執行 `schema.sql`、
   `creator-studio.sql` 或 `fix-auth-profile-trigger.sql`。它們是替代／歷史路徑，不能重疊套用。
3. 七支歷史 SQL 的相依順序如下，不能只按檔名排序：

1. `migrations/20261006_custom_chart_tags.sql`
2. `migrations/20261006_chart_tag_autocomplete.sql`
3. `migrations/20261006_chart_views_review_reactions.sql`
4. `migrations/20261007_add_basic_advanced_difficulties.sql`
5. `migrations/20261007_unique_chart_downloads.sql`
6. `migrations/20261007_worlds_end_chart_metadata.sql`
7. `migrations/20261008_multi_difficulty_search.sql`

- custom_chart_tags 必須先於 chart_tag_autocomplete。pg_trgm 由 autocomplete 升級安裝於
  extensions；需先確認擴充套件可用、安裝角色及 opclass schema，不能自行更改現有 extension。
- BASIC／ADVANCED 的 ENUM 新增必須提交後，才執行會使用新增值的後續 SQL；即使以交易包住
  原兩句 ALTER TYPE，也必須先 COMMIT，不能把所有檔案包成同一個未提交的大交易。
- 唯一下載升級先於 WORLD'S END；WORLD'S END 先於 multi_difficulty_search。
- 這些歷史檔名有重複日期前綴，不能當成已建立唯一版本 ledger 的 CLI migration 集合。
  **不要對這份歷史目錄直接執行 supabase db push，也不要重新命名已部署檔案來迫使它重跑。**
- 歷史升級可能正規化標籤、去除重複下載等資料；它們不是可對既有資料安全重複執行的 SQL。

完成歷史基線後先停止，不登入／開放前端。此時尚缺私人 profile SELECT 限制、名稱防護、
安全初始化與其他下列安全升級，不能把初始政策當作目前正式站的安全設定。

## 已部署的安全與公開玩家更新：僅供原始碼參考

六個檔案放在 `manual-history/public-player/`，副檔名刻意為 `.sql.reference`，
**不在 supabase/migrations、不會被 Supabase CLI 自動排程執行，也不提供自動重播入口。**
原文與經部署檔案逐位元一致；同目錄 .gitattributes 禁止 Git 自動轉換換行，以保留指紋。
原檔內的「尚未部署」等註解是保留的歷史原文，不是目前重新執行指令。

| 歷史順序 | 參考原始碼 | 原始 SHA-256（未轉換換行） |
|---|---|---|
| 1 | [01-charts-acl.sql.reference](manual-history/public-player/01-charts-acl.sql.reference) | `362d066e7e6db0267d8df10078eefc551b40ea7551281f2bab4af94b4fe25f0c` |
| 2 | [02-download-null-status.sql.reference](manual-history/public-player/02-download-null-status.sql.reference) | `349680b07bff39ce86bb7a67733597c709d042d627b551ec2314da9a572c89c0` |
| 3 | [03-public-player.sql.reference](manual-history/public-player/03-public-player.sql.reference) | `b0fa8cca423e5c945ecad067e89cf8ce7725486ea404e9c06beb1435305d3e78` |
| 4 | [04-profiles-public-select.sql.reference](manual-history/public-player/04-profiles-public-select.sql.reference) | `3ef8da495c87b14711a28da03931af2cc3e4cb429cfba5bb53d3065270b9216b` |
| 5 | [05-public-names-initializer-v2.sql.reference](manual-history/public-player/05-public-names-initializer-v2.sql.reference) | `fe6d8d1225fc245be16a3ddbc8c5099491f0fc37a7172d617e59a0847512a69f` |
| 6 | [06-public-chart-statistics.sql.reference](manual-history/public-player/06-public-chart-statistics.sql.reference) | `58fa0802182cfae277ae4fcd91ed9def5997041ea0dcceb273b486f2cdad9958` |

相依關係：Charts 最小寫入權限先於下載 NULL status 修正；公開玩家 schema 先於 Profiles
12 欄 SELECT 白名單；白名單先於公開名稱／Auth 初始化 v2；名稱 v2 先於最新公開排序／統計。
較晚的升級會有意改變較早的函式指紋，因此不能在新狀態重用早期指紋 guard 或 postflight。

這些原始碼綁定當時核准的結構、角色、函式與 ACL 基線。即使新建環境跑完七支歷史 SQL，
仍不能假設其角色／授權與當時 Production 完全一致而直接執行參考檔。
如需完整建立新環境，必須另行以其實際 schema／角色／ACL 審查後續升級；不得修改期望值來
強迫通過，不得搬移正式資料，也不得把參考檔改名放入自動 migration 目錄。

## 保留的安全契約

- 公開玩家 RPC 僅列已發布且 caller RLS 可見的譜面；收藏受玩家公開開關控制。
- 公開統計不暴露收藏者、瀏覽者或下載者身分；公開收藏數不含私人收藏。
- Profiles 只公開必要 12 欄；provider、provider_id、created_at、updated_at 不對一般 API 公開。
- 系統統計欄位不能由一般帳號直接寫入，不能轉移譜面 user_id；不恢復整表過度授權。
- 保留名稱隱私、初始化 v2、交易 guard、owner／EXECUTE 與 private chart-packages 保護。
- 本文件不是測試報告。首次 OAuth、真實大量跨頁及其他尚未驗證情境，不能因原始碼歸檔視為通過。

## 原始碼整理的排除範圍

不提交測試資料／帳號清單、CSV、稽核快照、測試報告、憑證、環境設定、本機 Python／瀏覽器
環境及快取。其餘本機草案與測試工具不代表已核准部署，不整批加入版本控制。
