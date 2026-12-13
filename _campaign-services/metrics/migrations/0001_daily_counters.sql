CREATE TABLE IF NOT EXISTS daily_metrics (
  day TEXT NOT NULL,
  campaign_id TEXT NOT NULL CHECK (length(campaign_id) BETWEEN 1 AND 64),
  edition_id TEXT NOT NULL,
  location_id TEXT NOT NULL,
  entry_channel TEXT NOT NULL CHECK (entry_channel IN ('qr','editorial','homepage','partner')),
  event_type TEXT NOT NULL CHECK (event_type IN (
    'campaign_view','qr_landing_view','experience_started','movie_selected','ticket_created',
    'ticket_downloaded','ticket_share_clicked','app_store_clicked','partner_profile_clicked',
    'partner_instagram_clicked','partner_directions_clicked'
  )),
  destination_location_id TEXT NOT NULL,
  count INTEGER NOT NULL CHECK (count > 0),
  CHECK ((entry_channel = 'qr' AND edition_id <> '' AND location_id <> '')
      OR (entry_channel = 'editorial' AND location_id = '')
      OR (entry_channel IN ('homepage','partner') AND edition_id = '' AND location_id = '')),
  CHECK ((event_type = 'partner_directions_clicked') = (destination_location_id <> '')),
  CHECK (event_type <> 'campaign_view' OR (entry_channel = 'editorial' AND edition_id = '')),
  CHECK (event_type <> 'qr_landing_view' OR entry_channel = 'qr'),
  CHECK (event_type NOT IN ('experience_started','movie_selected','ticket_created','ticket_downloaded','ticket_share_clicked')
      OR (edition_id <> '' AND entry_channel IN ('qr','editorial'))),
  PRIMARY KEY (day, campaign_id, edition_id, location_id, entry_channel, event_type, destination_location_id)
) STRICT, WITHOUT ROWID;
