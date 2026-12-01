-- ipoFirst D1 initial schema (auto-exported from verified Prisma SQLite schema)

CREATE TABLE IF NOT EXISTS "Ipo" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "enName" TEXT NOT NULL DEFAULT '',
    "sector" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "statusLabel" TEXT NOT NULL DEFAULT '招股中',
    "offerStart" TEXT NOT NULL DEFAULT '',
    "offerEnd" TEXT NOT NULL DEFAULT '',
    "allotmentDate" TEXT NOT NULL DEFAULT '',
    "greyMarketDate" TEXT NOT NULL DEFAULT '',
    "listingDate" TEXT NOT NULL DEFAULT '',
    "priceMin" REAL NOT NULL,
    "priceMax" REAL NOT NULL,
    "finalPrice" REAL,
    "lotSize" INTEGER NOT NULL,
    "entryFee" REAL NOT NULL,
    "raiseAmountHKD" REAL NOT NULL,
    "marketCapMinHKD" REAL NOT NULL,
    "marketCapMaxHKD" REAL NOT NULL,
    "mechanismType" TEXT NOT NULL DEFAULT 'A',
    "mechanismDesc" TEXT NOT NULL DEFAULT '机制A（初始公开5%，回拨上限35%）',
    "marginAmountHKD" REAL NOT NULL DEFAULT 0,
    "oversubscribed" REAL NOT NULL DEFAULT 1,
    "clawbackEstPct" REAL NOT NULL DEFAULT 10,
    "clawbackDesc" TEXT NOT NULL DEFAULT '10%',
    "oneLotWinRate" REAL NOT NULL DEFAULT 20,
    "cornerstonePct" REAL NOT NULL DEFAULT 0,
    "hasGreenshoe" BOOLEAN NOT NULL DEFAULT true,
    "greenshoeDesc" TEXT NOT NULL DEFAULT '有（15%）',
    "oldSharesPct" REAL NOT NULL DEFAULT 0,
    "sponsors" TEXT NOT NULL DEFAULT '',
    "sponsorWinRate" REAL NOT NULL DEFAULT 65,
    "preIpoDiscountPct" REAL,
    "preIpoLockupMonths" INTEGER NOT NULL DEFAULT 6,
    "recentMarketWinRate" REAL NOT NULL DEFAULT 75,
    "hsiTech20dPct" REAL NOT NULL DEFAULT 3.0,
    "concurrentIpos" INTEGER NOT NULL DEFAULT 2,
    "prospectusUrl" TEXT NOT NULL DEFAULT '',
    "oneLiner" TEXT NOT NULL,
    "businessDetail" TEXT NOT NULL DEFAULT '',
    "revenueMixJson" TEXT NOT NULL DEFAULT '[]',
    "useOfProceedsJson" TEXT NOT NULL DEFAULT '[]',
    "redFlagsJson" TEXT NOT NULL DEFAULT '[]',
    "timelineJson" TEXT NOT NULL DEFAULT '[]',
    "financialUnit" TEXT NOT NULL DEFAULT '亿元人民币',
    "greyMarketReturnPct" REAL,
    "firstDayReturnPct" REAL,
    "aiScore" INTEGER NOT NULL DEFAULT 60,
    "aiGrade" TEXT NOT NULL DEFAULT 'B-',
    "aiVerdict" TEXT NOT NULL DEFAULT '',
    "aiStrategyAdvice" TEXT NOT NULL DEFAULT '',
    "aiInvalidationRule" TEXT NOT NULL DEFAULT '',
    "aiBullPointsJson" TEXT NOT NULL DEFAULT '[]',
    "aiBearPointsJson" TEXT NOT NULL DEFAULT '[]',
    "aiDimScoresJson" TEXT NOT NULL DEFAULT '{}',
    "aiModelSource" TEXT NOT NULL DEFAULT 'quant_rules',
    "aiUpdatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "signalType" TEXT NOT NULL DEFAULT 'neutral',
    "signalBadge" TEXT NOT NULL DEFAULT '',
    "signalTitle" TEXT NOT NULL DEFAULT '',
    "signalDetail" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "KolProfile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "followersText" TEXT NOT NULL DEFAULT '公开博主',
    "profileUrl" TEXT NOT NULL DEFAULT '',
    "totalCalls" INTEGER NOT NULL DEFAULT 10,
    "winCalls" INTEGER NOT NULL DEFAULT 7,
    "winRatePct" REAL NOT NULL DEFAULT 70,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "IpoFinancial" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ipoId" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "revenue" REAL NOT NULL,
    "netProfit" REAL NOT NULL,
    "grossMargin" REAL NOT NULL,
    "opCashFlow" REAL NOT NULL,
    CONSTRAINT "IpoFinancial_ipoId_fkey" FOREIGN KEY ("ipoId") REFERENCES "Ipo" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "IpoPeer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ipoId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ticker" TEXT NOT NULL DEFAULT '',
    "market" TEXT NOT NULL DEFAULT 'HKEX',
    "marketCapText" TEXT NOT NULL DEFAULT '—',
    "metricLabel" TEXT NOT NULL DEFAULT 'PE(TTM)',
    "metricValue" REAL,
    "metricDisplay" TEXT NOT NULL DEFAULT '—',
    "growthText" TEXT NOT NULL DEFAULT '—',
    "grossMarginText" TEXT NOT NULL DEFAULT '—',
    "diffText" TEXT NOT NULL DEFAULT '',
    "isTarget" BOOLEAN NOT NULL DEFAULT false,
    "isAnchor" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "IpoPeer_ipoId_fkey" FOREIGN KEY ("ipoId") REFERENCES "Ipo" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "IpoCornerstone" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ipoId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "amountHKD" REAL NOT NULL,
    "pctOfOffer" REAL NOT NULL,
    "lockupMonths" INTEGER NOT NULL DEFAULT 6,
    "tier" TEXT NOT NULL DEFAULT 'domestic',
    CONSTRAINT "IpoCornerstone_ipoId_fkey" FOREIGN KEY ("ipoId") REFERENCES "Ipo" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "PublicOpinion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ipoId" TEXT NOT NULL,
    "kolId" TEXT NOT NULL,
    "stance" TEXT NOT NULL,
    "stanceLabel" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summaryJson" TEXT NOT NULL DEFAULT '[]',
    "quote" TEXT NOT NULL DEFAULT '',
    "sourceUrl" TEXT NOT NULL DEFAULT '',
    "aiExtractNote" TEXT NOT NULL DEFAULT '',
    "publishedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "snapshotAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "isHit" BOOLEAN,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PublicOpinion_ipoId_fkey" FOREIGN KEY ("ipoId") REFERENCES "Ipo" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PublicOpinion_kolId_fkey" FOREIGN KEY ("kolId") REFERENCES "KolProfile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "AiRatingSnapshot" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ipoId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "grade" TEXT NOT NULL,
    "oversubscribed" REAL NOT NULL,
    "dimScoresJson" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AiRatingSnapshot_ipoId_fkey" FOREIGN KEY ("ipoId") REFERENCES "Ipo" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "AppSetting" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "value" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "Ipo_code_key" ON "Ipo"("code");

CREATE UNIQUE INDEX IF NOT EXISTS "Ipo_slug_key" ON "Ipo"("slug");

CREATE UNIQUE INDEX IF NOT EXISTS "KolProfile_name_platform_key" ON "KolProfile"("name", "platform");
