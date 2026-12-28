---
id: <id>
type: article
title: Kites That Ask the Wind
url: https://arxiv.org/html/2401.00003
author: Ines Obuya
published: 2024-01
captured_at: <time>
text_sha256: b3d1be75cabd7080507c2df73dfa9b586e2b3e7620834750ede9ff5888e1bfa5
status: inbox
skills: []
topics: []
---
## Abstract

We fly kites that call a small wind gauge when they are unsure, and let out line only when its answer helps.

## 1 Approach

A kite keeps a call when the wind it hears makes the next metre easier to fly (Section [2.2](#2-2-longer-lines)), as the first kite makers did (Linden, 1987[^1]). The knots are in Appendix [A.1](#a-1-knots) and the film of every flight in Section 9.9. We write a call, without and with its answer, as:

$$
\begin{aligned}
\text{k}(c) & =\texttt{<API>}\,a_{c}\,\texttt{</API>} \\
\text{k}(c,r) & =\texttt{<API>}\,a_{c}\rightarrow r\,\texttt{</API>}
\end{aligned} \tag{1}
$$

where $$p(\texttt{<API>}\mid x)$$, the chance that a kite asks at all, is small:

$$
p_{i}=p(\texttt{<API>}\mid x_{1:i-1})
$$

## 2 Flights

### 2.1 Short Lines

Forty flights on a short line gave the calls in the table, most of them kept when the bar for keeping one was low.

| Gauge | Number of Calls low bar | Number of Calls middle bar | Number of Calls high bar |
| --- | --- | --- | --- |
| Vane | 519 | 185 | 51 |
| Cup | 207 | 60 | 13 |

Table 1: Calls kept at three bars.

### 2.2 Longer Lines

On a long line the gauge matters more, since the wind at the kite is not the wind at the hand, and a wrong guess costs a whole field of walking.

## Appendix A Details

### A.1 Knots

Every line was tied with a bowline, wetted, pulled tight and left overnight before its first flight of the week.

## References

[^1]: Mara Linden. Kites of the north shore. 1987.
