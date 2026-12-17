"""Strategy and identity constants; parity-tested against the existing frontend and reference backend."""

RISK_DISCLOSURE_VERSION = "2026-12-16.1"
MIN_MARKET_CAP = 10_000_000_000
MIN_OWNERSHIP_PCT = 50
EMA_DAYS = 21
SCAN_SETTINGS = {"minMarketCap": MIN_MARKET_CAP, "minDiscount": 15, "maxAnalyses": 20}

# Curated initial universe; not an entitlement list or complete index.
UNIVERSE = (
    "AAPL",
    "MSFT",
    "NVDA",
    "AMD",
    "INTC",
    "AVGO",
    "QCOM",
    "GOOGL",
    "AMZN",
    "META",
    "ORCL",
    "CRM",
    "ADBE",
    "NOW",
    "PLTR",
    "IBM",
    "CSCO",
    "MU",
    "TXN",
    "AMAT",
    "LRCX",
    "KLAC",
    "ANET",
    "ADI",
    "PANW",
    "CRWD",
    "SNPS",
    "CDNS",
    "INTU",
    "SHOP",
    "TSLA",
    "UBER",
    "ABNB",
    "NFLX",
    "DIS",
    "SPOT",
    "BKNG",
    "MCD",
    "SBUX",
    "NKE",
    "COST",
    "WMT",
    "TGT",
    "HD",
    "LOW",
    "PG",
    "KO",
    "PEP",
    "MDLZ",
    "CL",
    "LLY",
    "JNJ",
    "UNH",
    "ABBV",
    "MRK",
    "PFE",
    "TMO",
    "ABT",
    "AMGN",
    "ISRG",
    "CAT",
    "DE",
    "GE",
    "HON",
    "RTX",
    "LMT",
    "BA",
    "UPS",
    "XOM",
    "CVX",
)

COUNTRY_CODES = frozenset(
    (
        "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI "
        "BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN "
        "CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK "
        "FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM "
        "HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN "
        "KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK "
        "ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP "
        "NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW "
        "SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF "
        "TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI "
        "VN VU WF WS YE YT ZA ZM ZW"
    ).split()
)

SEX_OPTIONS = ("male", "female")
