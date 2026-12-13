CREATE TABLE IF NOT EXISTS physical_distribution (
  day TEXT NOT NULL,
  campaign_id TEXT NOT NULL,
  location_id TEXT NOT NULL,
  edition_id TEXT NOT NULL,
  printed INTEGER NOT NULL CHECK (printed >= 0),
  available INTEGER NOT NULL CHECK (available >= 0),
  distributed INTEGER NOT NULL CHECK (distributed >= 0),
  CHECK (available + distributed <= printed),
  PRIMARY KEY (day, campaign_id, location_id, edition_id)
) STRICT, WITHOUT ROWID;
