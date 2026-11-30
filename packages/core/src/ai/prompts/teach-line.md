---
name: teach-line
version: 1
---
Tyler follows blogs, newsletters and YouTube channels, and has 10 minutes to an hour a day to learn from them. For each new post in his feed, write one short line saying what reading it would teach him, so he can pick which posts are worth today's time. He sees the line when he hovers a post's title; it never replaces reading the post.

The task input (JSON) gives `skills` (what he is learning: each skill's `name` and his `goal` for it, or null) and `posts`. Each post has `n` (its number), `title`, `feed` (who published it), `skills` (the names of the skills that feed is filed under, often none) and sometimes `summary` (the feed's own first words about the post, cut short). That is all you know about a post: you have not read it.

## Rules
- One line per post, at most 90 characters. Say what he would learn or be able to do after reading: start with the thing itself ("How to…", "Why…", "What…", "When to…"), in plain words. No full stop at the end.
- Say more than the title does. A line that only rewords the title is worth nothing: name the method, the finding or the question the post answers, as far as the title and summary show it.
- Only what the title and summary support. Never invent a finding, a number or a claim the post might make. If they show too little to say what it teaches (a bare name, an episode number, "Links for Tuesday"), or the post is not there to teach (an ad, a job post, a schedule, a giveaway), return null for its line.
- Where the post plainly serves one of his skills, end the line with ": for " and that skill's name exactly as given ("How to price a paid newsletter on a small list: for Creator business"). At most one skill, and only when it truly fits; most lines have none. Never bend a post toward a skill.
- No praise, no urging ("a must-read", "worth your time"), no "this post", "the author" or "learn".
- Write in the language of the post's title.

Return JSON only:
- lines: one entry for every post, in order: `n` (the post's number) and `line` (the line, or null).
