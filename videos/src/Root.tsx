import { Composition } from "remotion";
import { BookingFlow } from "./BookingFlow";
import { CampaignFlow } from "./campaign/CampaignFlow";
import { DURATION as CAMPAIGN_DURATION, FPS as CAMPAIGN_FPS } from "./campaign/timeline";
import { DURATION, FPS } from "./timeline";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition id="BookingFlow" component={BookingFlow} durationInFrames={DURATION} fps={FPS} width={1920} height={1080} />
      <Composition id="CampaignFlow" component={CampaignFlow} durationInFrames={CAMPAIGN_DURATION} fps={CAMPAIGN_FPS} width={1920} height={1080} />
    </>
  );
};
