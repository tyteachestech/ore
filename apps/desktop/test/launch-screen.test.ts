import { expect, test } from "bun:test";
import { SYSTEM, systemLaunch } from "../../phone/scripts/launch-screen";

// Tauri's generated LaunchScreen.storyboard, as `tauri ios init` writes its view.
const TAURI = `<view key="view" contentMode="scaleToFill" id="Ze5-6b-2t3">
  <rect key="frame" x="0.0" y="0.0" width="375" height="667"/>
  <color key="backgroundColor" systemColor="systemBackgroundColor"/>
</view>
<resources><systemColor name="systemBackgroundColor"><color white="1" alpha="1" colorSpace="custom" customColorSpace="genericGamma22GrayColorSpace"/></systemColor></resources>`;

test("the iPhone's launch screen follows its Light or Dark mode", () => {
  expect(systemLaunch(TAURI)).toBe(TAURI);
  // The dark written into a project generated while the app was always dark, and an older template's literal white.
  expect(systemLaunch('<color key="backgroundColor" red="0.0588" green="0.0588" blue="0.0627" alpha="1" colorSpace="custom" customColorSpace="sRGB"/>')).toBe(SYSTEM);
  expect(systemLaunch('<color key="backgroundColor" white="1" alpha="1" colorSpace="custom" customColorSpace="genericGamma22GrayColorSpace"/>')).toBe(SYSTEM);
});
