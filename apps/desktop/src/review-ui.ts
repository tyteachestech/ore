import { cn } from "@/lib/utils";

/* The shadcn trial: classes shared by Review, Finish, Forge, Dig, Explain, the picker and the Add box, laid over
   their old class names (kept, as code and the e2e journeys find elements by them). A utility beats the old
   stylesheet's rule on each property it sets (the `legacy` layer), so these set what the old rules would leak. */

/** The old stylesheet's pressed lip, press and brightness, off where a shadcn Button stands. */
export const FLAT = "shadow-none transform-none filter-none";
/** A ghost Button over an old `.quiz-ghost` (its pill and bold). */
export const GHOST = cn(FLAT, "bg-transparent rounded-md font-medium text-muted-foreground hover:text-foreground");
/** The default (primary) Button over an old `.pill-btn` (its paper fill and lip). */
export const PRIMARY = cn(FLAT, "rounded-md px-5 text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90");
/** A link Button over an old `.link`, inline in a sentence. */
export const LINK = "h-auto p-0 align-baseline text-sm text-foreground underline underline-offset-2";
/** A Kbd in the primary Button takes the button's own colours. */
export const KBD_ON_PRIMARY = "bg-primary-foreground/10 text-primary-foreground/70 [.phone_&]:hidden";
/** The iPhone shows no keys (the old `.phone kbd`), which shadcn's Kbd display would undo. */
export const NO_PHONE_KBD = "[.phone_&]:hidden";
