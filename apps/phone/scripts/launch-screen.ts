// The launch screen's colour (share-target.ts writes it into the generated Xcode project).

/** iOS's own background, white in Light mode and black in Dark, as the app's first frame is. */
export const SYSTEM = '<color key="backgroundColor" systemColor="systemBackgroundColor"/>';

/** The storyboard with every background following the iPhone's Light or Dark mode: a project generated while the app
 *  was held dark still has that dark written in, which would flash before a light first frame. */
export const systemLaunch = (storyboard: string) => storyboard.replace(/<color key="backgroundColor"[^>]*\/>/g, SYSTEM);
