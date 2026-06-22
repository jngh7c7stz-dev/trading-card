CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY CHECK (length(trim(version)) > 0),
  applied_at TEXT NOT NULL CHECK (length(trim(applied_at)) > 0)
);

CREATE TABLE broker_accounts (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) > 0),
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  broker TEXT NOT NULL CHECK (length(trim(broker)) > 0),
  base_currency TEXT NOT NULL CHECK (
    length(base_currency) = 3
    AND base_currency = upper(base_currency)
  ),
  created_at TEXT NOT NULL CHECK (length(trim(created_at)) > 0)
);

CREATE TABLE securities (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) > 0),
  symbol TEXT NOT NULL CHECK (length(trim(symbol)) > 0),
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  market TEXT NOT NULL CHECK (market IN ('CN', 'HK', 'US')),
  exchange_timezone TEXT NOT NULL CHECK (length(trim(exchange_timezone)) > 0),
  currency TEXT NOT NULL CHECK (
    length(currency) = 3
    AND currency = upper(currency)
  ),
  created_at TEXT NOT NULL CHECK (length(trim(created_at)) > 0)
);

CREATE TABLE trading_cards (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) > 0),
  security_id TEXT NOT NULL
    REFERENCES securities(id) ON DELETE RESTRICT
    CHECK (length(trim(security_id)) > 0),
  trade_type TEXT NOT NULL CHECK (
    trade_type IN ('FUNDAMENTAL', 'TREND', 'EVENT')
  ),
  status TEXT NOT NULL CHECK (status IN ('OPEN', 'ARCHIVED')),
  opened_trade_date TEXT NOT NULL CHECK (
    opened_trade_date GLOB '????-??-??'
  ),
  closed_trade_date TEXT,
  previous_card_id TEXT REFERENCES trading_cards(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL CHECK (length(trim(created_at)) > 0),
  updated_at TEXT NOT NULL CHECK (length(trim(updated_at)) > 0),
  CHECK (closed_trade_date IS NULL OR closed_trade_date GLOB '????-??-??'),
  CHECK (
    (status = 'OPEN' AND closed_trade_date IS NULL)
    OR (status = 'ARCHIVED' AND closed_trade_date IS NOT NULL)
  ),
  CHECK (
    previous_card_id IS NULL
    OR (
      length(trim(previous_card_id)) > 0
      AND previous_card_id <> id
    )
  )
);

CREATE TABLE logic_versions (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) > 0),
  card_id TEXT NOT NULL
    REFERENCES trading_cards(id) ON DELETE RESTRICT
    CHECK (length(trim(card_id)) > 0),
  version INTEGER NOT NULL CHECK (version > 0),
  core_thesis TEXT NOT NULL CHECK (length(trim(core_thesis)) > 0),
  priced_in TEXT NOT NULL CHECK (length(trim(priced_in)) > 0),
  potential_surprise TEXT NOT NULL CHECK (
    length(trim(potential_surprise)) > 0
  ),
  change_reason TEXT NOT NULL CHECK (length(trim(change_reason)) > 0),
  effective_at TEXT NOT NULL CHECK (length(trim(effective_at)) > 0),
  confirmed_at TEXT,
  UNIQUE (card_id, id),
  CHECK (confirmed_at IS NULL OR length(trim(confirmed_at)) > 0)
);

CREATE TABLE conditions (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) > 0),
  card_id TEXT NOT NULL
    REFERENCES trading_cards(id) ON DELETE RESTRICT
    CHECK (length(trim(card_id)) > 0),
  logic_version_id TEXT NOT NULL CHECK (
    length(trim(logic_version_id)) > 0
  ),
  category TEXT NOT NULL CHECK (
    category IN ('INVALIDATION', 'REDUCE', 'EXIT', 'REENTRY')
  ),
  description TEXT NOT NULL CHECK (length(trim(description)) > 0),
  status TEXT NOT NULL CHECK (
    status IN (
      'NOT_TRIGGERED',
      'NEAR_TRIGGER',
      'TRIGGERED',
      'INVALIDATED'
    )
  ),
  evidence TEXT,
  created_at TEXT NOT NULL CHECK (length(trim(created_at)) > 0),
  updated_at TEXT NOT NULL CHECK (length(trim(updated_at)) > 0),
  FOREIGN KEY (card_id, logic_version_id)
    REFERENCES logic_versions(card_id, id)
    ON DELETE RESTRICT,
  CHECK (evidence IS NULL OR length(trim(evidence)) > 0)
);

