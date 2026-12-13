import { mountMetrics } from "./client.mjs";

const { metricCampaign, metricChannel } = document.body.dataset;
if (metricCampaign && metricChannel) {
  mountMetrics({ campaignId: metricCampaign, channel: metricChannel },
    metricChannel === "editorial" ? "campaign_view" : null);
}
