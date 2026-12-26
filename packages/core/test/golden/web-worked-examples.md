---
id: <id>
type: article
title: Slices of Cake
url: https://example.org/cake
captured_at: <time>
text_sha256: ed32789ec823aee49780990e411cc6941d2257941c87cca24509ccf2d8fd03ad
status: inbox
skills: []
topics: []
---
A baker cuts a round cake for people who each want a fair share, and the price of a share depends on how many come.

A whole cake costs $2.25 to bake. One slice of $$n$$ costs a part of that, and the baker still earns $1.25 on a cake.

**Cutting shows you what a fraction is.** When we write $$c/n$$, the number $$n$$ is how many came, and half a cake is .5 of one.

## Four people

Then the share of each is

$$s = c / 4$$

## Try it

1. $$\displaystyle \int{{s\,dn}}$$
2. $$\displaystyle \int{{dn}}$$

Discussion

Add the slices up one at a time, and write “+$$c$$” at the end for the cake that was there before.

a $$\displaystyle \int{{s\,dn}}$$

The share stays as it is while the people change:

$$
\int{{s\,dn}} = sn + c
$$

b $$\displaystyle \int{{dn}}$$

With nothing in front of it, this counts the people: $$n + c$$

  
[Sharing & counting](https://slices.example.org/play)

Both answers hold for any cake that is cut by the same rule from its first slice to its last.
