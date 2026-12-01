-- ipoFirst production data is populated from live public sources:
-- 1. AAStocks HKEX IPO Center (GET/POST /api/tools/sync-free-ipos & /api/ipos/[slug]/sync-profile)
-- 2. EastMoney Caifuhao KOL Columns & Finance Media (POST /api/ipos/[slug]/crawl-opinions)
-- Do not seed fabricated demo IPOs or simulated KOL profiles into production D1.
SELECT 1;
