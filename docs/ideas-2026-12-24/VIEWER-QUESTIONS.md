# First looks, 24 December 2026: the sorting test and its questions

Written at 09:25 on the day, after `tape` had reported and before any other builder had. The questions below are
fixed from here on. `tape` was sorted before this file existed, and its fifth question was written after its result
had been read, so its fifth answer does not count.

## What the test is

Each builder makes eight pictures with one drawing code: the end of the full run on seeds 1 to 4, and the end of the
control run on seeds 1 to 4. The parent shuffles them, gives them letters in a folder with a neutral name, and asks a
fresh agent (Claude Opus 5.6, started with no knowledge of this work beyond the repository's standing instructions,
one at a time) the questions below. It is an agent with project context, not a person and not a naive viewer.

## What counts

Three things are recorded separately, because a correct sort is not a pass:

1. **Sorted or not.** A perfect four and four split happens by luck once in 35 tries. Anything less is "not sorted".
2. **The separator, in the viewer's own words**, taken from answers 1, 2 and 4, before the fifth question is asked.
3. **What kind of separator it is.** Either it is what the idea's best-case sentence promised, or it is a degenerate
   one (the control died, emptied, thinned or froze), or it is something else. Only this third line counts for the
   idea. An idea whose control collapses will sort perfectly and still show nothing.

The fifth answer is prompted, so it is weaker evidence than the first four and is reported as prompted.

## The questions

The viewer is told: the pictures come from one computer simulation run under two conditions, four pictures from each;
plus one plain line on what a picture is made of (for example "each picture is a sheet of sixteen tanks").

1. Describe in two or three plain sentences what you see in the pictures in general.
2. Sort the eight pictures into two groups of four that you think are the two conditions. Give the letters of each
   group, and say in one or two sentences what visible feature separates the groups. If you see no reliable
   difference, say so, and still give your best split.
3. How sure are you of the split: sure, fairly sure, or guessing?
4. Within each group, are the four pictures alike or different from each other, and in what?
5. The idea's own question, from the table. Each allows either answer.

| Key | The one plain line | Question 5 |
|---|---|---|
| hideout | Each picture shows animals on a patterned ground. | In which group, if either, are the animals harder to find against the ground they sit on? Say "no difference" if you see none. |
| suitor | Each picture shows animals that carry an ornament. | In which group, if either, are the ornaments larger or more elaborate? And in which group, if either, do the four pictures differ more from each other in the kind of ornament? Say "no difference" where you see none. |
| dance | Each picture shows flight paths over a dark field. | In which group, if either, do you see distinct local patterns of flight: neighbours flying the same figure, and different figures in different places? Say "no difference" if you see none. |
| lens | Each picture shows light passing through clear bodies. | In which group, if either, is the light gathered into sharper bright points, and do those points fall on a dark spot inside the bodies? Say "no difference" if you see none. |
| heirloom | Each picture shows shelled animals. | In which group, if either, are the outlines more knobbly or crooked and less smooth? And in which group, if either, do neighbouring animals share the same odd outline? Say "no difference" where you see none. |
| scrawl | Each picture is one long drawing made over time. | In which group, if either, does the style of the marks change from one end of the picture to the other? And in which group, if either, do the four pictures end in styles that differ from each other? Say "no difference" where you see none. |
| jigsaw | Each picture shows a sheet of cells. | In which group, if either, do the borders between cells look more wavy and interlocked, like jigsaw pieces, and less like plain pebbles? Say "no difference" if you see none. |
| barchan | Each picture shows dunes seen from above. | In which group, if either, do you see dunes of visibly different kinds, with dunes of one kind found together? Say "no difference" if you see none. |
| longshot | Each picture is a strip of eight moments in time order, left to right. | In which group, if either, does the body at the right end look plainly different from the body at the left end, with the change running one way along the strip? Say "no difference" if you see none. |
| tape | Each picture is a sheet of sixteen tanks. | (Asked before this file: "if in one group the creatures have settled on a recognisable body form and in the other they have not, which group is it". Written after the result was read. Does not count.) |

## The ordering test, for `longshot` only

Its best-case sentence says a person given shuffled stills could put them in order. So, for seed 1 of the followed
line and for seed 1 of the control line, the eight separate stills are shuffled and a fresh agent is asked to put
them in time order, earliest first, without being told which line it is. The score is Kendall's tau against the true
order, from -1 to 1. "Orderable" means 0.7 or more. If the control line is orderable too, the change in the film is
not evidence of evolution, as the idea's own control says.

## Added at 10:40: a second viewer without the fifth question

The seventh viewer (`heirloom`) pointed out that it had read the fifth question before answering the first four,
because all five came in one message. That is true of every sort above. The fifth question names the feature the
idea hoped for, so the separator a first viewer gave in answers 1, 2 and 4 was not fully in its own words.

From here on each idea gets a second fresh viewer (same model, same standing context, a fresh shuffle in a new
folder) who is sent the same text with the fifth question and every mention of it removed. Scoring is unchanged.
What is reported for each idea:

- **first viewer:** sorted or not; separator, with the fifth question in view; the prompted fifth answer.
- **second viewer:** sorted or not; separator in its own words, with nothing leading it.

Two perfect sorts by luck are a 1 in 1,225 event. Where the two viewers disagree on the separator, the second
viewer counts for "what a viewer sees unprompted". The first seven ideas were re-sorted this way after their first
sort; the last three get both viewers as they come in.

## What this test cannot show

It is one agent looking once at eight end pictures. It says whether a difference is visible in a still, not whether
the owner would find it interesting, and not whether the film reads. The owner's eye decides that.
