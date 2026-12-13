export const eventTypes = Object.freeze([
  "campaign_view", "qr_landing_view", "experience_started", "movie_selected",
  "ticket_created", "ticket_downloaded", "ticket_share_clicked", "app_store_clicked",
  "partner_profile_clicked", "partner_instagram_clicked", "partner_directions_clicked",
]);
export const channels = Object.freeze(["qr", "editorial", "homepage", "partner"]);
export const fields = Object.freeze([
  "campaign_id", "edition_id", "location_id", "entry_channel", "event_type", "destination_location_id",
]);
export const path = "/v1/events";
export const maxBytes = 512;

const flowEvents = new Set(eventTypes.slice(2, 7));

export function validEventShape(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)
    || Object.keys(value).length !== fields.length || !fields.every(key => Object.hasOwn(value, key))) return false;
  const slug = id => typeof id === "string" && id.length <= 64 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id);
  return slug(value.campaign_id) && eventTypes.includes(value.event_type) && channels.includes(value.entry_channel)
    && [value.edition_id, value.location_id, value.destination_location_id].every(id => id === null || slug(id));
}

export function validEventContext(event) {
  if (!validEventShape(event)) return false;
  const { edition_id: edition, location_id: location, entry_channel: channel,
    event_type: kind, destination_location_id: destination } = event;
  if (channel === "qr" ? !edition || !location : location !== null) return false;
  if ((channel === "homepage" || channel === "partner") && edition !== null) return false;
  if ((kind === "partner_directions_clicked") !== (destination !== null)) return false;
  if (kind === "campaign_view") return channel === "editorial" && edition === null;
  if (kind === "qr_landing_view") return channel === "qr";
  if (flowEvents.has(kind)) return edition !== null && ["qr", "editorial"].includes(channel);
  return true;
}
