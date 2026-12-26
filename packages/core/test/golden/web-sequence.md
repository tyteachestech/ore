---
id: <id>
type: article
title: Reading a measuring cup
url: https://example.com/courseware/cup
video: https://www.youtube.com/watch?v=oreGolden03
captured_at: <time>
text_sha256: 9074fd1e3a92b60af021dd503b504e343673d1e26dc366a92ed353203988ee59
status: inbox
skills: []
topics: []
---
## Video transcript

[00:00] Set the cup on the counter.

[01:00] Line up your eye with the water level.

<!-- end of video transcript -->

## The first mark

Place the cup on a level surface. Pour in water until the bottom of the curve touches the first mark. Bring your eyes down to the level of the mark. What happens if you look down at it from above?

[Video: Reading the scale](https://www.youtube.com/watch?v=oreGolden03)

## A second reading

Now ask a classmate to read the level independently. Make sure they cannot see your notes and give them time to find a good angle. If your observations disagree, write down how each of you made the measurement. Repeat the exercise with a tall glass and compare both results before you empty the cup.

[Exercise](https://example.com/courseware/cup)

## Share your learning

[Share your results](https://example.org/discuss)

## Work it out

A cup is a cylinder, so its volume is $$V = \pi r_1^2 h_1$$, where $$r_1$$ is the radius:

$$
V = \pi r_1^2 h_1
$$

![The curve of the water at the first mark](assets/7f82852cfe75e6db.png)

| Mark | Water |
| --- | --- |
| 1 | 50 ml |
| 2 | 100 ml |

```
def volume(r, h):
    return 3.14 * r ** 2 * h
```
