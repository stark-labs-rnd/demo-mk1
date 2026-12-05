import { getCommandCenter } from "@aces/features/lib/demo/command-center";
import { CommandCenterView } from "@aces/features/lib/demo/command-center-view";

export const metadata = { title: "Command center", robots: { index: false, follow: false } };

/** The presenter's home base (Demo MK I): every scenario link, UTM, persona, page and Contentful shortcut. */
export default function CommandCenterPage() {
  return <CommandCenterView data={getCommandCenter()} />;
}