CREATE TABLE trades (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) > 0),
  card_id TEXT NOT NULL
    REFERENCES trading_cards(id) ON DELETE RESTRICT
    CHECK (length(trim(card_id)) > 0),
  account_id TEXT NOT NULL
    REFERENCES broker_accounts(id) ON DELETE RESTRICT
    CHECK (length(trim(account_id)) > 0),
  side TEXT NOT NULL CHECK (side IN ('BUY', 'SELL')),
  quantity TEXT NOT NULL CHECK (
    trim(quantity) <> ''
    AND quantity NOT GLOB '*[^0-9.]*'
    AND quantity GLOB '*[0-9]*'
    AND length(quantity) - length(replace(quantity, '.', '')) <= 1
    AND CAST(quantity AS REAL) > 0
  ),
  price TEXT NOT NULL CHECK (
    trim(price) <> ''
    AND price NOT GLOB '*[^0-9.]*'
    AND price GLOB '*[0-9]*'
    AND length(price) - length(replace(price, '.', '')) <= 1
    AND CAST(price AS REAL) > 0
  ),
  fee TEXT NOT NULL CHECK (
    trim(fee) <> ''
    AND fee NOT GLOB '*[^0-9.]*'
    AND fee GLOB '*[0-9]*'
    AND length(fee) - length(replace(fee, '.', '')) <= 1
    AND CAST(fee AS REAL) >= 0
  ),
  currency TEXT NOT NULL CHECK (
    length(currency) = 3
    AND currency = upper(currency)
  ),
  trade_date TEXT NOT NULL CHECK (length(trim(trade_date)) > 0),
  occurred_at_utc TEXT NOT NULL CHECK (
    length(trim(occurred_at_utc)) > 0
  ),
  broker_timestamp TEXT NOT NULL CHECK (
    length(trim(broker_timestamp)) > 0
  ),
  broker_timezone TEXT NOT NULL CHECK (
    length(trim(broker_timezone)) > 0
  ),
  created_at TEXT NOT NULL CHECK (length(trim(created_at)) > 0)
);

CREATE TABLE account_snapshots (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) > 0),
  account_id TEXT NOT NULL
    REFERENCES broker_accounts(id) ON DELETE RESTRICT
    CHECK (length(trim(account_id)) > 0),
  snapshot_date TEXT NOT NULL CHECK (length(trim(snapshot_date)) > 0),
  net_liquidation TEXT NOT NULL CHECK (
    trim(net_liquidation) <> ''
    AND net_liquidation NOT GLOB '*[^0-9.]*'
    AND net_liquidation GLOB '*[0-9]*'
    AND length(net_liquidation)
      - length(replace(net_liquidation, '.', '')) <= 1
    AND CAST(net_liquidation AS REAL) > 0
  ),
  cash TEXT NOT NULL CHECK (
    trim(cash) <> ''
    AND cash NOT GLOB '*[^0-9.-]*'
    AND cash GLOB '*[0-9]*'
    AND length(cash) - length(replace(cash, '.', '')) <= 1
    AND length(cash) - length(replace(cash, '-', '')) <= 1
    AND (
      cash NOT GLOB '*-*'
      OR substr(cash, 1, 1) = '-'
    )
  ),
  positions_value TEXT NOT NULL CHECK (
    trim(positions_value) <> ''
    AND positions_value NOT GLOB '*[^0-9.]*'
    AND positions_value GLOB '*[0-9]*'
    AND length(positions_value)
      - length(replace(positions_value, '.', '')) <= 1
    AND CAST(positions_value AS REAL) >= 0
  ),
  currency TEXT NOT NULL CHECK (
    length(currency) = 3
    AND currency = upper(currency)
  ),
  created_at TEXT NOT NULL CHECK (length(trim(created_at)) > 0)
);

CREATE TABLE card_events (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) > 0),
  card_id TEXT NOT NULL
    REFERENCES trading_cards(id) ON DELETE RESTRICT
    CHECK (length(trim(card_id)) > 0),
  kind TEXT NOT NULL CHECK (length(trim(kind)) > 0),
  occurred_at TEXT NOT NULL CHECK (length(trim(occurred_at)) > 0),
  recorded_at TEXT NOT NULL CHECK (length(trim(recorded_at)) > 0),
  summary TEXT NOT NULL CHECK (length(trim(summary)) > 0),
  payload_json TEXT,
  CHECK (payload_json IS NULL OR json_valid(payload_json))
);

CREATE TABLE audit_log (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) > 0),
  entity_type TEXT NOT NULL CHECK (length(trim(entity_type)) > 0),
  entity_id TEXT NOT NULL CHECK (length(trim(entity_id)) > 0),
  action TEXT NOT NULL CHECK (length(trim(action)) > 0),
  before_json TEXT,
  after_json TEXT,
  occurred_at TEXT NOT NULL CHECK (length(trim(occurred_at)) > 0),
  CHECK (before_json IS NULL OR json_valid(before_json)),
  CHECK (after_json IS NULL OR json_valid(after_json))
);

CREATE TABLE raw_evidence (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) > 0),
  sha256 TEXT NOT NULL CHECK (
    length(sha256) = 64
    AND sha256 NOT GLOB '*[^0-9a-fA-F]*'
  ),
  media_type TEXT NOT NULL CHECK (length(trim(media_type)) > 0),
  original_name TEXT NOT NULL CHECK (length(trim(original_name)) > 0),
  relative_path TEXT NOT NULL CHECK (length(trim(relative_path)) > 0),
  source TEXT NOT NULL CHECK (length(trim(source)) > 0),
  captured_at TEXT NOT NULL CHECK (length(trim(captured_at)) > 0),
  created_at TEXT NOT NULL CHECK (length(trim(created_at)) > 0)
);

