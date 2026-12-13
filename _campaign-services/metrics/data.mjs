import config from "../../closecut/campaigns/coffee-and-credits.json" with { type: "json" };
import { fields, validEventContext } from "../../_campaign-preview/metrics/contract.mjs";

export const dailyWriteLimit = 5000;
export const campaignId = config.campaign.id;
export const editions = new Set(config.editions.map(({ id }) => id));
export const locations = new Set(config.locations.map(({ id }) => id));
const verifiedDestinations = new Set(config.locations
  .filter(location => location.status === "verified" && location.details?.directionsUrl).map(({ id }) => id));

export function acceptedEvent(event) {
  return validEventContext(event) && event.campaign_id === campaignId
    && (event.edition_id === null || editions.has(event.edition_id))
    && (event.location_id === null || locations.has(event.location_id))
    && (event.destination_location_id === null || verifiedDestinations.has(event.destination_location_id));
}

export const utcDay = date => date.toISOString().slice(0, 10);

export function validDay(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && utcDay(date) === value;
}

export function retentionCutoff(asOf, days = 90) {
  if (!validDay(asOf) || !Number.isSafeInteger(days) || days < 1 || days > 3650) throw new Error("Invalid retention window");
  const date = new Date(asOf);
  date.setUTCDate(date.getUTCDate() - days + 1);
  return utcDay(date);
}

// The day is leading in the primary key. One SQLite statement serializes both
// the aggregate check and the increment; there is no row per event.
export const incrementSQL = `INSERT INTO daily_metrics
  (day, campaign_id, edition_id, location_id, entry_channel, event_type, destination_location_id, count)
  SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, 1
  WHERE (SELECT COALESCE(SUM(count),0) FROM daily_metrics WHERE day = ?1) < ?8
  ON CONFLICT(day, campaign_id, edition_id, location_id, entry_channel, event_type, destination_location_id)
  DO UPDATE SET count = daily_metrics.count + 1`;

export const incrementArgs = (day, event, limit = dailyWriteLimit) =>
  [day, ...fields.map(key => event[key] ?? ""), limit];
