---
id: <id>
type: article
title: Learning To Fly Kites Alone
url: https://arxiv.org/html/2401.00004
author: Ines Obuya
published: 2024-01
captured_at: <time>
text_sha256: f91e299519373717596045b51af0a1f1da428435a095b6b3d341495d4e9ca484
status: inbox
skills: []
topics: []
---
## Abstract

Nine people who had never flown a kite were given one, a field and a week. We wrote down what each of them tried, and what the kite did about it.

## 1 Starting

Earlier studies [^1] had a teacher on the field, and one [^2] had two. The rule every flyer was told, in the words they were told it:

```python
if gust > 'strong':
    let_out(line)
else:
    hold(line)
```

One talk on the second day went like this.

> Flyer: The wind has dropped and the kite is coming down over the trees at the far end of the field, what should I do first?
> 
> Teacher: Walk backwards with the line held high and pull it in hand over hand, because the pull you make is as good as wind.

Algorithm 1 Launching alone

> Require: a gust $$g$$  
> while $$g\leq 3$$ do  
> wait $$t\leftarrow t+1$$  
> end while

## 2 Findings

> Finding 2
> 
> Beginners let the line out too early, whatever the wind does.
> 
> Two of the nine never let it out at all, even at $$g>5$$.

The angle of the line is easier to draw than to say.

![](assets/4a4a7fec54ce87a6.svg)

The pull follows the wind,

$$
\begin{aligned}
p(g) & =a+bg \\
 & =a+2b
\end{aligned} \tag{1}
$$

and two winds are alike, $$P\mathrel{\hbox{$\scriptstyle g$}}Q$$, when they pull alike.

| Knot | Used for |
| --- | --- |
| Lark’s head | the bridle |
| Bowline | the reel |

Table 1: The knots we tied.

|  | Light wind Diamond | Light wind Delta | Strong wind Diamond | Strong wind Delta |
| --- | --- | --- | --- | --- |
| Lift $$q^{\prime}$$ | 4.1 | 5.0 | 9.3 | 8.8 |
| Drag | 1.2 | 1.9 | 3.0 | 4.4 |

Table 2: Pull on the line.

| Field | Flights | Falls |
| --- | --- | --- |
| Beach | 8544 | 2210 |
| Park | 760 | 31 |

Table 3: Where we flew.

## 3 What to read first

- [Section 1](#1-starting)
- [Section 2](#2-findings)
- [Section 3](#3-what-to-read-first)
- [Section 4](#4-discussion)

## 4 Discussion

We discuss related work, limitations, and some future directions.

A week is short, and the wind that week was kind, so a stormy month may well teach other things than ours did.

## References

[^1]: Joan Marsh and Kit Kell. Teaching on the field. 1987.

[^2]: Ada Okoro and Sam Pell. Two teachers, one kite. 2004.