CREATE TABLE drafts (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) > 0),
  kind TEXT NOT NULL CHECK (length(trim(kind)) > 0),
  status TEXT NOT NULL CHECK (
    status IN ('PENDING', 'CONFIRMED', 'REJECTED')
  ),
  source_text TEXT NOT NULL CHECK (length(trim(source_text)) > 0),
  payload_json TEXT NOT NULL CHECK (
    length(trim(payload_json)) > 0
    AND json_valid(payload_json)
  ),
  confidence_json TEXT NOT NULL CHECK (
    length(trim(confidence_json)) > 0
    AND json_valid(confidence_json)
  ),
  evidence_id TEXT REFERENCES raw_evidence(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL CHECK (length(trim(created_at)) > 0),
  resolved_at TEXT,
  CHECK (evidence_id IS NULL OR length(trim(evidence_id)) > 0),
  CHECK (resolved_at IS NULL OR length(trim(resolved_at)) > 0)
);

CREATE TABLE fx_rates (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) > 0),
  base_currency TEXT NOT NULL CHECK (
    length(base_currency) = 3
    AND base_currency = upper(base_currency)
  ),
  quote_currency TEXT NOT NULL CHECK (
    length(quote_currency) = 3
    AND quote_currency = upper(quote_currency)
  ),
  rate_date TEXT NOT NULL CHECK (length(trim(rate_date)) > 0),
  rate TEXT NOT NULL CHECK (
    trim(rate) <> ''
    AND rate NOT GLOB '*[^0-9.]*'
    AND rate GLOB '*[0-9]*'
    AND length(rate) - length(replace(rate, '.', '')) <= 1
    AND CAST(rate AS REAL) > 0
  ),
  source TEXT NOT NULL CHECK (length(trim(source)) > 0),
  created_at TEXT NOT NULL CHECK (length(trim(created_at)) > 0),
  CHECK (base_currency <> quote_currency)
);

CREATE TABLE market_prices (
  id TEXT PRIMARY KEY CHECK (length(trim(id)) > 0),
  security_id TEXT NOT NULL
    REFERENCES securities(id) ON DELETE RESTRICT
    CHECK (length(trim(security_id)) > 0),
  price_date TEXT NOT NULL CHECK (length(trim(price_date)) > 0),
  price TEXT NOT NULL CHECK (
    trim(price) <> ''
    AND price NOT GLOB '*[^0-9.]*'
    AND price GLOB '*[0-9]*'
    AND length(price) - length(replace(price, '.', '')) <= 1
    AND CAST(price AS REAL) > 0
  ),
  currency TEXT NOT NULL CHECK (
    length(currency) = 3
    AND currency = upper(currency)
  ),
  source TEXT NOT NULL CHECK (length(trim(source)) > 0),
  created_at TEXT NOT NULL CHECK (length(trim(created_at)) > 0)
);

CREATE UNIQUE INDEX securities_market_symbol_unique
  ON securities(market, symbol);
CREATE INDEX trading_cards_security_opened_date_idx
  ON trading_cards(security_id, opened_trade_date);
CREATE INDEX trading_cards_status_idx
  ON trading_cards(status);
CREATE INDEX trading_cards_previous_card_idx
  ON trading_cards(previous_card_id);

CREATE UNIQUE INDEX logic_versions_card_version_unique
  ON logic_versions(card_id, version);
CREATE INDEX logic_versions_card_effective_at_idx
  ON logic_versions(card_id, effective_at);

CREATE INDEX conditions_card_status_idx
  ON conditions(card_id, status);
CREATE INDEX conditions_logic_version_idx
  ON conditions(logic_version_id);

CREATE INDEX trades_card_trade_date_idx
  ON trades(card_id, trade_date);
CREATE INDEX trades_account_trade_date_idx
  ON trades(account_id, trade_date);
CREATE INDEX trades_occurred_at_utc_idx
  ON trades(occurred_at_utc);

CREATE UNIQUE INDEX account_snapshots_account_date_unique
  ON account_snapshots(account_id, snapshot_date);

CREATE INDEX card_events_card_occurred_at_idx
  ON card_events(card_id, occurred_at);
CREATE INDEX audit_log_entity_occurred_at_idx
  ON audit_log(entity_type, entity_id, occurred_at);

CREATE UNIQUE INDEX raw_evidence_sha256_unique
  ON raw_evidence(sha256);
CREATE INDEX raw_evidence_captured_at_idx
  ON raw_evidence(captured_at);

CREATE INDEX drafts_status_created_at_idx
  ON drafts(status, created_at);
CREATE INDEX drafts_evidence_idx
  ON drafts(evidence_id);

CREATE UNIQUE INDEX fx_rates_pair_date_source_unique
  ON fx_rates(base_currency, quote_currency, rate_date, source);
CREATE INDEX fx_rates_rate_date_idx
  ON fx_rates(rate_date);

CREATE UNIQUE INDEX market_prices_security_date_source_unique
  ON market_prices(security_id, price_date, source);
CREATE INDEX market_prices_price_date_idx
  ON market_prices(price_date);
