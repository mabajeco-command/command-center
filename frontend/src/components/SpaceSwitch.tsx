import { useLocation, useNavigate } from "react-router-dom";
import { SPACE_HOME, spaceFor, type Space } from "./navItems";
import { Segmented } from "./ui";

const OPTIONS: { value: Space; label: string }[] = [
  { value: "finances", label: "Finances" },
  { value: "life", label: "Life" },
];

/** Moves between the Finances and Life sides of the app. */
export function SpaceSwitch() {
  const navigate = useNavigate();
  const space = spaceFor(useLocation().pathname);
  return <Segmented full options={OPTIONS} value={space} onChange={(s) => navigate(SPACE_HOME[s])} />;
}
